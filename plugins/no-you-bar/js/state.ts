import { useEffect, useRef, useState } from 'react'

// Plugin-wide state: the settings shape, the modules found at init, tab-press
// animation pulses, and the hooks that read them.

export type Logger = { log: (...args: unknown[]) => void }
export type Props = Record<string, unknown>
export type Badge = { value?: number; showDot?: boolean }

export type Tab = 'home' | 'notifications' | 'profile' | 'settings'
// Home is always on: it is the only way back to DMs and servers.
export type Toggleable = Exclude<Tab, 'home'>

export type Settings = {
	showLabels: boolean
	fullScreenSettings: boolean
	tabs: Record<Toggleable, boolean>
}

export const DEFAULT_SETTINGS: Settings = {
	showLabels: true,
	// The Settings screen opens full screen, without the bar, and keeps
	// Discord's close button as the way back out.
	fullScreenSettings: true,
	tabs: { notifications: true, profile: true, settings: true },
}

export type Storage = {
	cache?: unknown
	subscribe: (callback: () => void) => () => void
	set: (value: Partial<Settings>) => unknown
}

export type NavRoute = {
	name: string
	key: string
	params?: unknown
	state?: NavState
}
export type NavState = { key: string; index: number; routes: NavRoute[] }
export type RootRef = {
	isReady?: () => boolean
	getRootState: () => NavState
	dispatch: (action: unknown) => void
	navigate: (name: string, params?: unknown) => void
}

export type ClientThemesUtilsModule = {
	GradientPercentage?: { START?: unknown; MID?: unknown; END?: unknown }
	useGradientValue?: (
		percentage: unknown,
		opacityConfig?: unknown,
	) => string | null | undefined
}

export type UserProfileColorsResult = {
	gradientPrimaryBackground?: unknown
	gradientSecondaryBackground?: unknown
	cardBackground?: unknown
	containerBorderColor?: unknown
	containerBackground?: unknown
}

export type UserProfileColorsModule = {
	useUserProfileColors?: (args: {
		theme?: unknown
		primaryColor?: unknown
		secondaryColor?: unknown
	}) => UserProfileColorsResult | undefined
}

export type ProfileTheme = {
	theme?: unknown
	primaryColor?: unknown
	secondaryColor?: unknown
}

// Filled in by init() / start(), emptied again on cleanup.
export const found: {
	root?: () => RootRef | undefined
	badge?: () => Badge
	storage?: Storage
	clientThemesUtils?: ClientThemesUtilsModule
	userProfileColors?: UserProfileColorsModule
} = {}

// Discord's modules can finish loading after the bar has already rendered.
// init() calls foundModulesChanged() when a needed module arrives; a bar that
// already rendered without it re-renders and picks it up.
const moduleListeners = new Set<() => void>()
let moduleVersion = 0

export function foundModulesChanged() {
	moduleVersion++
	for (const listener of moduleListeners) listener()
}

export function useFoundModules() {
	const [, setVersion] = useState(moduleVersion)
	useEffect(() => {
		const listener = () => setVersion(moduleVersion)
		moduleListeners.add(listener)
		setVersion(prev => (prev === moduleVersion ? prev : moduleVersion))
		return () => {
			moduleListeners.delete(listener)
		}
	}, [])
}

// Per-tab animation pulse counter so tapping a tab plays its Lottie / spring
// animation both on the current screen (re-tapping active tab) and on an
// incoming screen's newly mounted TabBar (switching tabs).
const TAB_PULSE_WINDOW_MS = 600
const tabPressSeq: Record<Tab, number> = {
	home: 0,
	notifications: 0,
	profile: 0,
	settings: 0,
}
const tabPressTime: Record<Tab, number> = {
	home: 0,
	notifications: 0,
	profile: 0,
	settings: 0,
}
const tabPressListeners = new Set<(tab: Tab, seq: number) => void>()

export function triggerTabAnimation(tab: Tab) {
	const next = ++tabPressSeq[tab]
	tabPressTime[tab] = Date.now()
	for (const listener of tabPressListeners) listener(tab, next)
}

// Check on initial mount of an active tab icon whether the user just tapped
// this tab to navigate here. Returns the sequence id to mark consumed (or 0).
export function readRecentTabPress(tab: Tab, selected: boolean): number {
	if (!selected) return 0
	const seq = tabPressSeq[tab]
	if (seq > 0 && Date.now() - tabPressTime[tab] <= TAB_PULSE_WINDOW_MS) {
		return seq
	}
	return 0
}

export function useTabPressEffect(
	tab: Tab,
	selected: boolean,
	play: () => void,
	initialConsumedSeq = 0,
) {
	const playRef = useRef(play)
	playRef.current = play
	const selectedRef = useRef(selected)
	selectedRef.current = selected
	const lastPlayedRef = useRef(initialConsumedSeq)

	useEffect(() => {
		// For non-Lottie icons (e.g. You avatar / Settings gear) that don't use
		// `autoPlay`, play immediately on mount if this tab was just pressed.
		if (initialConsumedSeq === 0 && selectedRef.current) {
			const seq = readRecentTabPress(tab, true)
			if (seq > lastPlayedRef.current) {
				lastPlayedRef.current = seq
				playRef.current()
			}
		}

		// Only fire live playback on the screen where this tab is the active tab;
		// firing on an outgoing screen's inactive icon causes Android LottieView
		// to pause mid-animation and resume later when switching back.
		const listener = (pressed: Tab, nextSeq: number) => {
			if (
				pressed !== tab ||
				!selectedRef.current ||
				nextSeq <= lastPlayedRef.current
			) {
				return
			}
			lastPlayedRef.current = nextSeq
			playRef.current()
		}
		tabPressListeners.add(listener)
		return () => {
			tabPressListeners.delete(listener)
		}
	}, [tab, initialConsumedSeq])
}

const storageListeners = new Set<() => void>()

export function setStorage(storage: Storage | undefined) {
	found.storage = storage
	for (const listener of storageListeners) listener()
}

function sameSettings(a: Settings, b: Settings) {
	return (
		a.showLabels === b.showLabels &&
		a.fullScreenSettings === b.fullScreenSettings &&
		a.tabs.notifications === b.tabs.notifications &&
		a.tabs.profile === b.tabs.profile &&
		a.tabs.settings === b.tabs.settings
	)
}

export function readSettings(): Settings {
	const cache = (found.storage?.cache ?? {}) as Partial<Settings>
	return {
		showLabels: cache.showLabels ?? DEFAULT_SETTINGS.showLabels,
		fullScreenSettings:
			cache.fullScreenSettings ?? DEFAULT_SETTINGS.fullScreenSettings,
		tabs: { ...DEFAULT_SETTINGS.tabs, ...cache.tabs },
	}
}

export function tabEnabled(tab: Toggleable) {
	return readSettings().tabs[tab]
}

export function fullScreenSettings() {
	return readSettings().fullScreenSettings
}

export function useSettings() {
	const [settings, setSettings] = useState(readSettings)
	useEffect(() => {
		let unsubStorage: (() => void) | undefined
		const update = () => {
			const next = readSettings()
			setSettings(prev => (sameSettings(prev, next) ? prev : next))
		}
		const attach = () => {
			unsubStorage?.()
			unsubStorage = undefined
			update()
			unsubStorage = found.storage?.subscribe(update)
		}
		storageListeners.add(attach)
		attach()
		return () => {
			storageListeners.delete(attach)
			unsubStorage?.()
		}
	}, [])
	return settings
}
