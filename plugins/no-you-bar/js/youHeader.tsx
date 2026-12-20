import { Design } from '@valenced/discord/design'
import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import {
	getModuleDependencies,
	isModuleInitialized,
} from '@valenced/modules/metro'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { tokenColors, useFluxStoreValue } from './bar'
import { clipViewModule } from './icons'
import { useFoundModules, useSettings } from './state'
import type { ComponentType, ReactNode } from 'react'
import type { Props } from './state'

// Classic 329.13 top-right header buttons on the You tab:
//   [ (Quests)  (Shop)  (Nitro icon + "Nitro")  (Settings if Settings tab is off) ]
//
// Replaces Discord 358.15's bottom floating pill (`YouBannerDecorations`).
// Because `YouBannerDecorations` is rendered inside `UserProfileFixedBackground`
// (which already applies `marginTop: overflowTop` when a profile frame is
// equipped) and after `ProfileFrameLayer (FRONT)`, placing the row at
// `top: topPadding + 4, right: 12` sits right below the status bar when no
// frame is equipped and right below the frame in the open banner strip when a
// profile frame is equipped, never blocked by the frame layer.

const ICON_BASE = 'design/components/Icon/native/redesign/generated/'
export const YOU_HEADER_ICON_PATHS = [
	`${ICON_BASE}QuestsIcon.tsx`,
	`${ICON_BASE}ShopIcon.tsx`,
	`${ICON_BASE}NitroWheelIcon.tsx`,
]
const QUESTS_ELIGIBILITY_PATH = 'modules/quests/lib/QuestsEligibility.tsx'
const QUESTS_BADGE_PATH = 'modules/quests/hooks/useHasNewAdContent.tsx'
const QUEST_UTILS_PATH = 'modules/quests/native/QuestUtils.native.tsx'
const DISMISS_TYPES_PATH =
	'modules/dismissible_content/DismissibleContentTypes.tsx'
const YOU_DECORATIONS_PATH =
	'modules/main_tabs_v2/native/tabs/you/YouBannerDecorations.tsx'
const SHOP_ENTRY_PATH =
	'modules/collectibles/native/CollectiblesShopEntryButton.tsx'
const YOU_TRACKING_PATH =
	'modules/main_tabs_v2/native/tabs/you/tracking/Tracking.tsx'
const PREMIUM_UTILS_PATH = 'utils/PremiumUtils.tsx'

type HeaderIcon = ComponentType<{ size?: string; color?: unknown }>

// Because NoYouBar replaces YouBannerDecorations before its body runs, Metro
// never executes the inline lazy requires inside YouBannerDecorations or
// CollectiblesShopEntryButton (QuestsIcon, ShopIcon, NitroWheelIcon,
// useHasNewAdContent, QuestUtils.native, etc.). Warm their direct uninitialized
// dependencies once before the first You header render so every button, badge,
// and press handler works immediately after a cold start.
let warmed = false

function warmImporterDeps(path: string, budget: number) {
	const foundMod = lookupModuleWithImportedPath(path) as
		| [unknown, number]
		| readonly []
	const id = foundMod[1]
	if (id === undefined) return
	let remaining = budget
	for (const dep of getModuleDependencies(id) ?? []) {
		if (isModuleInitialized(dep)) continue
		if (remaining-- <= 0) return
		try {
			__r(dep)
		} catch {
			// Skip any optional lazy chunk that throws on eager init.
		}
	}
}

function ensureYouHeaderModulesLoaded() {
	if (warmed) return
	warmed = true
	warmImporterDeps(YOU_DECORATIONS_PATH, 45)
	warmImporterDeps(SHOP_ENTRY_PATH, 30)
}

function headerIcon(name: string): HeaderIcon | undefined {
	const onDesign = (Design as unknown as Record<string, unknown>)[name]
	if (typeof onDesign === 'function') return onDesign as HeaderIcon
	const [exports] = lookupModuleWithImportedPath(
		`${ICON_BASE}${name}.tsx`,
	) as unknown[]
	const fn = (exports as Record<string, unknown> | undefined)?.[name]
	return typeof fn === 'function' ? (fn as HeaderIcon) : undefined
}

type QuestsEligibilityMod = { getIsEligibleForQuests?: () => boolean }
type QuestsBadgeHook = () => {
	showBadge?: boolean
	dismissBadge?: (action?: unknown) => void
}
type QuestUtilsMod = {
	openQuestHome?: (opts?: Record<string, unknown>) => void
}
type DismissTypesMod = {
	ContentDismissActionType?: { TAKE_ACTION?: unknown }
}
type YouDecorationsMod = { useHasSettingsBadge?: () => boolean }
type YouTrackingMod = {
	trackYouTabNitroIconPress?: () => void
	trackYouTabSettingsIconPress?: (opts: { isBadged: boolean }) => void
}

function isEligibleForQuests(): boolean {
	const [mod] = lookupModuleWithImportedPath(
		QUESTS_ELIGIBILITY_PATH,
	) as QuestsEligibilityMod[]
	if (typeof mod?.getIsEligibleForQuests === 'function') {
		try {
			return Boolean(mod.getIsEligibleForQuests())
		} catch {
			return true
		}
	}
	return true
}

function lookupQuestsBadgeHook(): QuestsBadgeHook {
	const [exports] = lookupModuleWithImportedPath(QUESTS_BADGE_PATH) as unknown[]
	const mod = exports as { useHasNewAdContent?: QuestsBadgeHook } | undefined
	return typeof mod?.useHasNewAdContent === 'function'
		? mod.useHasNewAdContent
		: NO_QUESTS_BADGE
}

const NO_QUESTS_BADGE: QuestsBadgeHook = () => ({})

function lookupSettingsBadgeHook(): () => boolean {
	const [exports] = lookupModuleWithImportedPath(
		YOU_DECORATIONS_PATH,
	) as unknown[]
	const mod = exports as YouDecorationsMod | undefined
	return typeof mod?.useHasSettingsBadge === 'function'
		? mod.useHasSettingsBadge
		: NO_SETTINGS_BADGE
}

const NO_SETTINGS_BADGE = () => false

type PremiumUtilsMod = {
	useHasPremiumSubscriptionToDisplay?: () => boolean
}

function lookupHasPremiumHook(): (() => boolean) | undefined {
	const [exports] = lookupModuleWithImportedPath(
		PREMIUM_UTILS_PATH,
	) as unknown[]
	const mod = exports as PremiumUtilsMod | undefined
	return typeof mod?.useHasPremiumSubscriptionToDisplay === 'function'
		? mod.useHasPremiumSubscriptionToDisplay
		: undefined
}

type PremiumUserStore = {
	addChangeListener?: (listener: () => void) => void
	removeChangeListener?: (listener: () => void) => void
	getCurrentUser?: () => { premiumType?: number | null } | undefined
}

function readUserHasPremium(store: PremiumUserStore): boolean {
	const t = store.getCurrentUser?.()?.premiumType
	return typeof t === 'number' && t > 0
}

function useHasNitro(): boolean {
	// Capture Discord's hook once per mount when PremiumUtils is initialized,
	// and also read UserStore.premiumType as an always-available fallback.
	const [usePremiumDisplay] = useState(() => lookupHasPremiumHook())
	const fromUser = useFluxStoreValue('UserStore', readUserHasPremium, false)
	const fromDisplay = usePremiumDisplay ? Boolean(usePremiumDisplay()) : false
	return fromDisplay || fromUser
}

function openQuests(
	showBadge: boolean | undefined,
	dismissBadge: ((action?: unknown) => void) | undefined,
) {
	if (showBadge && typeof dismissBadge === 'function') {
		const [dismissMod] = lookupModuleWithImportedPath(
			DISMISS_TYPES_PATH,
		) as DismissTypesMod[]
		try {
			dismissBadge(dismissMod?.ContentDismissActionType?.TAKE_ACTION)
		} catch {
			// Non-critical analytics/dismiss failure; still open Quests.
		}
	}
	const [questMod] = lookupModuleWithImportedPath(
		QUEST_UTILS_PATH,
	) as QuestUtilsMod[]
	questMod?.openQuestHome?.({})
}

const sheet = (colors = tokenColors()) => ({
	row: {
		position: 'absolute',
		right: 12,
		zIndex: 100,
		flexDirection: 'row',
		alignItems: 'center',
	},
	button: {
		backgroundColor:
			colors.CONTROL_OVERLAY_SECONDARY_BACKGROUND_DEFAULT ??
			'rgba(0, 0, 0, 0.45)',
		borderRadius: 999,
		marginHorizontal: 4,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		// (32dp - 18dp sm icon) / 2 = 7dp -> 32x32 circles, 32dp tall Nitro pill.
		padding: 7,
		overflow: 'hidden',
	},
	pillButton: {
		paddingHorizontal: 10,
	},
	iconWrap: {
		width: 18,
		height: 18,
		alignItems: 'center',
		justifyContent: 'center',
	},
	redDot: {
		position: 'absolute',
		top: 0,
		right: 0,
		width: 6,
		height: 6,
		borderRadius: 3,
		backgroundColor:
			colors.BACKGROUND_FEEDBACK_NOTIFICATION ?? colors.STATUS_DANGER,
	},
	nitroLabel: {
		marginLeft: 4,
	},
	// 329.13 Nitro pill diagonal shine stripes clipped by overflow: 'hidden'.
	nitroSlant: {
		position: 'absolute',
		height: '200%',
		backgroundColor: colors.WHITE ?? '#ffffff',
		opacity: 0.15,
		transform: [{ rotate: '30deg' }],
	},
	nitroSlantSmall: {
		width: 8,
		left: '45%',
	},
	nitroSlantLarge: {
		width: 12,
		left: '75%',
	},
})

type Styles = Record<keyof ReturnType<typeof sheet>, object>

let useStylesHook: (() => Styles) | undefined
function useStyles(): Styles {
	useStylesHook ??= Design.createStyles(sheet() as never) as () => Styles
	return useStylesHook()
}

function HeaderButton({
	styles,
	icon,
	label,
	showRedDot,
	showNitroSlant,
	accessibilityLabel,
	testID,
	onPress,
}: {
	styles: Styles
	icon: ReactNode
	label?: string
	showRedDot?: boolean
	showNitroSlant?: boolean
	accessibilityLabel: string
	testID?: string
	onPress?: () => void
}) {
	const clipMod = showRedDot ? clipViewModule() : undefined
	const ClipView = clipMod?.default
	const circleShape = clipMod?.CutoutShape?.Circle ?? 'circle'

	const iconContent = showRedDot ? (
		<View style={styles.iconWrap}>
			{ClipView ? (
				<ClipView cutouts={[{ shape: circleShape, x: 10, y: -2, size: 10 }]}>
					{icon}
				</ClipView>
			) : (
				icon
			)}
			<View style={styles.redDot} />
		</View>
	) : (
		<View style={styles.iconWrap}>{icon}</View>
	)

	return (
		<Pressable
			testID={testID}
			hitSlop={8}
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel}
			onPress={onPress}
			style={({ pressed }) => [
				styles.button,
				label ? styles.pillButton : null,
				pressed ? { transform: [{ scale: 0.94 }], opacity: 0.85 } : null,
			]}
		>
			{showNitroSlant ? (
				<>
					<View
						pointerEvents="none"
						style={[styles.nitroSlant, styles.nitroSlantSmall]}
					/>
					<View
						pointerEvents="none"
						style={[styles.nitroSlant, styles.nitroSlantLarge]}
					/>
				</>
			) : null}
			{iconContent}
			{label ? (
				<Design.Text
					variant={'body-sm/semibold' as never}
					color="white"
					maxFontSizeMultiplier={2}
					style={styles.nitroLabel}
				>
					{label}
				</Design.Text>
			) : null}
		</Pressable>
	)
}

function QuestsHeaderButton({
	styles,
	white,
}: {
	styles: Styles
	white: unknown
}) {
	// Capture hook once per mount to preserve React hook ordering.
	const [useQuestsBadge] = useState(lookupQuestsBadgeHook)
	const { showBadge, dismissBadge } = useQuestsBadge()
	const QuestsIcon = headerIcon('QuestsIcon')
	if (!QuestsIcon) return null

	return (
		<HeaderButton
			styles={styles}
			icon={<QuestsIcon size="sm" color={white} />}
			showRedDot={Boolean(showBadge)}
			accessibilityLabel="Quests"
			onPress={() => openQuests(showBadge, dismissBadge)}
		/>
	)
}

function SettingsHeaderButton({
	styles,
	white,
	navigateToSettings,
}: {
	styles: Styles
	white: unknown
	navigateToSettings?: () => void
}) {
	const [useSettingsBadge] = useState(lookupSettingsBadgeHook)
	const hasBadge = Boolean(useSettingsBadge())
	const SettingsIcon = headerIcon('SettingsIcon')
	if (!SettingsIcon) return null

	return (
		<HeaderButton
			styles={styles}
			icon={<SettingsIcon size="sm" color={white} />}
			showRedDot={hasBadge}
			accessibilityLabel="Settings"
			testID="you_tab_settings_button"
			onPress={() => {
				const [tracking] = lookupModuleWithImportedPath(
					YOU_TRACKING_PATH,
				) as YouTrackingMod[]
				tracking?.trackYouTabSettingsIconPress?.({ isBadged: hasBadge })
				navigateToSettings?.()
			}}
		/>
	)
}

export type YouTopRightHeaderProps = Props & {
	topPadding: number
	navigateToSettings?: () => void
	navigateToPremium?: () => void
	navigateToShop?: () => void
}

export function YouTopRightHeader({
	topPadding,
	navigateToSettings,
	navigateToPremium,
	navigateToShop,
}: YouTopRightHeaderProps) {
	ensureYouHeaderModulesLoaded()
	const styles = useStyles()
	const settings = useSettings()
	useFoundModules()
	const colors = tokenColors()
	const white = colors.WHITE ?? '#ffffff'

	const ShopIcon = headerIcon('ShopIcon')
	const NitroWheelIcon = headerIcon('NitroWheelIcon')
	const hasNitro = useHasNitro()
	const showQuests = isEligibleForQuests()
	// Show Nitro upsell pill only for non-Nitro users (matching 329.13).
	const showNitro = !hasNitro && Boolean(NitroWheelIcon)
	// Show Settings in the top-right header only when the Settings bottom tab
	// is disabled; when the Settings tab is enabled, omit it here.
	const showSettings = !settings.tabs.settings

	return (
		<View
			pointerEvents="box-none"
			style={[styles.row, { top: topPadding + 4 }]}
		>
			{showQuests ? <QuestsHeaderButton styles={styles} white={white} /> : null}
			{ShopIcon ? (
				<HeaderButton
					styles={styles}
					icon={<ShopIcon size="sm" color={white} />}
					accessibilityLabel="Shop"
					onPress={navigateToShop}
				/>
			) : null}
			{showNitro && NitroWheelIcon ? (
				<HeaderButton
					styles={styles}
					icon={<NitroWheelIcon size="sm" color={white} />}
					label="Nitro"
					showNitroSlant={true}
					accessibilityLabel="Nitro"
					onPress={() => {
						const [tracking] = lookupModuleWithImportedPath(
							YOU_TRACKING_PATH,
						) as YouTrackingMod[]
						tracking?.trackYouTabNitroIconPress?.()
						navigateToPremium?.()
					}}
				/>
			) : null}
			{showSettings ? (
				<SettingsHeaderButton
					styles={styles}
					white={white}
					navigateToSettings={navigateToSettings}
				/>
			) : null}
		</View>
	)
}
