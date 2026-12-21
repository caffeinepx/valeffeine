import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { after } from '@valenced/patcher'
import { beforeJSX, insteadJSX } from '@valenced/react/jsx-runtime'
import {
	cloneElement,
	createContext,
	createElement,
	isValidElement,
	useContext,
	useState,
} from 'react'
import { StyleSheet, View } from 'react-native'
import { applyClassicButtons } from './classic'
import {
	flattenStyle,
	resolveBarColor,
	resolveBorderColor,
	resolveGradientPillColor,
	resolvePillColor,
	useThemeSurfaces,
} from './colors'
import { found, useFoundModules, useSettings } from './state'
import type { ComponentType, ReactElement, ReactNode } from 'react'
import type { ClientThemesUtilsModule, Logger, Props } from './state'

export const CLIENT_THEMES_UTILS_PATH =
	'modules/client_themes/native/ClientThemesUtils.tsx'

function lookupClientThemesUtils(): ClientThemesUtilsModule | undefined {
	if (found.clientThemesUtils) return found.clientThemesUtils
	const [exports] = lookupModuleWithImportedPath(
		CLIENT_THEMES_UTILS_PATH,
	) as ClientThemesUtilsModule[]
	if (exports) found.clientThemesUtils = exports
	return exports
}

function useClientThemeGradientEnd(): string | undefined {
	// Freeze the hook reference per mounted instance so Rules of Hooks are
	// always satisfied. ChatInput.tsx statically imports ClientThemesUtils.tsx
	// before FloatingChatInputContainer can mount, so this resolves immediately.
	const [mod] = useState(lookupClientThemesUtils)
	const useGradient = mod?.useGradientValue
	const endPct = mod?.GradientPercentage?.END
	const color =
		typeof useGradient === 'function' ? useGradient(endPct) : undefined
	return typeof color === 'string' && color.length > 0 ? color : undefined
}

// Core docked-bar layer.
//
// In Discord 358.15:
// - FloatingChatInputContainer renders <Animated.View style={[style, useKeyboardOpenPaddingStyle()]} onLayout={onLayout}>{children}</Animated.View>
//   where useKeyboardOpenPaddingStyle() animates paddingBottom to 0 when the
//   keyboard is closed, overriding static paddingBottom on the UI thread.
// - ChatInput's styles.container switched from BACKGROUND_BASE_LOWER (329.13)
//   to BACKGROUND_BASE_LOW, which mismatches both chat and the bottom navbar.
//
// Here we:
// 1. Set floatingChatInputEnabled: false on ChatListNativeComponent so chat
//    messages and typing indicators sit cleanly above the docked bar.
// 2. Replace ChatInputScrimGradient with null via insteadJSX.
// 3. Strip floatingScrimOverlap and the absolute-fill scrim View on ChatInput's
//    root element via @valenced/patcher after() (composing cleanly with other
//    plugins patching ChatInput).
// 4. Replace FloatingChatInputContainer via beforeJSX while keeping props
//    (style, onLayout, children) flat on the element so other plugins running
//    after(ChatInput) still see props.children normally. We render a plain View
//    colored with BACKGROUND_BASE_LOWER, 1px BORDER_SUBTLE top border, and
//    authentic 329.13 padding (8dp vertical, 12dp horizontal), always applying
//    the classic 329.13 round-buttons layout (or the Material You Expressive
//    middle-ground squircle (+) layout when M3 Expressive's chat input is on).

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

// Shared surface theme passed from DockedChatInputContainer down to
// ChatInputContextBar (Editing / Replying / Scheduled Message) so the context
// bar always matches our docked bar's exact color and border across default
// Discord themes, custom wallpaper themes, and Nitro client gradient themes.
type DockedBarTheme = {
	barColor?: unknown
	borderColor?: unknown
}

const DockedBarThemeContext = createContext<DockedBarTheme | undefined>(
	undefined,
)

const contextBarItemWrappers = new WeakMap<
	(props: Props) => ReactNode,
	ComponentType<Props>
>()

function getContextBarItemWrapper(
	origItem: (props: Props) => ReactNode,
): ComponentType<Props> {
	const cached = contextBarItemWrappers.get(origItem)
	if (cached) return cached
	const wrapped: ComponentType<Props> = props => {
		const theme = useContext(DockedBarThemeContext)
		const out = origItem(props)
		if (!theme || !isValidElement(out)) return out
		const el = out as ReactElement<Props>
		const bgOverlay = createElement(View, {
			key: 'chatbar-restore-context-bg',
			pointerEvents: 'none',
			style: [
				StyleSheet.absoluteFill,
				theme.barColor != null ? { backgroundColor: theme.barColor } : null,
			] as never,
		})
		const origChildren = el.props.children
		const nextChildren = Array.isArray(origChildren)
			? [bgOverlay, ...origChildren]
			: [bgOverlay, origChildren]
		return cloneElement(
			el,
			{
				style: [
					el.props.style,
					{
						borderRadius: 0,
						borderBottomWidth: 1,
						...(theme.borderColor != null
							? { borderBottomColor: theme.borderColor }
							: null),
					},
				],
			},
			...nextChildren,
		)
	}
	contextBarItemWrappers.set(origItem, wrapped)
	return wrapped
}

function wrapContextBarItems(node: ReactNode): ReactNode {
	if (!isValidElement(node)) return node
	const el = node as ReactElement<Props>
	const children = el.props.children
	if (!Array.isArray(children)) return el
	let changed = false
	const nextChildren = children.map(child => {
		if (!isValidElement(child)) return child
		const childEl = child as ReactElement<Props>
		if (typeof childEl.type !== 'function') return child
		changed = true
		const wrapped = getContextBarItemWrapper(
			childEl.type as (props: Props) => ReactNode,
		)
		return { ...childEl, type: wrapped }
	})
	if (!changed) return el
	return cloneElement(el, undefined, ...nextChildren)
}

function DockedChatInputContainer(props: Props) {
	useFoundModules()
	const settings = useSettings()
	const surfaces = useThemeSurfaces()
	const gradientEnd = useClientThemeGradientEnd()

	const entries = styleEntries(props.style)
	const kept = entries
		? entries.filter(entry => !isFloatingContainer(flattenStyle(entry)))
		: []

	// Fallback: ChatInput.tsx sets styles.container.backgroundColor to
	// gradientEnd when a Nitro gradient theme is active and BACKGROUND_BASE_LOW
	// otherwise. If ClientThemesUtils hasn't resolved yet, preserve any
	// non-default gradient color already on kept styles.
	const keptBg = flattenStyle(kept)?.backgroundColor
	const lowBg = flattenStyle(surfaces.low)?.backgroundColor
	const effectiveGradient =
		gradientEnd ?? (keptBg != null && keptBg !== lowBg ? keptBg : undefined)

	const barColor = resolveBarColor(
		surfaces,
		settings.opaqueBackground,
		effectiveGradient,
	)
	const borderColor = resolveBorderColor(surfaces)
	const gradientPillBg = resolveGradientPillColor(effectiveGradient)
	const fallbackPillBg = gradientPillBg ?? resolvePillColor(undefined, surfaces)

	// Keep outer container padding at 0 so ChatInputContextBar (Editing /
	// Replying / Scheduled Message) spans full-width edge-to-edge flush with
	// the top border; classic.ts applies the 8dp vertical / 12dp horizontal
	// padding directly to the main input row beneath it.
	const dockedStyle: unknown[] = [
		...kept,
		{
			position: 'relative',
			borderTopWidth: 1,
			borderRadius: 0,
			paddingTop: 0,
			paddingBottom: 0,
			paddingVertical: 0,
			paddingHorizontal: 0,
			paddingLeft: 0,
			paddingRight: 0,
			overflow: 'visible',
			...(barColor != null ? { backgroundColor: barColor } : null),
			...(borderColor != null ? { borderColor } : null),
		},
	]

	const nextChildren = applyClassicButtons(props.children as ReactNode, {
		fallbackBackground: fallbackPillBg,
		gradientBackground: gradientPillBg,
		surfaces,
	})

	return createElement(
		DockedBarThemeContext.Provider,
		{ value: { barColor, borderColor } },
		createElement(
			View,
			{
				style: dockedStyle as never,
				onLayout: props.onLayout as never,
			},
			nextChildren,
		),
	)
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
		// Keep props flat (style, onLayout, children) on the element so other
		// plugins patching ChatInput via after() can still traverse props.children.
		return [DockedChatInputContainer, args[1], args[2]] as never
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

export function patchContextBar(exports: unknown, logger: Logger) {
	const memo = (
		exports as
			| { default?: { type?: (...args: unknown[]) => unknown } }
			| undefined
	)?.default
	if (!memo || typeof memo.type !== 'function') {
		logger.log(
			'ChatInputContextBar export is not memo(function). Nothing patched.',
		)
		return
	}
	logger.log('Patched ChatInputContextBar via patcher.after')
	return after(memo as { type: (...args: unknown[]) => unknown }, 'type', res =>
		wrapContextBarItems(res as ReactNode),
	)
}
