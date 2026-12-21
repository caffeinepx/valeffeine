import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

// Plugin-wide state: settings shape, resolved component references,
// module-arrival notifications, and settings subscription hooks.

export type Logger = { log: (...args: unknown[]) => void }
export type Props = Record<string, unknown> & {
	children?: ReactNode
	style?: unknown
}

export type Settings = {
	// Strip alpha from the docked bar background on custom / wallpaper themes.
	opaqueBackground: boolean
}

export const DEFAULT_SETTINGS: Settings = {
	opaqueBackground: true,
}

export type Storage = {
	cache?: unknown
	subscribe: (callback: () => void) => () => void
	set: (value: Partial<Settings>) => unknown
}

export type ClientThemesUtilsModule = {
	GradientPercentage?: { START?: unknown; MID?: unknown; END?: unknown }
	useGradientValue?: (
		percentage: unknown,
		opacityConfig?: unknown,
	) => string | null | undefined
}

export const found: {
	storage?: Storage
	chatInputActions?: unknown
	chatInputNative?: unknown
	chatInputRightActions?: unknown
	chatInputSendButton?: unknown
	chatInputCharCounter?: unknown
	clientThemesUtils?: ClientThemesUtilsModule
	sendButtonPatched?: boolean
} = {}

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

const storageListeners = new Set<() => void>()

export function setStorage(storage: Storage | undefined) {
	found.storage = storage
	for (const listener of storageListeners) listener()
}

export function readSettings(): Settings {
	const cache = (found.storage?.cache ?? {}) as Partial<Settings>
	return {
		opaqueBackground:
			cache.opaqueBackground ?? DEFAULT_SETTINGS.opaqueBackground,
	}
}

export function useSettings(): Settings {
	const [settings, setSettings] = useState(readSettings)
	useEffect(() => {
		let unsubStorage: (() => void) | undefined
		const update = () => {
			const next = readSettings()
			setSettings(prev =>
				prev.opaqueBackground === next.opaqueBackground ? prev : next,
			)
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
