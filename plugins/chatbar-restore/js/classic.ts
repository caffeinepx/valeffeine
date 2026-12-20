import { cloneElement, createElement, isValidElement } from 'react'
import { View } from 'react-native'
import { flattenStyle, isVisibleColor, resolvePillColor } from './colors'
import { found } from './state'
import type { ReactElement, ReactNode } from 'react'
import type { ThemeSurfaces } from './colors'
import type { Props } from './state'

// Classic 329.13 layout: 40dp round filled (+) circle on the left, 40dp-tall
// rounded input pill in the middle (text field + SilentTyping + emoji/gift +
// any plugin-injected items), and 40dp round filled Send/Mic circle on the
// right, spaced by 8dp gaps inside a 12dp-padded docked strip.
//
// Matching is driven by actual Discord component identity (with prop/name
// fallbacks) rather than fragile style-key checklists, so it works cleanly on:
//   - stock Discord 358.15 (SendButton inside floatingMainContents)
//   - Material You Design / split-send plugins (SendButton already pulled out
//     into a sibling wrapper next to the pill)
//   - Hide Chat Buttons (gift button removed)
//   - Silent Typing / chatbox avatar plugins (extra items inside the pill)

type Style = Record<string, unknown>

export type ClassicOptions = {
	fallbackBackground?: unknown
	forceOpaque: boolean
	surfaces: ThemeSurfaces
}

type Paint = {
	background?: unknown
}

const CLASSIC = {
	buttonSize: 40,
	pillRadius: 20,
	gap: 8,
}

const BOX_RESET: Style = {
	backgroundColor: 'transparent',
	borderWidth: 0,
	borderColor: 'transparent',
	borderRadius: 0,
	overflow: 'visible',
	shadowOpacity: 0,
	elevation: 0,
	paddingHorizontal: 0,
	paddingVertical: 0,
	paddingTop: 0,
	paddingBottom: 0,
	paddingLeft: 0,
	paddingRight: 0,
	minHeight: undefined,
	height: undefined,
}

const ROW_STYLE: Style = {
	flexDirection: 'row',
	alignItems: 'flex-end',
	paddingHorizontal: 0,
	paddingVertical: 0,
	paddingTop: 0,
	paddingBottom: 0,
	marginHorizontal: 0,
	marginVertical: 0,
	gap: CLASSIC.gap,
	minHeight: CLASSIC.buttonSize,
}

function styleEntries(style: unknown): unknown[] | null {
	if (style == null || style === false) return null
	return Array.isArray(style) ? style : [style]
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

function isInputFlatStyle(s: Style | null): boolean {
	return Boolean(
		s && s.flex === 1 && s.justifyContent === 'center' && 'marginLeft' in s,
	)
}

function isActionsElement(el: ReactElement<Props>): boolean {
	if (found.chatInputActions && el.type === found.chatInputActions) return true
	if (typeName(el.type) === 'ChatInputActions') return true
	const p = el.props
	return (
		('onPressAction' in p && 'isAppLauncherEnabled' in p) ||
		('onAttachPress' in p && 'onPollsPress' in p)
	)
}

function isTextFieldElement(el: ReactElement<Props>): boolean {
	if (found.chatInputNative && el.type === found.chatInputNative) return true
	if (typeName(el.type) === 'ChatInputNativeComponent') return true
	const p = el.props
	if (
		('onChangeContentSize' in p && 'placeholder' in p) ||
		('onPasteImage' in p && 'editable' in p)
	) {
		return true
	}
	return (
		styleEntries(p.style)?.some(entry =>
			isInputFlatStyle(flattenStyle(entry)),
		) ?? false
	)
}

function isRightActionsElement(el: ReactElement<Props>): boolean {
	if (found.chatInputRightActions && el.type === found.chatInputRightActions)
		return true
	if (typeName(el.type) === 'ChatInputRightActions') return true
	const p = el.props
	return 'onPressExpression' in p && 'shouldShowGiftButton' in p
}

function isSendButtonElement(el: ReactElement<Props>): boolean {
	if (found.chatInputSendButton && el.type === found.chatInputSendButton)
		return true
	if (typeName(el.type) === 'ChatInputSendButton') return true
	const p = el.props
	return (
		'onSendMessage' in p &&
		('canSendVoiceMessage' in p || 'hasPendingAttachments' in p)
	)
}

function isCharCounterElement(el: ReactElement<Props>): boolean {
	if (found.chatInputCharCounter && el.type === found.chatInputCharCounter)
		return true
	if (typeName(el.type) === 'ChatInputCharCounter') return true
	const p = el.props
	return 'maxLength' in p && !('onSendMessage' in p)
}

function containsMatch(
	node: ReactNode,
	predicate: (el: ReactElement<Props>) => boolean,
	maxDepth = 5,
): boolean {
	if (maxDepth < 0 || node == null || typeof node === 'boolean') return false
	if (Array.isArray(node)) {
		return node.some(child => containsMatch(child, predicate, maxDepth))
	}
	if (!isValidElement(node)) return false
	const el = node as ReactElement<Props>
	if (predicate(el)) return true
	if (maxDepth === 0) return false
	return containsMatch(el.props.children, predicate, maxDepth - 1)
}

function circleStyle(bg: unknown): Style {
	return {
		width: CLASSIC.buttonSize,
		height: CLASSIC.buttonSize,
		minWidth: CLASSIC.buttonSize,
		minHeight: CLASSIC.buttonSize,
		maxWidth: CLASSIC.buttonSize,
		maxHeight: CLASSIC.buttonSize,
		borderRadius: CLASSIC.buttonSize / 2,
		margin: 0,
		marginHorizontal: 0,
		marginVertical: 0,
		marginLeft: 0,
		marginRight: 0,
		marginTop: 0,
		marginBottom: 0,
		padding: 0,
		paddingHorizontal: 0,
		paddingVertical: 0,
		paddingLeft: 0,
		paddingRight: 0,
		paddingTop: 0,
		paddingBottom: 0,
		alignItems: 'center',
		justifyContent: 'center',
		overflow: 'hidden',
		borderWidth: 0,
		...(bg != null ? { backgroundColor: bg } : null),
	}
}

function pillStyle(bg: unknown): Style {
	return {
		flex: 1,
		flexDirection: 'row',
		alignItems: 'center',
		overflow: 'hidden',
		borderRadius: CLASSIC.pillRadius,
		borderWidth: 0,
		paddingLeft: 12,
		paddingRight: 4,
		paddingVertical: 0,
		marginHorizontal: 0,
		minHeight: CLASSIC.buttonSize,
		...(bg != null ? { backgroundColor: bg } : null),
	}
}

function styleCircleNode(node: ReactElement<Props>, bg: unknown): ReactElement {
	const fill = circleStyle(bg)
	// If the button is already wrapped in a plain View (e.g. ChatInput's
	// actions wrapper or Material You Design's send circle wrapper), restyle
	// that wrapper in place to avoid double-wrapping.
	if (node.type === View) {
		return cloneElement(node, {
			style: [node.props.style, fill],
		})
	}
	return createElement(View, { style: fill as never }, node)
}

function detectPillBoxBackground(el: ReactElement<Props>): unknown {
	const flat = flattenStyle(el.props.style)
	if (!flat) return undefined
	const hasShape =
		(typeof flat.borderRadius === 'number' && flat.borderRadius > 0) ||
		flat.overflow === 'hidden' ||
		'borderWidth' in flat
	if (hasShape && isVisibleColor(flat.backgroundColor)) {
		return flat.backgroundColor
	}
	return undefined
}

function isPillChromeBox(el: ReactElement<Props>): boolean {
	if (el.type !== View) return false
	const flat = flattenStyle(el.props.style)
	if (!flat) return false
	const hasBg = isVisibleColor(flat.backgroundColor)
	const hasRadius =
		typeof flat.borderRadius === 'number' && flat.borderRadius > 0
	const hasBorder = typeof flat.borderWidth === 'number' && flat.borderWidth > 0
	return (hasBg && (hasRadius || flat.overflow === 'hidden')) || hasBorder
}

function restyleMainRow(children: ReactNode[], bg: unknown): ReactNode[] {
	const fieldIndex = children.findIndex(kid =>
		containsMatch(kid, isTextFieldElement, 4),
	)
	if (fieldIndex < 0) return children

	const actionsIndices = new Set<number>()
	const sendIndices = new Set<number>()
	const trailingIndices = new Set<number>()

	children.forEach((kid, index) => {
		if (kid == null || typeof kid === 'boolean') return
		if (index < fieldIndex && containsMatch(kid, isActionsElement, 3)) {
			actionsIndices.add(index)
		} else if (
			index > fieldIndex &&
			containsMatch(kid, isSendButtonElement, 3)
		) {
			sendIndices.add(index)
		} else if (
			index > fieldIndex &&
			containsMatch(kid, isCharCounterElement, 2)
		) {
			trailingIndices.add(index)
		}
	})

	const beforePill: ReactNode[] = []
	const pillKids: ReactNode[] = []
	const afterPill: ReactNode[] = []

	children.forEach((kid, index) => {
		if (kid == null || typeof kid === 'boolean') return

		if (actionsIndices.has(index) && isValidElement(kid)) {
			beforePill.push(styleCircleNode(kid as ReactElement<Props>, bg))
			return
		}
		if (sendIndices.has(index) && isValidElement(kid)) {
			afterPill.push(styleCircleNode(kid as ReactElement<Props>, bg))
			return
		}
		if (trailingIndices.has(index)) {
			afterPill.push(kid)
			return
		}

		// Everything else (the text field, ChatInputRightActions, Silent Typing,
		// chatbox avatar, etc.) stays inside the 40dp inner pill.
		if (index === fieldIndex && isValidElement(kid)) {
			const fieldEl = kid as ReactElement<Props>
			pillKids.push(
				cloneElement(fieldEl, {
					style: [
						fieldEl.props.style,
						{
							flex: 1,
							marginLeft: 0,
							marginRight: 0,
							paddingTop: 0,
							paddingBottom: 0,
							paddingVertical: 0,
							justifyContent: 'center',
						},
					],
				}),
			)
		} else if (isValidElement(kid)) {
			const el = kid as ReactElement<Props>
			const flat = flattenStyle(el.props.style)
			// Strip Discord's floating-pill bottom padding offset on right-side
			// action wrappers so icons sit vertically centered inside the 40dp pill.
			if (
				el.type === View &&
				flat &&
				'paddingBottom' in flat &&
				Object.keys(flat).length <= 2
			) {
				pillKids.push(
					cloneElement(el, {
						style: [
							el.props.style,
							{
								paddingBottom: 0,
								paddingTop: 0,
								justifyContent: 'center',
								alignItems: 'center',
							},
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
		{ key: 'chatbar-restore-pill', style: pillStyle(bg) as never },
		...pillKids,
	)

	return [...beforePill, pill, ...afterPill]
}

function walkTree(
	node: ReactNode,
	paint: Paint,
	options: ClassicOptions,
	insideSplitRow: boolean,
): ReactNode {
	if (Array.isArray(node)) {
		let changed = false
		const out = node.map(child => {
			const next = walkTree(child, paint, options, insideSplitRow)
			if (next !== child) changed = true
			return next
		})
		return changed ? out : node
	}
	if (!isValidElement(node)) return node

	const el = node as ReactElement<Props>
	const children = el.props.children

	// Capture pill surface color from any pill-shaped ancestor of the text field.
	if (paint.background == null) {
		const detected = detectPillBoxBackground(el)
		if (detected != null && containsMatch(el, isTextFieldElement, 5)) {
			paint.background = detected
		}
	}

	const bg = resolvePillColor(
		paint.background,
		options.surfaces,
		options.forceOpaque,
	)

	if (Array.isArray(children)) {
		const textChildIdx = children.findIndex(kid =>
			containsMatch(kid, isTextFieldElement, 5),
		)

		if (textChildIdx >= 0) {
			const textChild = children[textChildIdx]
			const hasSiblingActions = children.some(
				(kid, i) =>
					i !== textChildIdx && containsMatch(kid, isActionsElement, 3),
			)
			const hasSiblingRight = children.some(
				(kid, i) =>
					i !== textChildIdx && containsMatch(kid, isRightActionsElement, 3),
			)
			const sendSiblingIdx = children.findIndex(
				(kid, i) =>
					i !== textChildIdx && containsMatch(kid, isSendButtonElement, 3),
			)

			// Case 1: Outer split row (e.g., Material You Design moved SendButton out
			// next to the pill box, while Actions/RightActions are still inside the
			// pill box subtree).
			if (
				sendSiblingIdx >= 0 &&
				!hasSiblingActions &&
				!hasSiblingRight &&
				containsMatch(textChild, isActionsElement, 4)
			) {
				const styledTextChild = walkTree(textChild, paint, options, true)
				const sendBg = resolvePillColor(
					paint.background,
					options.surfaces,
					options.forceOpaque,
				)
				const nextKids = children.map((kid, i) => {
					if (i === textChildIdx) return styledTextChild
					if (i === sendSiblingIdx && isValidElement(kid)) {
						return styleCircleNode(kid as ReactElement<Props>, sendBg)
					}
					return kid
				})
				const entries = styleEntries(el.props.style) ?? []
				return cloneElement(el, { style: [...entries, ROW_STYLE] }, ...nextKids)
			}

			// Case 2: Main row (holds Actions, TextField, RightActions, and optionally
			// SendButton / CharCounter as direct children).
			if (hasSiblingActions || hasSiblingRight || sendSiblingIdx >= 0) {
				// Make sure we only match the innermost row (not an ancestor wrapping a
				// deeper row that already holds the field + actions).
				const textChildIsSelfField =
					isValidElement(textChild) &&
					(isTextFieldElement(textChild as ReactElement<Props>) ||
						!containsMatch(textChild, isActionsElement, 4))
				if (textChildIsSelfField) {
					const nextKids = restyleMainRow(children, bg)
					const entries = styleEntries(el.props.style) ?? []
					return cloneElement(
						el,
						{ style: [...entries, ROW_STYLE] },
						...nextKids,
					)
				}
			}
		}
	}

	// Case 3: Pill chrome wrapper (floatingInputBox / M3 pill box) wrapping the
	// main row and optional ContextBar / EmojiSuggestionBarLarge. Strip its outer
	// box chrome so our 40dp circles and 40dp inner pill stand cleanly on the bar.
	let nextStyle: unknown[] | null = null
	if (isPillChromeBox(el) && containsMatch(el, isTextFieldElement, 5)) {
		const entries = styleEntries(el.props.style) ?? []
		nextStyle = [
			...entries,
			BOX_RESET,
			...(insideSplitRow ? [{ flex: 1 }] : []),
		]
	}

	const nextChildren = walkTree(children, paint, options, false)
	if (!nextStyle && nextChildren === children) return el

	const patch: Partial<Props> | undefined = nextStyle
		? { style: nextStyle }
		: undefined
	return Array.isArray(nextChildren)
		? cloneElement(el, patch, ...nextChildren)
		: cloneElement(el, patch, nextChildren)
}

export function applyClassicButtons(
	node: ReactNode,
	options: ClassicOptions,
): ReactNode {
	const paint: Paint = {}
	return walkTree(node, paint, options, false)
}
