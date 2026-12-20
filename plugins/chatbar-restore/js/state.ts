import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

// Plugin-wide state: settings shape, resolved component references
// (used only when classicButtons is enabled), and settings subscription hooks.

export type Logger = { log: (...args: unknown[]) => void }
export type Props = Record<string, unknown> & {
	children?: ReactNode
	style?: unknown
}

export type Settings = {
	// Default false (Option A): keep Discord's inner pill and buttons untouched
	// inside the docked full-width bar for maximum plugin compatibility.
	// When true (Option B): also split the left actions and send/mic button into
	// classic 329.13 round filled buttons around an inner input pill.
	classicButtons: boolean
	// Strip alpha from the docked bar background on custom / wallpaper themes.
	opaqueBackground: boolean
}

export const DEFAULT_SETTINGS: Settings = {
	classicButtons: false,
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
	chatInputSendButton?: unknown
	chatInputCharCounter?: unknown
} = {}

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
