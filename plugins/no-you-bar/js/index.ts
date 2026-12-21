import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { createElement } from 'react'
import {
	AVATAR_PATH,
	CLIENT_THEMES_UTILS_PATH,
	hasCachedAvatar,
	hasUncachedIconForPath,
	ICON_PATHS,
	TabBar,
	USER_PROFILE_COLORS_PATH,
} from './bar'
import { fadeTabScreens, swapRender, withTabBar } from './screens'
import SettingsComponent from './settings'
import {
	DEFAULT_SETTINGS,
	found,
	foundModulesChanged,
	setStorage,
} from './state'
import { YOU_HEADER_ICON_PATHS } from './youHeader'
import type {
	Badge,
	ClientThemesUtilsModule,
	RootRef,
	Storage,
	UserProfileColorsModule,
} from './state'

// Verified against the Hermes bundle of Discord 358.15 Stable (originally read
// from 352.6 Alpha). Notes are in docs/DEVELOPMENT.md, task 2.
//
// 352.6 has no tab navigator left. TabsNavigator.tsx (still in 329.13) is gone,
// and the Tabs V2 / You Tab experiments are not in the bundle. Navigation is:
//
//   root stack
//     main (MainNavigator)
//       tabs (MainTabs)
//         YouBarStackNavigator: guilds | icymi | notifications
//     you        <- RootNavigatorScreen.YOU (YouScreen)
//     settings   <- RootNavigatorScreen.SETTINGS (Settings > SettingsNavigator)
//
// The You bar (memo(YouBarThemed), you_bar/YouBar.tsx) floats over `guilds`.
// Its avatar opens `you`, its bell pushes `notifications`. Screens leave
// useYouBarTotalHeight() (56 + bottom inset) free at the bottom, so a docked
// bar of the same height fits without moving any list.
//
// The bar replaces the You bar on `guilds`, and is drawn under the
// Notifications, You, and Settings screens so it stays put on every tab.
//
// The code lives in:
//   state.ts       settings shape, found modules, settings hooks
//   bar.tsx        the docked bar, icons, styles, badges
//   screens.tsx    screen patches: render rewriting, bar docking, fades
//   navigation.ts  tab switching through the root navigation ref
//   settings.tsx   the plugin settings page

const BASE = 'modules/main_tabs_v2/'

export default plugin({
	jsonStorage: {
		load: true,
		default: DEFAULT_SETTINGS,
	},
	// Install module patches in init() (before AppRegistry.runApplication and
	// without waiting on async jsonStorage I/O) so YouBarThemed is patched
	// before its first render on cold start.
	init({ cleanup, logger }) {
		const undoScreens = fadeTabScreens(logger)
		cleanup(
			() => {
				found.root = undefined
				found.badge = undefined
				found.clientThemesUtils = undefined
				found.userProfileColors = undefined
			},
			...undoScreens,
			getModuleWithImportedPath(CLIENT_THEMES_UTILS_PATH, exports => {
				found.clientThemesUtils = exports as ClientThemesUtilsModule | undefined
				foundModulesChanged()
			}),
			getModuleWithImportedPath(USER_PROFILE_COLORS_PATH, exports => {
				found.userProfileColors = exports as UserProfileColorsModule | undefined
				foundModulesChanged()
			}),
			getModuleWithImportedPath(
				`${BASE}RootNavigationRef.native.tsx`,
				exports => {
					const mod = exports as { getRootNavigationRef?: () => RootRef }
					found.root = () => mod.getRootNavigationRef?.()
				},
			),
			getModuleWithImportedPath(
				`${BASE}native/tabs/notifications/useNotificationsTabBadge.tsx`,
				exports => {
					found.badge = (exports as { default?: () => Badge }).default
					// Swap from the direct store fallback to Discord's hook
					// once useNotificationsTabBadge.tsx initializes.
					foundModulesChanged()
				},
			),
			// Icons and avatar that Discord had not loaded yet on first render.
			...ICON_PATHS.map(path =>
				getModuleWithImportedPath(path, () => {
					if (hasUncachedIconForPath(path)) foundModulesChanged()
				}),
			),
			...YOU_HEADER_ICON_PATHS.map(path =>
				getModuleWithImportedPath(path, () => {
					foundModulesChanged()
				}),
			),
			getModuleWithImportedPath(AVATAR_PATH, () => {
				if (!hasCachedAvatar()) foundModulesChanged()
			}),
			getModuleWithImportedPath(`${BASE}native/you_bar/YouBar.tsx`, exports => {
				// Discord's render still runs (its hooks stay in order), but its
				// output is dropped for the bar, which memo keeps from
				// re-rendering along with it.
				const undo = swapRender(exports, 'YouBarThemed', logger, () =>
					createElement(TabBar, { active: 'home' }),
				)
				if (undo) cleanup(undo)
			}),
			getModuleWithImportedPath(
				`${BASE}native/tabs/notifications/Notifications.tsx`,
				exports => {
					const undo = withTabBar(exports, 'notifications', logger)
					if (undo) cleanup(undo)
				},
			),
			getModuleWithImportedPath(
				`${BASE}native/tabs/you/YouScreen.tsx`,
				exports => {
					const undo = withTabBar(exports, 'profile', logger)
					if (undo) cleanup(undo)
				},
			),
			getModuleWithImportedPath(
				`${BASE}native/tabs/settings/Settings.tsx`,
				exports => {
					const undo = withTabBar(exports, 'settings', logger)
					if (undo) cleanup(undo)
				},
			),
		)
	},
	start({ cleanup, logger, jsonStorage }) {
		logger.log('NoYouBar started')
		setStorage(jsonStorage as unknown as Storage)
		cleanup(() => {
			setStorage(undefined)
		})
	},
	stop({ logger }) {
		this.requireReload()
		logger.log('NoYouBar stopped')
	},
	SettingsComponent,
})
