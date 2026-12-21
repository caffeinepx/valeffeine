import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { StyleSheet } from 'react-native'

// Render-time alpha stripping and theme surface resolution.
// Tokens.default.colors.* are semantic token objects until resolved through
// Design.createStyles, so color extraction and alpha stripping always run on
// flattened styles inside render.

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

export function isVisibleColor(color: unknown): boolean {
	return opaque(color) != null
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

const themeSheet = (colors = tokenColors()) => ({
	// 329.13 used BACKGROUND_BASE_LOWER for the docked bar so it matches both
	// the chat background above and the system gesture navbar below seamlessly.
	// 358.15 changed styles.container to BACKGROUND_BASE_LOW, which created a
	// mismatched lighter strip between chat and the navbar.
	lower: { backgroundColor: colors.BACKGROUND_BASE_LOWER },
	low: { backgroundColor: colors.BACKGROUND_BASE_LOW },
	floating: {
		backgroundColor:
			colors.MOBILE_FLOATINGBAR_BACKGROUND ?? colors.BACKGROUND_BASE_LOWER,
	},
	lowest: { backgroundColor: colors.BACKGROUND_BASE_LOWEST },
	border: { borderColor: colors.BORDER_SUBTLE },
	pill: {
		backgroundColor:
			colors.MOBILE_CHATINPUT_BACKGROUND_DEFAULT ?? colors.BACKGROUND_BASE_LOW,
	},
})

export type ThemeSurfaces = Record<keyof ReturnType<typeof themeSheet>, object>

let useThemeSurfacesHook: (() => ThemeSurfaces) | undefined

export function useThemeSurfaces(): ThemeSurfaces {
	useThemeSurfacesHook ??= Design.createStyles(
		themeSheet() as never,
	) as () => ThemeSurfaces
	return useThemeSurfacesHook()
}

export function resolveBarColor(
	surfaces: ThemeSurfaces,
	forceOpaque: boolean,
	gradientEnd?: unknown,
): unknown {
	// Under Discord Nitro client gradient themes (both preset and custom
	// mobile gradients), ChatInput colors its docked bar with
	// useGradientValue(GradientPercentage.END) instead of BACKGROUND_BASE_LOWER.
	if (isVisibleColor(gradientEnd)) {
		return forceOpaque ? (opaque(gradientEnd) ?? gradientEnd) : gradientEnd
	}
	const rawLower = flattenStyle(surfaces.lower)?.backgroundColor
	if (!forceOpaque) {
		return rawLower ?? flattenStyle(surfaces.low)?.backgroundColor
	}
	return (
		opaque(rawLower) ??
		opaque(flattenStyle(surfaces.low)?.backgroundColor) ??
		opaque(flattenStyle(surfaces.floating)?.backgroundColor) ??
		opaque(flattenStyle(surfaces.lowest)?.backgroundColor)
	)
}

export function resolveBorderColor(surfaces: ThemeSurfaces): unknown {
	return flattenStyle(surfaces.border)?.borderColor
}

// Keep the alpha channel on pill / button fills: they sit on top of the
// already-opaque docked bar, and under Nitro gradient themes Discord uses a
// translucent MOBILE_CHATINPUT_BACKGROUND_DEFAULT so the pill and round
// buttons blend naturally over the gradient surface. Only reject fully
// transparent colors (alpha === 0).
export function resolvePillColor(
	detected: unknown,
	surfaces: ThemeSurfaces,
): unknown {
	if (isVisibleColor(detected)) return detected
	const pillBg = flattenStyle(surfaces.pill)?.backgroundColor
	if (isVisibleColor(pillBg)) return pillBg
	const lowBg = flattenStyle(surfaces.low)?.backgroundColor
	return opaque(lowBg) ?? lowBg ?? pillBg
}
