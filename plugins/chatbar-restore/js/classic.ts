import { cloneElement, createElement, isValidElement } from 'react'
import { View } from 'react-native'
import { flattenStyle } from './colors'
import { found } from './state'
import type { ReactElement, ReactNode } from 'react'
import type { Props } from './state'

// Opt-in Option B: classic 329.13 separate round buttons + inner pill layout.
// Completely bypassed when settings.classicButtons is false so Option A never
// touches floatingInputBox or any row children.
//
// Unlike the old 1.0.1 rewrite, row items are classified by actual Discord
// component references (ChatInputActions, ChatInputSendButton,
// ChatInputCharCounter) rather than fragile positional/padding guesses. Any
// extra elements injected by other plugins (e.g., a chatbox avatar) stay
// inside the inner pill, and removed buttons (e.g., hidden gift button) are
// tolerated cleanly.

type Style = Record<string, unknown>
type Paint = { background?: unknown; border?: unknown }

const OLD = {
	buttonSize: 40,
	pillRadius: 24,
	pillBorder: 0,
	pillMargin: 4,
	pillPadding: 2,
	buttonMargin: 4,
}

const BOX_RESET: Style = {
	backgroundColor: 'transparent',
	borderWidth: 0,
	borderColor: 'transparent',
	borderRadius: 0,
	overflow: 'visible',
	shadowOpacity: 0,
	elevation: 0,
}

const ROW_RESET: Style = {
	paddingHorizontal: 0,
	paddingVertical: 0,
	gap: 0,
}

function styleEntries(style: unknown): unknown[] | null {
	if (style == null || style === false) return null
	return Array.isArray(style) ? style : [style]
}

function isFloatingInputBox(s: Style | null): s is Style {
	return Boolean(
		s &&
			s.flexDirection === 'column' &&
			s.overflow === 'hidden' &&
			'borderRadius' in s &&
			'borderWidth' in s &&
			'backgroundColor' in s,
	)
}

function isMainRow(s: Style | null): boolean {
	return Boolean(
		s &&
			s.flexDirection === 'row' &&
			s.alignItems === 'flex-end' &&
			'gap' in s &&
			'paddingHorizontal' in s &&
			'paddingVertical' in s,
	)
}

function isInputFlat(s: Style | null): boolean {
	return Boolean(
		s && s.flex === 1 && s.justifyContent === 'center' && 'marginLeft' in s,
	)
}

function hasMatchingStyle(
	node: ReactNode,
	test: (s: Style | null) => boolean,
): boolean {
	if (!isValidElement(node)) return false
	return (
		styleEntries((node as ReactElement<Props>).props.style)?.some(entry =>
			test(flattenStyle(entry)),
		) ?? false
	)
}

function typeName(type: unknown): string | undefined {
	if (typeof type === 'function') {
		const fn = type as { displayName?: string; name?: string }
		return fn.displayName ?? fn.name
	}
	if (typeof type === 'object' && type !== null) {
		const inner =
			(type as { type?: unknown }).type ?? (type as { render?: unknown }).render
		if (inner) return typeName(inner)
	}
}

// Shallow check (direct element or one wrapper View deep) for a target component.
function matchesComponent(
	node: ReactNode,
	expectedRef: unknown,
	expectedName: string,
	propPredicate?: (props: Props) => boolean,
): boolean {
	if (!isValidElement(node)) return false
	const el = node as ReactElement<Props>
	if (expectedRef && el.type === expectedRef) return true
	if (typeName(el.type) === expectedName) return true
	if (propPredicate?.(el.props)) return true
	const child = el.props.children
	if (isValidElement(child)) {
		const childEl = child as ReactElement<Props>
		if (expectedRef && childEl.type === expectedRef) return true
		if (typeName(childEl.type) === expectedName) return true
		if (propPredicate?.(childEl.props)) return true
	}
	return false
}

function isActionsNode(node: ReactNode): boolean {
	return matchesComponent(
		node,
		found.chatInputActions,
		'ChatInputActions',
		props => 'onPressAction' in props && 'isAppLauncherEnabled' in props,
	)
}

function isSendButtonNode(node: ReactNode): boolean {
	return matchesComponent(
		node,
		found.chatInputSendButton,
		'ChatInputSendButton',
		props => 'onSendMessage' in props && 'canSendVoiceMessage' in props,
	)
}

function isCharCounterNode(node: ReactNode): boolean {
	return matchesComponent(
		node,
		found.chatInputCharCounter,
		'ChatInputCharCounter',
		props => 'maxLength' in props && !('onSendMessage' in props),
	)
}

function circleStyle(paint: Paint): Style {
	return {
		width: OLD.buttonSize,
		height: OLD.buttonSize,
		borderRadius: OLD.buttonSize / 2,
		marginHorizontal: OLD.buttonMargin,
		alignItems: 'center',
		justifyContent: 'center',
		overflow: 'hidden',
		backgroundColor: paint.background,
	}
}

function pillStyle(paint: Paint): Style {
	return {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
		overflow: 'hidden',
		borderRadius: OLD.pillRadius,
		borderWidth: OLD.pillBorder,
		borderColor: paint.border,
		paddingHorizontal: OLD.pillPadding,
		marginHorizontal: OLD.pillMargin,
		minHeight: OLD.buttonSize - 2 * OLD.pillBorder,
		backgroundColor: paint.background,
	}
}

function styleCircleButton(
	node: ReactElement<Props>,
	paint: Paint,
	restyleInPlace: boolean,
): ReactElement {
	const fill = circleStyle(paint)
	if (restyleInPlace) {
		return cloneElement(node, {
			style: [
				node.props.style,
				{ padding: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 },
				fill,
			],
		})
	}
	return createElement(View, { style: fill as never }, node)
}

function restyleRow(children: ReactNode, paint: Paint): ReactNode {
	if (!Array.isArray(children)) return children

	const fieldIndex = children.findIndex(kid =>
		hasMatchingStyle(kid, isInputFlat),
	)
	if (fieldIndex < 0) return children

	const actionsIndices = new Set<number>()
	const sendIndices = new Set<number>()
	const trailingIndices = new Set<number>()

	children.forEach((kid, index) => {
		if (kid == null || typeof kid === 'boolean') return
		if (index < fieldIndex && isActionsNode(kid)) {
			actionsIndices.add(index)
		} else if (index > fieldIndex && isSendButtonNode(kid)) {
			sendIndices.add(index)
		} else if (index > fieldIndex && isCharCounterNode(kid)) {
			trailingIndices.add(index)
		}
	})

	const beforePill: ReactNode[] = []
	const pillKids: ReactNode[] = []
	const afterPill: ReactNode[] = []

	children.forEach((kid, index) => {
		if (kid == null || typeof kid === 'boolean') return
		if (actionsIndices.has(index) && isValidElement(kid)) {
			const el = kid as ReactElement<Props>
			// If ChatInputActions is wrapped in a plain padding View, restyle that
			// wrapper in place; otherwise wrap cleanly.
			const isWrapper = el.type === View
			beforePill.push(styleCircleButton(el, paint, isWrapper))
			return
		}
		if (sendIndices.has(index) && isValidElement(kid)) {
			afterPill.push(
				styleCircleButton(kid as ReactElement<Props>, paint, false),
			)
			return
		}
		if (trailingIndices.has(index)) {
			afterPill.push(kid)
			return
		}

		// Everything else (the text field, ChatInputRightActions, plus any custom
		// elements inserted by other plugins like a chatbox avatar) stays inside
		// the inner pill without shifting sibling indices.
		if (index === fieldIndex && isValidElement(kid)) {
			const fieldEl = kid as ReactElement<Props>
			pillKids.push(
				cloneElement(fieldEl, {
					style: [
						fieldEl.props.style,
						{ marginLeft: 6, marginRight: 0, paddingBottom: 0 },
					],
				}),
			)
		} else if (isValidElement(kid)) {
			const el = kid as ReactElement<Props>
			const flat = flattenStyle(el.props.style)
			// Drop the floating-pill bottom padding offset on right-side action wrappers.
			if (flat && 'paddingBottom' in flat && Object.keys(flat).length === 1) {
				pillKids.push(
					cloneElement(el, {
						style: [
							el.props.style,
							{ paddingBottom: 0, justifyContent: 'center' },
						],
					}),
				)
			} else {
				pillKids.push(kid)
			}
		} else {
			pillKids.push(kid)
		}
	})

	const pill = createElement(
		View,
		{ key: 'chatbar-restore-pill', style: pillStyle(paint) as never },
		...pillKids,
	)

	return [...beforePill, pill, ...afterPill]
}

// Walks inside FloatingChatInputContainer's children to transform
// floatingInputBox + floatingMainContents into the classic 329.13 pill/buttons.
export function applyClassicButtons(
	node: ReactNode,
	paint: Paint = {},
): ReactNode {
	if (Array.isArray(node)) {
		let changed = false
		const out = node.map(child => {
			const next = applyClassicButtons(child, paint)
			if (next !== child) changed = true
			return next
		})
		return changed ? out : node
	}
	if (!isValidElement(node)) return node

	const el = node as ReactElement<Props>
	const entries = styleEntries(el.props.style)
	let nextStyle: unknown[] | null = null
	let isRow = false

	if (entries) {
		const flats = entries.map(flattenStyle)
		const box = flats.find(isFloatingInputBox)
		if (box) {
			paint.background = box.backgroundColor
			paint.border = box.borderColor
			nextStyle = [...entries, BOX_RESET]
		} else if (flats.some(isMainRow)) {
			isRow = true
			nextStyle = [...entries, ROW_RESET]
		}
	}

	const children = el.props.children
	const nextChildren = isRow
		? restyleRow(children, paint)
		: applyClassicButtons(children, paint)

	if (!nextStyle && nextChildren === children) return el

	const patch: Partial<Props> | undefined = nextStyle
		? { style: nextStyle }
		: undefined
	return Array.isArray(nextChildren)
		? cloneElement(el, patch, ...nextChildren)
		: cloneElement(el, patch, nextChildren)
}
