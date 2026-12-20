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
	// Default true: restore the 329.13 layout with 40dp round (+) and send/mic
	// circles around a 40dp inner input pill. Turn off to keep Discord's inner
	// pill untouched inside the docked bar.
	classicButtons: boolean
	// Strip alpha from the docked bar background on custom / wallpaper themes.
	opaqueBackground: boolean
}

export const DEFAULT_SETTINGS: Settings = {
	classicButtons: true,
	opaqueBackground: true,
}

export type Storage = {
	cache?: unknown
	subscribe: (callback: () => void) => () => void
	set: (value: Partial<Settings>) => unknown
}

export const found: {
	storage?: Storage
	chatInputActions?: unknown
	chatInputNative?: unknown
	chatInputRightActions?: unknown
	chatInputSendButton?: unknown
	chatInputCharCounter?: unknown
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
		classicButtons: cache.classicButtons ?? DEFAULT_SETTINGS.classicButtons,
		opaqueBackground:
			cache.opaqueBackground ?? DEFAULT_SETTINGS.opaqueBackground,
	}
}

function sameSettings(a: Settings, b: Settings) {
	return (
		a.classicButtons === b.classicButtons &&
		a.opaqueBackground === b.opaqueBackground
	)
}

export function useSettings(): Settings {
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
