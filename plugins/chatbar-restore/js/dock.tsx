import { ReactNativeSafeAreaContext } from '@valenced/externals/react-native-safe-area-context'
import { after } from '@valenced/patcher'
import { beforeJSX, insteadJSX } from '@valenced/react/jsx-runtime'
import { cloneElement, createElement, isValidElement } from 'react'
import { View } from 'react-native'
import { applyClassicButtons } from './classic'
import {
	flattenStyle,
	resolveOpaqueBarColor,
	useFallbackBackgrounds,
} from './colors'
import { useSettings } from './state'
import type { ComponentType, ReactElement, ReactNode } from 'react'
import type { Logger, Props } from './state'

// Core docked-bar layer (Option A).
//
// In Discord 358.15, ChatInput still constructs styles.container (the 329.13
// docked strip: BACKGROUND_BASE_LOW, 1px BORDER_SUBTLE top border, PX_8
// padding) and layers styles.floatingContainer on top of it to make it float.
//
// Here we:
// 1. Set floatingChatInputEnabled: false on ChatListNativeComponent so chat
//    messages and typing indicators sit cleanly above the docked bar.
// 2. Replace ChatInputScrimGradient with null via insteadJSX so no gradient
//    scrim draws over chat messages.
// 3. Strip floatingScrimOverlap and the absolute-fill scrim View on ChatInput's
//    root element via @valenced/patcher after() (composing cleanly with any
//    other plugin patching ChatInput).
// 4. Intercept FloatingChatInputContainer via beforeJSX to drop
//    floatingContainer, keep the docked bar opaque on custom themes, lock
//    bottom padding to 8dp across keyboard transitions, and paint the bottom
//    safe-area inset seamlessly under the gesture bar.
//
// When settings.classicButtons is false (the default), FloatingChatInputContainer
// passes its children straight through untouched — zero tree rewriting inside
// floatingInputBox or floatingMainContents.

type Style = Record<string, unknown>

function styleEntries(style: unknown): unknown[] | null {
	if (style == null || style === false) return null
	return Array.isArray(style) ? style : [style]
}

function isFloatingContainer(s: Style | null): boolean {
	return Boolean(
		s &&
			s.borderTopWidth === 0 &&
			s.backgroundColor === 'transparent' &&
			s.borderColor === 'transparent' &&
			s.paddingVertical === 0 &&
			s.overflow === 'visible' &&
			'paddingHorizontal' in s &&
			'borderRadius' in s,
	)
}

function isScrimOverlap(s: Style | null): boolean {
	if (!s) return false
	const keys = Object.keys(s)
	return (
		keys.length === 1 &&
		keys[0] === 'marginTop' &&
		typeof s.marginTop === 'number' &&
		s.marginTop < 0
	)
}

function isAbsoluteFillScrim(el: ReactElement<Props>): boolean {
	if (el.props.pointerEvents !== 'none') return false
	const s = flattenStyle(el.props.style)
	return Boolean(
		s &&
			s.position === 'absolute' &&
			s.top === 0 &&
			s.left === 0 &&
			s.right === 0 &&
			s.bottom === 0 &&
			s.backgroundColor != null,
	)
}

// Strip floatingScrimOverlap from ChatInput's root View and drop any
// absolute-fill solid scrim sibling. Does not descend into the input box.
function stripRootScrim(node: ReactNode): ReactNode {
	if (!isValidElement(node)) return node
	const el = node as ReactElement<Props>

	// ChatInput may wrap its root View in a provider (e.g., when not creating a
	// thread); check one level down if the top element has no style array.
	const entries = styleEntries(el.props.style)
	if (!entries) {
		const child = el.props.children
		if (isValidElement(child)) {
			const nextChild = stripRootScrim(child)
			return nextChild === child ? el : cloneElement(el, undefined, nextChild)
		}
		return el
	}

	let nextStyle: unknown[] | null = null
	const keptStyle = entries.filter(
		entry => !isScrimOverlap(flattenStyle(entry)),
	)
	if (keptStyle.length !== entries.length) nextStyle = keptStyle

	const children = el.props.children
	let nextChildren: ReactNode = children
	if (Array.isArray(children)) {
		let changed = false
		const filtered = children.map(child => {
			if (
				isValidElement(child) &&
				isAbsoluteFillScrim(child as ReactElement<Props>)
			) {
				changed = true
				return null
			}
			return child
		})
		if (changed) nextChildren = filtered
	}

	if (!nextStyle && nextChildren === children) return el

	const patch: Partial<Props> | undefined = nextStyle
		? { style: nextStyle }
		: undefined
	return Array.isArray(nextChildren)
		? cloneElement(el, patch, ...nextChildren)
		: cloneElement(el, patch, nextChildren)
}

// Wrap FloatingChatInputContainer's returned Animated.View so our bottom
// padding (8dp) and safe-area skirt sit cleanly after Discord's
// useKeyboardOpenPaddingStyle() animated style.
const wrappedContainers = new WeakMap<
	ComponentType<Props>,
	ComponentType<Props>
>()

function getDockedContainerType(
	original: ComponentType<Props>,
): ComponentType<Props> {
	const cached = wrappedContainers.get(original)
	if (cached) return cached

	const Wrapped = function FloatingChatInputContainerDocked(
		props: Props & {
			__barInsetBottom?: number
			__barSkirtColor?: unknown
		},
	) {
		const { __barInsetBottom, __barSkirtColor, ...rest } = props
		const out = (original as (p: Props) => ReactNode)(rest)
		if (!isValidElement(out)) return out

		const el = out as ReactElement<Props>
		const nextStyle = [el.props.style, { paddingBottom: 8 }]
		const skirt =
			__barInsetBottom && __barInsetBottom > 0 && __barSkirtColor != null
				? createElement(View, {
						key: 'chatbar-restore-skirt',
						pointerEvents: 'none',
						style: {
							position: 'absolute',
							left: 0,
							right: 0,
							top: '100%',
							height: __barInsetBottom,
							backgroundColor: __barSkirtColor,
						} as never,
					})
				: null

		if (!skirt) return cloneElement(el, { style: nextStyle })

		const kids = el.props.children
		const nextKids = Array.isArray(kids) ? [...kids, skirt] : [kids, skirt]
		return cloneElement(el, { style: nextStyle }, ...nextKids)
	}

	wrappedContainers.set(original, Wrapped)
	return Wrapped
}

function DockedChatInputContainer({
	original,
	props,
}: {
	original: ComponentType<Props>
	props: Props
}) {
	const insets = ReactNativeSafeAreaContext?.useSafeAreaInsets?.()
	const settings = useSettings()
	const fallbacks = useFallbackBackgrounds()

	const entries = styleEntries(props.style)
	let dockedStyle: unknown = props.style
	let barColor: unknown

	if (entries) {
		const kept = entries.filter(
			entry => !isFloatingContainer(flattenStyle(entry)),
		)
		const baseBackground = flattenStyle(kept)?.backgroundColor
		barColor = settings.opaqueBackground
			? (resolveOpaqueBarColor(baseBackground, fallbacks) ?? baseBackground)
			: baseBackground
		dockedStyle =
			barColor != null ? [...kept, { backgroundColor: barColor }] : kept
	}

	// Option A (default): pass props.children straight through untouched.
	// Option B (opt-in): apply classic 329.13 separate circles + inner pill.
	const nextChildren = settings.classicButtons
		? applyClassicButtons(props.children as ReactNode)
		: props.children

	const Docked = getDockedContainerType(original)
	return createElement(Docked, {
		...props,
		style: dockedStyle,
		children: nextChildren,
		__barInsetBottom: insets?.bottom ?? 0,
		__barSkirtColor: barColor,
	})
}

export function patchChatList(exports: unknown, logger: Logger) {
	const type = (exports as { default?: unknown } | undefined)?.default
	if (type == null) return
	logger.log(
		'Patched ChatListNativeComponent (floatingChatInputEnabled: false)',
	)
	return beforeJSX(type as ComponentType<Props>, args => {
		const props = args[1] as Props | undefined
		if (props?.floatingChatInputEnabled) {
			return [
				args[0],
				{ ...props, floatingChatInputEnabled: false },
				args[2],
			] as never
		}
		return args
	})
}

export function hideScrimGradient(exports: unknown, logger: Logger) {
	const mod = exports as
		| { ChatInputScrimGradient?: unknown; default?: unknown }
		| undefined
	const type = mod?.ChatInputScrimGradient ?? mod?.default
	if (typeof type !== 'function' && (typeof type !== 'object' || type === null))
		return
	logger.log('Disabled ChatInputScrimGradient')
	return insteadJSX(type as ComponentType<Props>, () => null)
}

export function patchFloatingContainer(exports: unknown, logger: Logger) {
	const original = (exports as { default?: unknown } | undefined)?.default
	if (typeof original !== 'function') {
		logger.log('FloatingChatInputContainer export is not a function.')
		return
	}
	logger.log('Patched FloatingChatInputContainer')
	return beforeJSX(original as ComponentType<Props>, args => {
		const [, props, key] = args
		return [
			DockedChatInputContainer,
			{ original: original as ComponentType<Props>, props },
			key,
		] as never
	})
}

export function patchChatInputRoot(exports: unknown, logger: Logger) {
	const memo = (
		exports as
			| { default?: { type?: (...args: unknown[]) => unknown } }
			| undefined
	)?.default
	if (!memo || typeof memo.type !== 'function') {
		logger.log('ChatInput export is not memo(function). Nothing patched.')
		return
	}
	logger.log('Patched ChatInput root scrim via patcher.after')
	return after(memo as { type: (...args: unknown[]) => unknown }, 'type', res =>
		stripRootScrim(res as ReactNode),
	)
}
