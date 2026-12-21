import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { getStore, Stores } from '@valenced/discord/flux'
import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { ReactNativeSafeAreaContext } from '@valenced/externals/react-native-safe-area-context'
import {
	getModuleDependencies,
	isModuleInitialized,
} from '@valenced/modules/metro'
import { memo, useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import {
	clipViewModule,
	HomeTabIcon,
	NotificationsTabIcon,
	SettingsTabIcon,
	YouTabIcon,
} from './icons'
import { switchTab } from './navigation'
import { found, useFoundModules, useSettings } from './state'
import type { ReactNode } from 'react'
import type {
	Badge,
	ClientThemesUtilsModule,
	ProfileTheme,
	Tab,
	UserProfileColorsModule,
} from './state'

export const CLIENT_THEMES_UTILS_PATH =
	'modules/client_themes/native/ClientThemesUtils.tsx'
export const USER_PROFILE_COLORS_PATH =
	'modules/user_profile/hooks/native/useUserProfileColors.tsx'

function lookupClientThemesUtils(): ClientThemesUtilsModule | undefined {
	if (found.clientThemesUtils) return found.clientThemesUtils
	const [exports] = lookupModuleWithImportedPath(
		CLIENT_THEMES_UTILS_PATH,
	) as ClientThemesUtilsModule[]
	if (exports) found.clientThemesUtils = exports
	return exports
}

function lookupUserProfileColors(): UserProfileColorsModule | undefined {
	if (found.userProfileColors) return found.userProfileColors
	const [exports] = lookupModuleWithImportedPath(
		USER_PROFILE_COLORS_PATH,
	) as UserProfileColorsModule[]
	if (exports) found.userProfileColors = exports
	return exports
}

// Re-export module-discovery helpers used by index.ts.
export {
	AVATAR_PATH,
	hasCachedAvatar,
	hasUncachedIconForPath,
	ICON_PATHS,
} from './icons'

export const BAR_HEIGHT = 56

type FluxStore = {
	addChangeListener?: (listener: () => void) => void
	removeChangeListener?: (listener: () => void) => void
}

// Subscribe to a Flux store by name, handling both already-initialized stores
// and stores that finish initializing after the bar first renders on cold start.
export function useFluxStoreValue<TStore extends FluxStore, TValue>(
	name: string,
	read: (store: TStore) => TValue,
	fallback: TValue,
): TValue {
	const [value, setValue] = useState<TValue>(() => {
		const store = (Stores as unknown as Record<string, TStore | undefined>)[
			name
		]
		return store ? read(store) : fallback
	})
	useEffect(() => {
		let attached: TStore | undefined
		let listener: (() => void) | undefined
		let disposed = false
		let hasLast = false
		let lastValue: TValue | undefined

		const cancel = getStore<TStore>(name, raw => {
			if (disposed) return
			const store = raw as unknown as TStore
			attached = store
			const update = () => {
				const next = read(store)
				if (hasLast && Object.is(lastValue, next)) return
				hasLast = true
				lastValue = next
				setValue(prev => (Object.is(prev, next) ? prev : next))
			}
			listener = update
			update()
			store.addChangeListener?.(update)
		})

		return () => {
			disposed = true
			cancel?.()
			if (attached && listener) attached.removeChangeListener?.(listener)
		}
	}, [name, read])
	return value
}

type UserStore = FluxStore & {
	getCurrentUser?: () => Record<string, unknown> | undefined
}

function readCurrentUser(store: UserStore) {
	return store.getCurrentUser?.()
}

type SelfPresenceStore = FluxStore & {
	getStatus?: () => string | undefined
}

function readSelfStatus(store: SelfPresenceStore) {
	return store.getStatus?.()
}

type AccessibilityStore = FluxStore & {
	useReducedMotion?: boolean
}

function readReducedMotion(store: AccessibilityStore) {
	return Boolean(store.useReducedMotion)
}

function useCurrentUser() {
	return useFluxStoreValue('UserStore', readCurrentUser, undefined)
}

function useSelfStatus() {
	return useFluxStoreValue('SelfPresenceStore', readSelfStatus, undefined)
}

function useReducedMotion() {
	return useFluxStoreValue('AccessibilityStore', readReducedMotion, false)
}

// Long press on You: the account sheet (online status, switch accounts,
// theme), the same sheet Discord's You bar opens from its avatar, with the
// same soft haptic.
const ACCOUNT_SHEET =
	'modules/main_tabs_v2/native/tabs/you/utils/showYouAccountActionSheet.tsx'
const HAPTIC_MODULES = [
	'modules/haptics/HapticUtils.native.tsx',
	'modules/haptics/HapticFeedbackTypes.tsx',
]

function softHaptic() {
	let trigger: ((type: unknown) => void) | undefined
	let soft: unknown
	for (const path of HAPTIC_MODULES) {
		const [exports] = lookupModuleWithImportedPath(path) as {
			triggerHapticFeedback?: (type: unknown) => void
			HapticFeedbackTypes?: { SOFT?: unknown }
		}[]
		trigger ??= exports?.triggerHapticFeedback
		soft ??= exports?.HapticFeedbackTypes?.SOFT
	}
	if (trigger && soft !== undefined) trigger(soft)
}

type SheetModule = { showYouAccountActionSheet?: () => void }

const SHEET_IMPORTERS = [
	'modules/main_tabs_v2/native/you_bar/YouBar.tsx',
	'modules/main_tabs_v2/native/you_bar/YouBarUser.tsx',
	'modules/main_tabs_v2/native/you_bar/YouBarAvatar.tsx',
	'modules/main_tabs_v2/native/you_bar/YouBarAvatarDefault.tsx',
	'modules/main_tabs_v2/native/you_bar/YouBarNameplate.tsx',
]

function sheetModule(): SheetModule | undefined {
	const [exports] = lookupModuleWithImportedPath(ACCOUNT_SHEET) as SheetModule[]
	if (exports) return exports
	let budget = 12
	for (const path of SHEET_IMPORTERS) {
		const importer = lookupModuleWithImportedPath(path) as
			| [unknown, number]
			| []
		if (importer[1] === undefined) continue
		for (const dep of getModuleDependencies(importer[1]) ?? []) {
			if (isModuleInitialized(dep)) continue
			if (budget-- <= 0) return
			try {
				__r(dep)
			} catch {
				// Lazy chunk that failed to load; keep looking.
			}
			const [resolved] = lookupModuleWithImportedPath(
				ACCOUNT_SHEET,
			) as SheetModule[]
			if (resolved) return resolved
		}
	}
}

function openAccountSheet() {
	const show = sheetModule()?.showYouAccountActionSheet
	if (typeof show !== 'function') return
	softHaptic()
	show()
}

// The tokens module is an ES module; the token tables are on `default`.
export function tokenColors(): Record<string, unknown> {
	return (
		(Tokens as { default?: { colors?: Record<string, unknown> } }).default
			?.colors ?? {}
	)
}

// Render-time alpha stripping for custom / wallpaper themes.
export function opaque(color: unknown): string | undefined {
	if (typeof color !== 'string') return undefined
	const trimmed = color.trim()
	if (!trimmed || trimmed.toLowerCase() === 'transparent') return undefined
	const hex8 = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(trimmed)
	if (hex8) {
		if (Number.parseInt(hex8[2], 16) === 0) return undefined
		return `#${hex8[1]}`
	}
	const hex4 = /^#([0-9a-f]{3})([0-9a-f])$/i.exec(trimmed)
	if (hex4) {
		if (Number.parseInt(hex4[2], 16) === 0) return undefined
		return `#${hex4[1]}`
	}
	const fnComma = /^(rgb|hsl)a\(\s*(.+?)\s*,\s*([^,)]+)\s*\)$/i.exec(trimmed)
	if (fnComma) {
		const alpha = Number.parseFloat(fnComma[3])
		if (Number.isFinite(alpha) && alpha <= 0) return undefined
		return `${fnComma[1]}(${fnComma[2]})`
	}
	const fnSlash = /^(rgb|hsl)a?\(\s*(.+?)\s*\/\s*([^/)]+)\s*\)$/i.exec(trimmed)
	if (fnSlash) {
		const alpha = Number.parseFloat(fnSlash[3])
		if (Number.isFinite(alpha) && alpha <= 0) return undefined
		return `${fnSlash[1]}(${fnSlash[2]})`
	}
	return trimmed
}

function resolvedBackground(style: unknown): unknown {
	return (
		StyleSheet.flatten(style as never) as
			| { backgroundColor?: unknown }
			| undefined
	)?.backgroundColor
}

const sheet = (colors = tokenColors()) => ({
	bar: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		flexDirection: 'row',
		backgroundColor: colors.BACKGROUND_BASE_LOWER,
		borderTopWidth: 1,
		borderTopColor: colors.BORDER_SUBTLE,
	},
	barFallbackFloating: {
		backgroundColor:
			colors.MOBILE_FLOATINGBAR_BACKGROUND ?? colors.BACKGROUND_BASE_LOW,
	},
	barFallbackLow: {
		backgroundColor: colors.BACKGROUND_BASE_LOW,
	},
	barFallbackLowest: {
		backgroundColor: colors.BACKGROUND_BASE_LOWEST,
	},
	tab: {
		flex: 1,
		height: BAR_HEIGHT,
		alignItems: 'center',
		justifyContent: 'center',
		gap: 3,
	},
	iconBox: {
		width: 24,
		height: 24,
		alignItems: 'center',
		justifyContent: 'center',
	},
	// 329.13 Notifications red count badge: bottom-right of the 24dp bell icon
	// (top: 9, left: 15), paired with a ClipView circular cutout.
	badge: {
		position: 'absolute',
		top: 9,
		left: 15,
		minWidth: 16,
		height: 16,
		paddingHorizontal: 4,
		borderRadius: 8,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor:
			colors.BACKGROUND_FEEDBACK_NOTIFICATION ?? colors.STATUS_DANGER,
	},
	dot: {
		position: 'absolute',
		top: 11,
		left: 17,
		width: 8,
		height: 8,
		borderRadius: 4,
		backgroundColor:
			colors.BACKGROUND_FEEDBACK_NOTIFICATION ?? colors.STATUS_DANGER,
	},
	// 329.13 Home unread purple dot: 12x12 brand-colored circle at bottom-right
	// of the 24dp icon (top: 11, left: 19), paired with a centered 18dp ClipView
	// cutout (x: 16, y: 8).
	homeUnreadDot: {
		position: 'absolute',
		top: 11,
		left: 19,
		width: 12,
		height: 12,
		borderRadius: 6,
		backgroundColor: colors.BACKGROUND_BRAND,
	},
})

type Styles = Record<keyof ReturnType<typeof sheet>, object>

let useStylesHook: (() => Styles) | undefined
function useStyles(): Styles {
	useStylesHook ??= Design.createStyles(sheet() as never) as () => Styles
	return useStylesHook()
}

type TabSpec = {
	tab: Tab
	label: string
	glyph: ReactNode
	badge?: 'home' | 'notifications'
}

// memo: the home bar is rendered from Discord's You bar, which re-renders
// on every presence, activity, and voice update. The bar's own hooks
// re-render it only when something it actually shows changes.
export const TabBar = memo(function TabBar({
	active,
	profileTheme,
}: {
	active: Tab
	profileTheme?: ProfileTheme
}) {
	useFoundModules()
	const clientThemes = lookupClientThemesUtils()
	const profileColorsMod =
		active === 'profile' ? lookupUserProfileColors() : undefined
	const hasGradient = typeof clientThemes?.useGradientValue === 'function'
	const hasProfileColors =
		typeof profileColorsMod?.useUserProfileColors === 'function'

	return (
		<TabBarInner
			key={`${hasGradient ? 1 : 0}${hasProfileColors ? 1 : 0}`}
			active={active}
			profileTheme={profileTheme}
			clientThemes={clientThemes}
			profileColorsMod={profileColorsMod}
		/>
	)
})

function TabBarInner({
	active,
	profileTheme,
	clientThemes,
	profileColorsMod,
}: {
	active: Tab
	profileTheme?: ProfileTheme
	clientThemes?: ClientThemesUtilsModule
	profileColorsMod?: UserProfileColorsModule
}) {
	// Freeze the Discord theme hooks per mounted instance so Rules of Hooks
	// remain invariant; TabBar's key flips if a lazy module initializes later.
	const [themesMod] = useState(() => clientThemes)
	const [profileMod] = useState(() => profileColorsMod)

	const styles = useStyles()
	const insets = ReactNativeSafeAreaContext?.useSafeAreaInsets?.()
	const settings = useSettings()
	const user = useCurrentUser()
	const status = useSelfStatus()
	const reduceMotion = useReducedMotion()

	const gradientEnd =
		typeof themesMod?.useGradientValue === 'function'
			? themesMod.useGradientValue(themesMod.GradientPercentage?.END)
			: undefined

	const profileColors =
		typeof profileMod?.useUserProfileColors === 'function'
			? profileMod.useUserProfileColors({
					theme: profileTheme?.theme,
					primaryColor: profileTheme?.primaryColor,
					secondaryColor: profileTheme?.secondaryColor,
				})
			: undefined

	const colors = tokenColors()
	const tint = (tab: Tab) =>
		active === tab
			? (colors.ICON_STRONG ?? colors.INTERACTIVE_ICON_ACTIVE)
			: (colors.ICON_MUTED ?? colors.INTERACTIVE_ICON_DEFAULT)

	const tabs: TabSpec[] = [
		{
			tab: 'home',
			label: 'Home',
			glyph: <HomeTabIcon color={tint('home')} selected={active === 'home'} />,
			badge: 'home',
		},
		{
			tab: 'notifications',
			label: 'Notifications',
			glyph: (
				<NotificationsTabIcon
					color={tint('notifications')}
					selected={active === 'notifications'}
				/>
			),
			badge: 'notifications',
		},
		{
			tab: 'profile',
			label: 'You',
			glyph: (
				<YouTabIcon
					user={user}
					status={status}
					color={tint('profile')}
					selected={active === 'profile'}
					reduceMotion={reduceMotion}
				/>
			),
		},
		{
			tab: 'settings',
			label: 'Settings',
			glyph: (
				<SettingsTabIcon
					color={tint('settings')}
					selected={active === 'settings'}
					reduceMotion={reduceMotion}
				/>
			),
		},
	]

	const hasCustomProfileColors =
		active === 'profile' &&
		profileTheme?.primaryColor != null &&
		profileTheme?.secondaryColor != null

	const profileBg = hasCustomProfileColors
		? (opaque(profileColors?.gradientSecondaryBackground) ??
			opaque(profileColors?.containerBackground))
		: undefined
	const profileBorder = hasCustomProfileColors
		? profileColors?.containerBorderColor
		: undefined

	const barBackground =
		profileBg ??
		opaque(gradientEnd) ??
		opaque(resolvedBackground(styles.bar)) ??
		opaque(resolvedBackground(styles.barFallbackFloating)) ??
		opaque(resolvedBackground(styles.barFallbackLow)) ??
		opaque(resolvedBackground(styles.barFallbackLowest))

	return (
		<View
			style={[
				styles.bar,
				barBackground ? { backgroundColor: barBackground } : null,
				typeof profileBorder === 'string' && profileBorder.length > 0
					? { borderTopColor: profileBorder }
					: null,
				{ paddingBottom: insets?.bottom ?? 0 },
			]}
		>
			{tabs
				.filter(spec => spec.tab === 'home' || settings.tabs[spec.tab])
				.map(spec => (
					<TabButton
						key={spec.tab}
						styles={styles}
						spec={spec}
						selected={active === spec.tab}
						showLabel={settings.showLabels}
						barBackground={barBackground}
					/>
				))}
		</View>
	)
}

const TAB_PRESS: Record<Tab, () => void> = {
	home: () => switchTab('home'),
	notifications: () => switchTab('notifications'),
	profile: () => switchTab('profile'),
	settings: () => switchTab('settings'),
}

function TabButton({
	styles,
	spec,
	selected,
	showLabel,
	barBackground,
}: {
	styles: Styles
	spec: TabSpec
	selected: boolean
	showLabel: boolean
	barBackground: string | undefined
}) {
	return (
		<Pressable
			style={styles.tab}
			onPress={TAB_PRESS[spec.tab]}
			onLongPress={spec.tab === 'profile' ? openAccountSheet : undefined}
			accessibilityRole="tab"
			accessibilityLabel={spec.label}
			accessibilityState={{ selected }}
		>
			{spec.badge === 'home' ? (
				<HomeIconWithUnread
					styles={styles}
					glyph={spec.glyph}
					barBackground={barBackground}
				/>
			) : spec.badge === 'notifications' ? (
				found.badge ? (
					<NotificationsIconLive
						styles={styles}
						glyph={spec.glyph}
						barBackground={barBackground}
					/>
				) : (
					<NotificationsIconStore
						styles={styles}
						glyph={spec.glyph}
						barBackground={barBackground}
					/>
				)
			) : (
				<View style={styles.iconBox}>{spec.glyph}</View>
			)}
			{showLabel ? (
				// 358.15 uses Mana typography (`footnote/medium`, 10dp); @valenced/types
				// still lists pre-Mana `text-*` names.
				<Design.Text
					variant={'footnote/medium' as never}
					lineClamp={1}
					maxFontSizeMultiplier={2}
					color={
						selected ? 'interactive-text-active' : 'interactive-text-default'
					}
				>
					{spec.label}
				</Design.Text>
			) : null}
		</Pressable>
	)
}

// ---------------------------------------------------------------------------
// Home tab badge (matching 329.13):
// - Server mentions (`getTotalMentionCount(true)`, excluding DMs) -> red count
// - Unread non-mention server channels (`hasAnyUnread()`) -> purple dot
// - DMs only (no server mentions or unread server channels) -> no badge
// ---------------------------------------------------------------------------

type GuildReadStateStore = FluxStore & {
	hasAnyUnread?: () => boolean
	getTotalMentionCount?: (excludePrivate?: boolean) => number
}

function readHasAnyUnread(store: GuildReadStateStore): boolean {
	return Boolean(store.hasAnyUnread?.())
}

function readServerMentions(store: GuildReadStateStore): number {
	return store.getTotalMentionCount?.(true) ?? 0
}

function HomeIconWithUnread({
	styles,
	glyph,
	barBackground,
}: {
	styles: Styles
	glyph: ReactNode
	barBackground: string | undefined
}) {
	const serverMentions = useFluxStoreValue(
		'GuildReadStateStore',
		readServerMentions,
		0,
	)
	const hasUnread = useFluxStoreValue(
		'GuildReadStateStore',
		readHasAnyUnread,
		false,
	)

	if (serverMentions > 0) {
		return renderBadgedIcon(styles, glyph, barBackground, serverMentions, false)
	}

	if (!hasUnread) {
		return <View style={styles.iconBox}>{glyph}</View>
	}

	const clipMod = clipViewModule()
	const ClipView = clipMod?.default
	const circleShape = clipMod?.CutoutShape?.Circle ?? 'circle'

	// Prefer native ClipView transparent cutout (exact 329.13 geometry: 18dp
	// cutout circle centered at (25, 17) on the 12dp dot at left: 19, top: 11)
	// so the cutout works cleanly even on custom wallpaper themes.
	if (ClipView) {
		return (
			<View style={styles.iconBox}>
				<ClipView cutouts={[{ shape: circleShape, x: 16, y: 8, size: 18 }]}>
					{glyph}
				</ClipView>
				<View style={styles.homeUnreadDot} />
			</View>
		)
	}

	return (
		<View style={styles.iconBox}>
			{glyph}
			<View
				style={[
					styles.homeUnreadDot,
					barBackground ? { borderWidth: 2, borderColor: barBackground } : null,
				]}
			/>
		</View>
	)
}

// ---------------------------------------------------------------------------
// Notifications tab red badge (matching 329.13): shows ONLY notification
// center items (friend requests, game friend requests, app updates) via
// useNotificationsTabBadge() / NotificationCenterItemsStore.localItems plus
// pending DM/message requests (`MessageRequestStore.getMessageRequestsCount`),
// with a red dot for overdue saved-message reminders when the count is 0.
// Does NOT count regular DMs or server mentions.
// ---------------------------------------------------------------------------

const BADGED_LOCAL_NOTIFICATION_TYPES = new Set([
	'INCOMING_FRIEND_REQUESTS',
	'INCOMING_GAME_FRIEND_REQUESTS',
	'MOBILE_NATIVE_UPDATE_AVAILABLE',
])

type NotificationCenterItemsStore = FluxStore & {
	localItems?: readonly { type?: string }[]
}

function readLocalNotificationsCount(
	store: NotificationCenterItemsStore,
): number {
	const items = store.localItems
	if (!Array.isArray(items)) return 0
	let count = 0
	for (const item of items) {
		if (item?.type && BADGED_LOCAL_NOTIFICATION_TYPES.has(item.type)) count++
	}
	return count
}

type MessageRequestStore = FluxStore & {
	getMessageRequestsCount?: () => number
}

function readMessageRequestsCount(store: MessageRequestStore): number {
	return store.getMessageRequestsCount?.() ?? 0
}

type SavedMessagesStore = FluxStore & {
	getOverdueMessageReminderCount?: () => number
}

function readOverdueReminderCount(store: SavedMessagesStore): number {
	return store.getOverdueMessageReminderCount?.() ?? 0
}

function useOverdueReminderCount(): number {
	return useFluxStoreValue('SavedMessagesStore', readOverdueReminderCount, 0)
}

function useMessageRequestsCount(): number {
	return useFluxStoreValue('MessageRequestStore', readMessageRequestsCount, 0)
}

const NO_BADGE = (): Badge => ({})

function NotificationsIconLive({
	styles,
	glyph,
	barBackground,
}: {
	styles: Styles
	glyph: ReactNode
	barBackground: string | undefined
}) {
	const [useBadge] = useState(() => found.badge ?? NO_BADGE)
	const badge: Badge = useBadge()
	const messageRequests = useMessageRequestsCount()
	const overdueCount = useOverdueReminderCount()
	const total = (badge?.value ?? 0) + messageRequests
	return renderBadgedIcon(
		styles,
		glyph,
		barBackground,
		total,
		Boolean(badge?.showDot) || overdueCount > 0,
	)
}

// Cold-start path before useNotificationsTabBadge.tsx initializes.
function NotificationsIconStore({
	styles,
	glyph,
	barBackground,
}: {
	styles: Styles
	glyph: ReactNode
	barBackground: string | undefined
}) {
	const localCount = useFluxStoreValue(
		'NotificationCenterItemsStore',
		readLocalNotificationsCount,
		0,
	)
	const messageRequests = useMessageRequestsCount()
	const overdueCount = useOverdueReminderCount()
	return renderBadgedIcon(
		styles,
		glyph,
		barBackground,
		localCount + messageRequests,
		overdueCount > 0,
	)
}

function renderBadgedIcon(
	styles: Styles,
	glyph: ReactNode,
	barBackground: string | undefined,
	count: number,
	showDot?: boolean,
) {
	if (count <= 0 && !showDot) {
		return <View style={styles.iconBox}>{glyph}</View>
	}

	const clipMod = clipViewModule()
	const ClipView = clipMod?.default
	const circleShape = clipMod?.CutoutShape?.Circle ?? 'circle'

	// Cutout centered on the bottom-right badge (16dp at left: 15, top: 9 ->
	// center 23, 17 -> 22dp circle at x: 12, y: 6) or dot (8dp at left: 17,
	// top: 11 -> center 21, 15 -> 14dp circle at x: 14, y: 8).
	const cutout =
		count > 0
			? { shape: circleShape, x: 12, y: 6, size: 22 }
			: { shape: circleShape, x: 14, y: 8, size: 14 }

	const iconNode = ClipView ? (
		<ClipView cutouts={[cutout]}>{glyph}</ClipView>
	) : (
		glyph
	)
	const fallbackBorder =
		!ClipView && barBackground
			? { borderWidth: 2, borderColor: barBackground }
			: null

	return (
		<View style={styles.iconBox}>
			{iconNode}
			{count > 0 ? (
				<View style={[styles.badge, fallbackBorder]}>
					<Design.Text variant={'footnote/semibold' as never} color="white">
						{count > 99 ? '99+' : String(count)}
					</Design.Text>
				</View>
			) : (
				<View style={[styles.dot, fallbackBorder]} />
			)}
		</View>
	)
}
