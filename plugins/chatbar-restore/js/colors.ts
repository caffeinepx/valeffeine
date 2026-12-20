import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { StyleSheet } from 'react-native'

// Render-time alpha stripping for docked bar surfaces on custom / wallpaper
// themes. Tokens.default.colors.* are semantic token objects until resolved
// by Design.createStyles, so alpha stripping always runs on flattened styles.

function tokenColors(): Record<string, unknown> {
	return (
		(Tokens as { default?: { colors?: Record<string, unknown> } }).default
			?.colors ?? {}
	)
}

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

export function flattenStyle(style: unknown): Record<string, unknown> | null {
	if (style == null || style === false) return null
	try {
		const flat = StyleSheet.flatten(style as never)
		return flat && typeof flat === 'object'
			? (flat as Record<string, unknown>)
			: null
	} catch {
		return null
	}
}

const fallbackSheet = (colors = tokenColors()) => ({
	lower: { backgroundColor: colors.BACKGROUND_BASE_LOWER },
	low: { backgroundColor: colors.BACKGROUND_BASE_LOW },
	floating: {
		backgroundColor:
			colors.MOBILE_FLOATINGBAR_BACKGROUND ?? colors.BACKGROUND_BASE_LOWER,
	},
	lowest: { backgroundColor: colors.BACKGROUND_BASE_LOWEST },
})

type FallbackStyles = Record<keyof ReturnType<typeof fallbackSheet>, object>

let useFallbackStylesHook: (() => FallbackStyles) | undefined

export function useFallbackBackgrounds(): FallbackStyles {
	useFallbackStylesHook ??= Design.createStyles(
		fallbackSheet() as never,
	) as () => FallbackStyles
	return useFallbackStylesHook()
}

export function resolveOpaqueBarColor(
	primaryBackground: unknown,
	fallbacks: FallbackStyles,
): string | undefined {
	return (
		opaque(primaryBackground) ??
		opaque(flattenStyle(fallbacks.lower)?.backgroundColor) ??
		opaque(flattenStyle(fallbacks.low)?.backgroundColor) ??
		opaque(flattenStyle(fallbacks.floating)?.backgroundColor) ??
		opaque(flattenStyle(fallbacks.lowest)?.backgroundColor)
	)
}
