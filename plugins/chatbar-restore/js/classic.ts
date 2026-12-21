import { Tokens } from '@valenced/discord/common/tokens'
import { after, before } from '@valenced/patcher'
import {
	cloneElement,
	createContext,
	createElement,
	isValidElement,
	useContext,
	useState,
} from 'react'
import { View } from 'react-native'
import { flattenStyle, isVisibleColor, resolvePillColor } from './colors'
import { found } from './state'
import type { ComponentType, ReactElement, ReactNode } from 'react'
import type { ThemeSurfaces } from './colors'
import type { Logger, Props } from './state'

// Classic 329.13 layout (always on):
// - Stock 358.15 (+ Hide Chat Buttons, Silent Typing, chatbox avatars):
//   40dp round filled (+) circle on the left, 40dp-tall rounded input pill in
//   the middle, and 40dp round filled Send/Mic circle on the right, spaced by
//   8dp gaps inside the docked strip.
// - Material You Expressive compatibility (dev.kmmiio99o.material-you-expressive):
//   When M3 Expressive's Chat Input option is enabled, it replaces
//   floatingMainContents inside floatingInputBox with its own composer element
//   (props: node, sendButton, sendIndex, backgroundColor, horizontalPadding,
//   verticalPadding, contextContent). We detect that element and meet in the
//   middle: pull the (+) add-media button out to the left in an M3 Expressive
//   squircle (borderRadius: 16, exact same measured height and fill as M3's
//   composer pill and circular Send button), keeping M3's pill and Send button
//   intact beside it inside our docked bar.

type Style = Record<string, unknown>

export type ClassicOptions = {
	fallbackBackground?: unknown
	gradientBackground?: unknown
	surfaces: ThemeSurfaces
}

type Paint = {
	background?: unknown
}

type ExpressiveComposerProps = Props & {
	node: ReactElement<Props>
	sendButton: ReactElement<Props>
	sendIndex: number
	backgroundColor?: unknown
	horizontalPadding: number
	verticalPadding: number
	contextContent?: ReactNode
}

const CLASSIC = {
	buttonSize: 40,
	pillRadius: 20,
	gap: 8,
}

// Material 3 Expressive rounded-square / squircle radius for action triggers
// (matches Material You Expressive's FAB corner radius: 16dp).
const EXPRESSIVE_SQUIRCLE_RADIUS = 16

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

// Authentic 329.13 outer spacing around the main input row (applied on the
// outermost row so full-width bars above it like ChatInputContextBar stay
// flush edge-to-edge without 12dp side gaps or 8dp top gaps).
const ROW_OUTER_PADDING: Style = {
	paddingHorizontal: 12,
	paddingTop: 8,
	paddingBottom: 8,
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

function isTextFieldProps(p: Props): boolean {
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

function isWrappedTextFieldElement(el: ReactElement<Props>): boolean {
	const p = el.props
	return (
		typeof p.id === 'string' &&
		p.props != null &&
		typeof p.props === 'object' &&
		isTextFieldProps(p.props as Props)
	)
}

function isTextFieldElement(el: ReactElement<Props>): boolean {
	if (found.chatInputNative && el.type === found.chatInputNative) return true
	if (typeName(el.type) === 'ChatInputNativeComponent') return true
	return isTextFieldProps(el.props) || isWrappedTextFieldElement(el)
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

function isExpressiveComposerElement(
	el: ReactElement<Props>,
): el is ReactElement<ExpressiveComposerProps> {
	if (typeof el.type !== 'function') return false
	const p = el.props
	return (
		isValidElement(p.node) &&
		isValidElement(p.sendButton) &&
		typeof p.sendIndex === 'number' &&
		typeof p.horizontalPadding === 'number' &&
		typeof p.verticalPadding === 'number'
	)
}

// mlemception.chatbuttons (https://67.mlem.my) replaces floatingMainContents's
// <View> with its own wrapper component V({ as: View, menu: true, ...props }).
function isChatButtonsRowElement(el: ReactElement<Props>): boolean {
	if (typeof el.type !== 'function') return false
	const p = el.props
	return (
		p.menu === true &&
		p.as === View &&
		Array.isArray(p.children) &&
		containsMatch(el, isTextFieldElement, 5)
	)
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

function buttonShellStyle(size: number, radius: number, bg: unknown): Style {
	return {
		width: size,
		height: size,
		minWidth: size,
		minHeight: size,
		maxWidth: size,
		maxHeight: size,
		borderRadius: radius,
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

function circleStyle(bg: unknown): Style {
	return buttonShellStyle(CLASSIC.buttonSize, CLASSIC.buttonSize / 2, bg)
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
		paddingRight: 8,
		paddingVertical: 0,
		marginHorizontal: 0,
		gap: 8,
		minHeight: CLASSIC.buttonSize,
		...(bg != null ? { backgroundColor: bg } : null),
	}
}

// Temporary workaround for Better Chat Buttons returning null inside
// ChatInputSendButton (Valenced/valenced-community-plugins#97): instead of
// wrapping <ChatInputSendButton /> in an outer 40dp View (which leaves an empty
// circle behind when a plugin returns null), pass the circle fill via context
// and wrap only non-null rendered output in patchSendButton().
// Safe to remove once upstream #97 is fixed (see AGENTS.md / docs/DEVELOPMENT.md).
const SendCircleContext = createContext<unknown>(undefined)

const ROUND_SEND_STYLE: Style = {
	width: CLASSIC.buttonSize,
	height: CLASSIC.buttonSize,
	minWidth: CLASSIC.buttonSize,
	minHeight: CLASSIC.buttonSize,
	borderRadius: CLASSIC.buttonSize / 2,
}

export function patchSendButton(exports: unknown, logger: Logger) {
	const memo = (
		exports as
			| { default?: { type?: (...args: unknown[]) => unknown } }
			| undefined
	)?.default
	if (!memo || typeof memo.type !== 'function') return

	found.sendButtonPatched = true
	logger.log('Patched ChatInputSendButton via patcher.after')
	const unpatch = after(
		memo as { type: (...args: unknown[]) => unknown },
		'type',
		res => {
			// Always call useContext unconditionally to satisfy Rules of Hooks.
			const bg = useContext(SendCircleContext)
			if (bg == null || res == null || typeof res === 'boolean') return res
			// Normalize ChatInputSendButton's outer container to 40x40 so Discord
			// 358.15's wider floating send pill (CHAT_INPUT_SEND_BUTTON_WIDTH) is
			// centered cleanly inside our 40dp round circle instead of getting
			// clipped on the left and right edges.
			const sized = isValidElement(res)
				? cloneElement(res as ReactElement<Props>, {
						style: [
							(res as ReactElement<Props>).props.style,
							{
								width: CLASSIC.buttonSize,
								height: CLASSIC.buttonSize,
								alignItems: 'center',
								justifyContent: 'center',
							},
						],
					})
				: res
			return createElement(
				View,
				{ style: circleStyle(bg) as never },
				sized as ReactNode,
			)
		},
	)
	return () => {
		found.sendButtonPatched = false
		unpatch()
	}
}

// Force ChatInputActionButton inside our Send circle to an exact 40x40 round
// circle (matching 329.13) so Discord 358.15's wider blue Send pill does not
// have flat clipped left/right edges when text is entered.
export function patchActionButton(exports: unknown, logger: Logger) {
	const memo = (
		exports as
			| { default?: { type?: (...args: unknown[]) => unknown } }
			| undefined
	)?.default
	if (!memo || typeof memo.type !== 'function') return

	logger.log('Patched ChatInputActionButton via patcher.before')
	return before(
		memo as { type: (...args: unknown[]) => unknown },
		'type',
		args => {
			const bg = useContext(SendCircleContext)
			if (bg == null) return args
			const props = args[0] as Props | undefined
			if (!props) return args
			return [
				{
					...props,
					style: [props.style, ROUND_SEND_STYLE],
					...(props.activeStyle != null
						? { activeStyle: [props.activeStyle, ROUND_SEND_STYLE] }
						: null),
				},
				...args.slice(1),
			]
		},
	)
}

// Walk through plain View wrappers (such as Discord's padding wrapper or a
// plugin's row wrapper like Chatbox Avatar's afterJSX row) and apply wrapTarget
// ONLY to the target button (ChatInputActions or ChatInputSendButton), keeping
// any injected siblings (e.g. an avatar) outside as clean peers in the row.
function wrapTargetInSlot(
	node: ReactNode,
	isTarget: (el: ReactElement<Props>) => boolean,
	wrapTarget: (el: ReactElement<Props>) => ReactElement,
	inPlaceShell?: Style,
): ReactNode {
	if (Array.isArray(node)) {
		let changed = false
		const out = node.map(child => {
			const next = wrapTargetInSlot(child, isTarget, wrapTarget, inPlaceShell)
			if (next !== child) changed = true
			return next
		})
		return changed ? out : node
	}
	if (!isValidElement(node)) return node

	const el = node as ReactElement<Props>

	if (isTarget(el)) {
		return wrapTarget(el)
	}

	if (el.type === View) {
		const children = el.props.children
		if (
			inPlaceShell &&
			isValidElement(children) &&
			isTarget(children as ReactElement<Props>)
		) {
			return cloneElement(el, {
				style: [el.props.style, inPlaceShell],
			})
		}

		const nextChildren = wrapTargetInSlot(
			children,
			isTarget,
			wrapTarget,
			inPlaceShell,
		)
		if (nextChildren === children) return el

		const isMultiChild =
			Array.isArray(children) && children.filter(isValidElement).length > 1
		const wrapperPatch: Style = {
			padding: 0,
			paddingTop: 0,
			paddingBottom: 0,
			paddingLeft: 0,
			paddingRight: 0,
			overflow: 'visible',
			...(isMultiChild ? { gap: 4 } : null),
		}
		return cloneElement(
			el,
			{ style: [el.props.style, wrapperPatch] },
			...(Array.isArray(nextChildren) ? nextChildren : [nextChildren]),
		)
	}

	// Descend through transparent React Context Providers (such as
	// mlemception.chatbuttons's <S.Provider value={true}> around SendButton)
	// so the target button inside still receives its circle shell/context.
	if (
		typeof el.type === 'object' &&
		el.type !== null &&
		'value' in el.props &&
		el.props.children != null
	) {
		const nextChildren = wrapTargetInSlot(
			el.props.children,
			isTarget,
			wrapTarget,
			inPlaceShell,
		)
		if (nextChildren === el.props.children) return el
		return cloneElement(
			el,
			undefined,
			...(Array.isArray(nextChildren) ? nextChildren : [nextChildren]),
		)
	}

	return el
}

function wrapWithShell(shell: Style) {
	return (el: ReactElement<Props>) =>
		createElement(View, { key: el.key ?? undefined, style: shell as never }, el)
}

// Collapsible circle/pill wrapper used for ChatInputActions when
// mlemception.chatbuttons is active: if the user moves every left action button
// into the Chat Buttons menu, its hidden buttons take 0 width (position:
// 'absolute', opacity: 0) and this wrapper collapses cleanly so no empty 40dp
// circle or phantom left gap remains while keeping the buttons mounted.
function AutoHideCircleSlot({
	bg,
	children,
}: {
	bg: unknown
	children?: ReactNode
}) {
	const [hasContent, setHasContent] = useState(true)
	return createElement(
		View,
		{
			pointerEvents: hasContent ? 'auto' : 'none',
			style: (hasContent
				? {
						minWidth: CLASSIC.buttonSize,
						height: CLASSIC.buttonSize,
						borderRadius: CLASSIC.buttonSize / 2,
						paddingHorizontal: 0,
						alignItems: 'center',
						justifyContent: 'center',
						overflow: 'hidden',
						...(bg != null ? { backgroundColor: bg } : null),
					}
				: {
						position: 'relative',
						width: 0,
						height: 0,
						marginRight: -CLASSIC.gap,
						opacity: 0,
						overflow: 'visible',
					}) as never,
		},
		createElement(
			View,
			{
				collapsable: false,
				style: (hasContent
					? {
							flexDirection: 'row',
							alignItems: 'center',
							justifyContent: 'center',
						}
					: {
							// Keep the measuring view unconstrained (position: 'absolute')
							// while collapsed so toggling a button back ON in Chat Buttons
							// immediately lays out at its real width and fires onLayout.
							position: 'absolute',
							top: 0,
							left: 0,
							flexDirection: 'row',
							alignItems: 'center',
							justifyContent: 'center',
						}) as never,
				onLayout: (event: {
					nativeEvent?: { layout?: { width?: number } }
				}) => {
					const width = event?.nativeEvent?.layout?.width ?? 0
					const next = width > 4
					setHasContent(prev => (prev === next ? prev : next))
				},
			},
			children,
		),
	)
}

function styleActionsSlot(
	node: ReactNode,
	bg: unknown,
	autoHide = false,
): ReactNode {
	if (autoHide) {
		return wrapTargetInSlot(node, isActionsElement, el =>
			createElement(AutoHideCircleSlot, { key: el.key ?? undefined, bg }, el),
		)
	}
	const shell = circleStyle(bg)
	return wrapTargetInSlot(node, isActionsElement, wrapWithShell(shell), shell)
}

function styleSendSlot(node: ReactNode, bg: unknown): ReactNode {
	if (found.sendButtonPatched && bg != null) {
		return wrapTargetInSlot(node, isSendButtonElement, el =>
			createElement(
				SendCircleContext.Provider,
				{ key: el.key ?? undefined, value: bg },
				el,
			),
		)
	}
	const shell = circleStyle(bg)
	return wrapTargetInSlot(
		node,
		isSendButtonElement,
		wrapWithShell(shell),
		shell,
	)
}

function defaultExpressiveSize(verticalPadding: number): number {
	const mobileTokens = (
		Tokens as {
			default?: {
				modules?: { mobile?: { CHAT_INPUT_SEND_BUTTON_HEIGHT?: number } }
			}
		}
	).default?.modules?.mobile
	const sendH = mobileTokens?.CHAT_INPUT_SEND_BUTTON_HEIGHT
	return typeof sendH === 'number' && sendH > 0
		? sendH + verticalPadding * 2
		: 48
}

// Middle-ground wrapper when Material You Expressive's Chat Input is enabled:
// separates the (+) add-media button to the left in an M3 Expressive squircle
// (borderRadius: 16) sized dynamically to match M3's exact composer height,
// while letting M3's pill and circular Send button render untouched beside it.
function ExpressiveMiddleGroundRow({
	composer,
	fallbackBg,
}: {
	composer: ReactElement<ExpressiveComposerProps>
	fallbackBg: unknown
}) {
	const p = composer.props
	const [measuredSize, setMeasuredSize] = useState<number | undefined>(
		undefined,
	)

	const baseSize = measuredSize ?? defaultExpressiveSize(p.verticalPadding)
	const bg = isVisibleColor(p.backgroundColor) ? p.backgroundColor : fallbackBg

	const rowChildren = p.node.props.children
	if (!Array.isArray(rowChildren)) return composer

	const fieldIndex = rowChildren.findIndex(kid =>
		containsMatch(kid, isTextFieldElement, 4),
	)
	const actionsIndex = rowChildren.findIndex(
		(kid, i) =>
			(fieldIndex < 0 || i < fieldIndex) &&
			containsMatch(kid, isActionsElement, 3),
	)
	if (actionsIndex < 0) return composer

	const actionsKid = rowChildren[actionsIndex]
	if (!isValidElement(actionsKid)) return composer

	// Replace the actions slot with null (instead of splicing) so M3's
	// props.sendIndex stays aligned with sendButton in p.node.props.children.
	const nextRowChildren = rowChildren.map((kid, i) => {
		if (i === actionsIndex) return null
		if (i === fieldIndex && isValidElement(kid)) {
			const fieldEl = kid as ReactElement<Props>
			return cloneElement(fieldEl, {
				style: [fieldEl.props.style, { marginLeft: 2 }],
			})
		}
		return kid
	})

	const origOnLayout = p.node.props.onLayout as
		| ((event: { nativeEvent?: { layout?: { height?: number } } }) => void)
		| undefined

	const nextNode = cloneElement(
		p.node,
		{
			onLayout: (event: { nativeEvent?: { layout?: { height?: number } } }) => {
				origOnLayout?.(event)
				const h = event?.nativeEvent?.layout?.height
				if (typeof h === 'number' && h > 0) {
					const nextSize = Math.round(h + p.verticalPadding * 2)
					setMeasuredSize(prev => prev ?? nextSize)
				}
			},
		},
		...nextRowChildren,
	)

	const nextComposer = cloneElement(composer, { node: nextNode })
	const addShell = buttonShellStyle(baseSize, EXPRESSIVE_SQUIRCLE_RADIUS, bg)
	const addButton = wrapTargetInSlot(
		actionsKid,
		isActionsElement,
		wrapWithShell(addShell),
		addShell,
	)

	return createElement(
		View,
		{
			pointerEvents: 'box-none',
			style: {
				flexDirection: 'row',
				alignItems: 'flex-end',
				gap: CLASSIC.gap,
				...ROW_OUTER_PADDING,
			} as never,
		},
		addButton,
		createElement(
			View,
			{ pointerEvents: 'box-none', style: { flex: 1, minWidth: 0 } as never },
			nextComposer,
		),
	)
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

const FIELD_STYLE: Style = {
	flex: 1,
	marginLeft: 0,
	marginRight: 0,
	paddingTop: 0,
	paddingBottom: 0,
	paddingVertical: 0,
	justifyContent: 'center',
}

function restyleMainRow(
	children: ReactNode[],
	bg: unknown,
	autoHideActions = false,
): ReactNode[] {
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
			beforePill.push(styleActionsSlot(kid, bg, autoHideActions))
			return
		}
		if (sendIndices.has(index) && isValidElement(kid)) {
			afterPill.push(styleSendSlot(kid, bg))
			return
		}
		if (trailingIndices.has(index)) {
			afterPill.push(kid)
			return
		}

		// Everything else (the text field, ChatInputRightActions, Silent Typing,
		// chatbox avatar, Chat Buttons menu button, etc.) stays inside the 40dp
		// inner pill.
		if (index === fieldIndex && isValidElement(kid)) {
			const fieldEl = kid as ReactElement<Props>
			if (isWrappedTextFieldElement(fieldEl)) {
				const inner = fieldEl.props.props as Props
				pillKids.push(
					cloneElement(fieldEl, {
						props: {
							...inner,
							style: [inner.style, FIELD_STYLE],
						},
					}),
				)
			} else {
				pillKids.push(
					cloneElement(fieldEl, {
						style: [fieldEl.props.style, FIELD_STYLE],
					}),
				)
			}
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

type ChatButtonsCompatProps = Props & {
	__chatbarBg?: unknown
}

const chatButtonsWrappers = new WeakMap<
	(props: Props) => ReactNode,
	ComponentType<ChatButtonsCompatProps>
>()

// Let mlemception.chatbuttons's V() execute first with its untouched original
// props (as: View, menu: true, original children) so it keeps SendButton out
// of the menu and splices its menu button in the right place, then apply our
// classic 329.13 circles + inner pill to V()'s rendered <View> row.
function restyleChatButtonsOutput(node: ReactNode, bg: unknown): ReactNode {
	if (!isValidElement(node)) return node
	const el = node as ReactElement<Props>
	const child = el.props.children

	if (isValidElement(child)) {
		const rowEl = child as ReactElement<Props>
		if (Array.isArray(rowEl.props.children)) {
			const nextKids = restyleMainRow(rowEl.props.children, bg, true)
			if (nextKids !== rowEl.props.children) {
				const entries = styleEntries(rowEl.props.style) ?? []
				const nextRow = cloneElement(
					rowEl,
					{ style: [...entries, ROW_STYLE, ROW_OUTER_PADDING] },
					...nextKids,
				)
				return cloneElement(el, undefined, nextRow)
			}
		}
	}

	if (Array.isArray(child)) {
		const nextKids = restyleMainRow(child, bg, true)
		if (nextKids !== child) {
			const entries = styleEntries(el.props.style) ?? []
			return cloneElement(
				el,
				{ style: [...entries, ROW_STYLE, ROW_OUTER_PADDING] },
				...nextKids,
			)
		}
	}

	return el
}

function getChatButtonsWrapper(
	origV: (props: Props) => ReactNode,
): ComponentType<ChatButtonsCompatProps> {
	const cached = chatButtonsWrappers.get(origV)
	if (cached) return cached
	const wrapped: ComponentType<ChatButtonsCompatProps> = props => {
		const { __chatbarBg, ...origProps } = props
		return restyleChatButtonsOutput(origV(origProps), __chatbarBg)
	}
	chatButtonsWrappers.set(origV, wrapped)
	return wrapped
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

	// Material You Expressive compatibility: if M3 Expressive's chat input
	// composer replaced floatingMainContents, keep M3's pill + Send circle and
	// separate (+) into a matching M3 Expressive squircle on the left.
	if (isExpressiveComposerElement(el)) {
		const fallbackBg = resolvePillColor(
			el.props.backgroundColor ?? paint.background,
			options.surfaces,
		)
		return createElement(ExpressiveMiddleGroundRow, {
			key: el.key ?? 'chatbar-restore-m3-row',
			composer: el,
			fallbackBg,
		})
	}

	const children = el.props.children

	// Capture pill surface color from any pill-shaped ancestor of the text field.
	if (paint.background == null) {
		const detected = detectPillBoxBackground(el)
		if (detected != null && containsMatch(el, isTextFieldElement, 5)) {
			paint.background = detected
		}
	}

	const bg =
		options.gradientBackground ??
		resolvePillColor(paint.background, options.surfaces)

	// mlemception.chatbuttons compatibility: wrap V() so it runs first on the
	// unmodified floatingMainContents children before we group them into our
	// 40dp circles and 40dp inner pill.
	if (isChatButtonsRowElement(el)) {
		const wrappedType = getChatButtonsWrapper(
			el.type as (props: Props) => ReactNode,
		)
		return createElement(wrappedType, {
			...(el.props as Props),
			key: el.key ?? undefined,
			__chatbarBg: bg,
		})
	}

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

			// Case 1: Outer split row (another plugin moved SendButton out next to
			// the pill box, while Actions/RightActions remain inside the pill box).
			if (
				sendSiblingIdx >= 0 &&
				!hasSiblingActions &&
				!hasSiblingRight &&
				containsMatch(textChild, isActionsElement, 4)
			) {
				const styledTextChild = walkTree(textChild, paint, options, true)
				const sendBg =
					options.gradientBackground ??
					resolvePillColor(paint.background, options.surfaces)
				const nextKids = children.map((kid, i) => {
					if (i === textChildIdx) return styledTextChild
					if (i === sendSiblingIdx && isValidElement(kid)) {
						return styleSendSlot(kid, sendBg)
					}
					return kid
				})
				const entries = styleEntries(el.props.style) ?? []
				return cloneElement(
					el,
					{
						style: [
							...entries,
							ROW_STYLE,
							...(insideSplitRow ? [] : [ROW_OUTER_PADDING]),
						],
					},
					...nextKids,
				)
			}

			// Case 2: Main row (holds Actions, TextField, RightActions, and optionally
			// SendButton / CharCounter as direct children).
			if (hasSiblingActions || hasSiblingRight || sendSiblingIdx >= 0) {
				const textChildIsSelfField =
					isValidElement(textChild) &&
					(isTextFieldElement(textChild as ReactElement<Props>) ||
						!containsMatch(textChild, isActionsElement, 4))
				if (textChildIsSelfField) {
					const nextKids = restyleMainRow(children, bg)
					const entries = styleEntries(el.props.style) ?? []
					return cloneElement(
						el,
						{
							style: [
								...entries,
								ROW_STYLE,
								...(insideSplitRow ? [] : [ROW_OUTER_PADDING]),
							],
						},
						...nextKids,
					)
				}
			}
		}
	}

	// Case 3: Pill chrome wrapper (floatingInputBox) wrapping the main row and
	// optional ContextBar / EmojiSuggestionBarLarge. Strip its outer chrome so
	// our 40dp circles and 40dp inner pill sit directly on the docked bar.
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
