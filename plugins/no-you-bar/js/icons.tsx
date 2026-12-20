import { Design } from '@valenced/discord/design'
import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { useCallback, useRef, useState } from 'react'
import { Animated } from 'react-native'
import { readRecentTabPress, useTabPressEffect } from './state'
import type { ComponentType, Ref } from 'react'
import type { Props } from './state'

// Animated bottom-tab icons verified against Discord 329.13 & 358.15:
// - Home:          Design.ServerTabLottie (exact 329.13 two-house animated dotLottie)
// - Notifications: Design.NotificationsTabLottie (exact 329.13 animated bell dotLottie)
// - You:           Avatar with status dot (autoStatusCutout) + avatarDecoration,
//                  playing 329.13's squish/tilt/wobble spring animation on tap,
//                  with Design.YouTabLottie fallback when no custom avatar is set
// - Settings:      SettingsIcon with a seamless 60deg spring turn + squish on tap

const ICONS = 'design/components/Icon/native/redesign/generated/'
const LOTTIE_BASE = 'design/components/LottieIcon/native/generated/'
export const AVATAR_PATH = 'design/void/Avatar/native/Avatar.tsx'
export const CLIP_VIEW_PATH = 'design/components/Icon/native/ClipView.tsx'

// AvatarSizes.XSMALL (24dp) — exact 329.13 visual-refresh You tab avatar size.
const TAB_AVATAR_SIZE = 'xsmall'

type StaticIcon = ComponentType<{ size?: string; color?: unknown }>
type LottieHandle = { play?: () => void }
type LottieIconComp = ComponentType<{
	ref?: Ref<LottieHandle>
	size?: string
	color?: unknown
	opacity?: number
	autoPlay?: boolean
}>

const ICON_CHOICES = {
	home: ['ServerIcon', 'HomeIcon', 'ClydeIcon', 'ChatIcon'],
	bell: ['BellIcon'],
	user: ['UserCircleIcon', 'UserIcon'],
	settings: ['SettingsIcon'],
} as const

export const ICON_PATHS = [
	...[...new Set(Object.values(ICON_CHOICES).flat())].map(
		name => `${ICONS}${name}.tsx`,
	),
	`${LOTTIE_BASE}ServerTabLottie.tsx`,
	`${LOTTIE_BASE}NotificationsTabLottie.tsx`,
	`${LOTTIE_BASE}YouTabLottie.tsx`,
	CLIP_VIEW_PATH,
]

const iconCache: Partial<Record<keyof typeof ICON_CHOICES, StaticIcon>> = {}

export function hasUncachedIconForPath(path: string): boolean {
	if (path === CLIP_VIEW_PATH) return clipViewCache === undefined
	if (path.startsWith(LOTTIE_BASE)) return true
	for (const [slot, names] of Object.entries(ICON_CHOICES) as [
		keyof typeof ICON_CHOICES,
		readonly string[],
	][]) {
		if (iconCache[slot]) continue
		if (names.some(name => `${ICONS}${name}.tsx` === path)) return true
	}
	return false
}

export function staticIcon(
	slot: keyof typeof ICON_CHOICES,
): StaticIcon | undefined {
	if (iconCache[slot]) return iconCache[slot]
	for (const name of ICON_CHOICES[slot]) {
		const [exports] = lookupModuleWithImportedPath(
			`${ICONS}${name}.tsx`,
		) as unknown[]
		const fn = (exports as Record<string, unknown> | undefined)?.[name]
		if (typeof fn === 'function') {
			iconCache[slot] = fn as StaticIcon
			return iconCache[slot]
		}
	}
}

function lottieIcon(
	name: 'ServerTabLottie' | 'NotificationsTabLottie' | 'YouTabLottie',
): LottieIconComp | undefined {
	const onDesign = (Design as unknown as Record<string, unknown>)[name]
	if (
		typeof onDesign === 'function' ||
		(onDesign && typeof onDesign === 'object')
	)
		return onDesign as LottieIconComp
	const [exports] = lookupModuleWithImportedPath(
		`${LOTTIE_BASE}${name}.tsx`,
	) as unknown[]
	const mod = exports as Record<string, unknown> | undefined
	const comp = mod?.[name] ?? mod?.default
	if (typeof comp === 'function' || (comp && typeof comp === 'object'))
		return comp as LottieIconComp
}

let avatarCache: ComponentType<Props> | undefined
export function hasCachedAvatar(): boolean {
	return avatarCache !== undefined
}

function avatarComponent(): ComponentType<Props> | undefined {
	if (avatarCache) return avatarCache
	const [exports] = lookupModuleWithImportedPath(AVATAR_PATH) as unknown[]
	const fn = (exports as { default?: unknown } | undefined)?.default
	if (fn) avatarCache = fn as ComponentType<Props>
	return avatarCache
}

type ClipViewMod = {
	default?: ComponentType<{
		cutouts?: { shape: string; x: number; y: number; size: number }[]
		children?: React.ReactNode
	}>
	CutoutShape?: { Circle?: string }
}

let clipViewCache: ClipViewMod | undefined
export function clipViewModule(): ClipViewMod | undefined {
	if (clipViewCache) return clipViewCache
	const [exports] = lookupModuleWithImportedPath(CLIP_VIEW_PATH) as unknown[]
	if (exports && typeof exports === 'object') {
		clipViewCache = exports as ClipViewMod
	}
	return clipViewCache
}

export function HomeTabIcon({
	color,
	selected,
}: {
	color: unknown
	selected: boolean
}) {
	const ref = useRef<LottieHandle>(null)
	const [mountSeq] = useState(() => readRecentTabPress('home', selected))
	const play = useCallback(() => {
		ref.current?.play?.()
	}, [])
	useTabPressEffect('home', selected, play, mountSeq)

	const Lottie = lottieIcon('ServerTabLottie')
	if (Lottie)
		return <Lottie ref={ref} size="md" color={color} autoPlay={mountSeq > 0} />
	const Fallback = staticIcon('home')
	return Fallback ? <Fallback size="md" color={color} /> : null
}

export function NotificationsTabIcon({
	color,
	selected,
}: {
	color: unknown
	selected: boolean
}) {
	const ref = useRef<LottieHandle>(null)
	// Pass autoPlay={true} when Notifications mounts directly after a tap so
	// LottieIcon's native onAnimationLoaded does not reset playback to frame 0.
	const [mountSeq] = useState(() =>
		readRecentTabPress('notifications', selected),
	)
	const play = useCallback(() => {
		ref.current?.play?.()
	}, [])
	useTabPressEffect('notifications', selected, play, mountSeq)

	const Lottie = lottieIcon('NotificationsTabLottie')
	if (Lottie)
		return <Lottie ref={ref} size="md" color={color} autoPlay={mountSeq > 0} />
	const Fallback = staticIcon('bell')
	return Fallback ? <Fallback size="md" color={color} /> : null
}

// 329.13 springStandard tuned for RN Animated.spring (useNativeDriver: true,
// avoiding Reanimated worklets which are not Babel-transformed in plugins).
const SPRING_STD = {
	mass: 0.35,
	damping: 13,
	stiffness: 250,
	overshootClamping: true,
	useNativeDriver: true,
}

const SPRING_SQUISH = {
	mass: 0.13,
	damping: 12,
	stiffness: 220,
	useNativeDriver: true,
}

export function YouTabIcon({
	user,
	status,
	color,
	selected,
	reduceMotion,
}: {
	user: Record<string, unknown> | undefined
	status: string | undefined
	color: unknown
	selected: boolean
	reduceMotion: boolean
}) {
	const lottieRef = useRef<LottieHandle>(null)
	const [mountSeq] = useState(() => readRecentTabPress('profile', selected))
	const scale = useRef(new Animated.Value(1)).current
	const rot = useRef(new Animated.Value(0)).current
	const wobbleX = useRef(new Animated.Value(1)).current
	const wobbleY = useRef(new Animated.Value(1)).current

	const play = useCallback(() => {
		lottieRef.current?.play?.()
		if (reduceMotion) return
		scale.stopAnimation()
		rot.stopAnimation()
		wobbleX.stopAnimation()
		wobbleY.stopAnimation()
		scale.setValue(1)
		rot.setValue(0)
		wobbleX.setValue(1)
		wobbleY.setValue(1)

		Animated.parallel([
			Animated.sequence([
				Animated.spring(scale, { toValue: 0.7, ...SPRING_SQUISH }),
				Animated.spring(scale, { toValue: 1, ...SPRING_SQUISH }),
			]),
			Animated.sequence([
				Animated.delay(30),
				Animated.spring(rot, { toValue: -4, ...SPRING_STD }),
				Animated.spring(rot, { toValue: 3, ...SPRING_STD }),
				Animated.spring(rot, { toValue: -2, ...SPRING_STD }),
				Animated.spring(rot, { toValue: 0, ...SPRING_STD }),
			]),
			Animated.sequence([
				Animated.delay(8),
				Animated.spring(wobbleX, { toValue: 1.09, ...SPRING_STD }),
				Animated.spring(wobbleX, { toValue: 0.9, ...SPRING_STD }),
				Animated.spring(wobbleX, { toValue: 1.04, ...SPRING_STD }),
				Animated.spring(wobbleX, { toValue: 0.96, ...SPRING_STD }),
				Animated.spring(wobbleX, { toValue: 1.02, ...SPRING_STD }),
				Animated.spring(wobbleX, { toValue: 0.99, ...SPRING_STD }),
				Animated.spring(wobbleX, { toValue: 1, ...SPRING_STD }),
			]),
			Animated.sequence([
				Animated.delay(8),
				Animated.spring(wobbleY, { toValue: 0.87, ...SPRING_STD }),
				Animated.spring(wobbleY, { toValue: 1.06, ...SPRING_STD }),
				Animated.spring(wobbleY, { toValue: 0.95, ...SPRING_STD }),
				Animated.spring(wobbleY, { toValue: 1.04, ...SPRING_STD }),
				Animated.spring(wobbleY, { toValue: 0.97, ...SPRING_STD }),
				Animated.spring(wobbleY, { toValue: 1.01, ...SPRING_STD }),
				Animated.spring(wobbleY, { toValue: 1, ...SPRING_STD }),
			]),
		]).start()
	}, [reduceMotion, rot, scale, wobbleX, wobbleY])

	const isCustomAvatar = Boolean(
		avatarComponent() && user && user.avatar != null,
	)
	useTabPressEffect('profile', selected, play, isCustomAvatar ? 0 : mountSeq)

	const Avatar = avatarComponent()
	if (Avatar && user && user.avatar != null) {
		const rotate = rot.interpolate({
			inputRange: [-10, 10],
			outputRange: ['-10deg', '10deg'],
		})
		const resolvedStatus = status && status !== 'unknown' ? status : undefined
		return (
			<Animated.View
				style={{
					transform: [
						{ scale },
						{ rotate },
						{ scaleX: wobbleX },
						{ scaleY: wobbleY },
					],
				}}
			>
				<Avatar
					user={user}
					guildId={undefined}
					size={TAB_AVATAR_SIZE}
					animate={false}
					needsOffscreenAlphaCompositing={true}
					avatarDecoration={user.avatarDecoration}
					status={resolvedStatus}
					autoStatusCutout={true}
				/>
			</Animated.View>
		)
	}

	const YouLottie = lottieIcon('YouTabLottie')
	if (YouLottie) {
		return (
			<YouLottie
				ref={lottieRef}
				size="md"
				color={color}
				opacity={selected ? 1 : 0.5}
				autoPlay={mountSeq > 0}
			/>
		)
	}
	const Fallback = staticIcon('user')
	return Fallback ? <Fallback size="md" color={color} /> : null
}

// Settings gear tap animation: 60deg turn (matching the 6-tooth gear symmetry
// so resetting back to 0deg is visually seamless) paired with a light squish.
export function SettingsTabIcon({
	color,
	selected,
	reduceMotion,
}: {
	color: unknown
	selected: boolean
	reduceMotion: boolean
}) {
	const spin = useRef(new Animated.Value(0)).current
	const scale = useRef(new Animated.Value(1)).current

	const play = useCallback(() => {
		if (reduceMotion) return
		spin.stopAnimation()
		scale.stopAnimation()
		spin.setValue(0)
		scale.setValue(1)

		Animated.parallel([
			Animated.sequence([
				Animated.spring(scale, { toValue: 0.8, ...SPRING_SQUISH }),
				Animated.spring(scale, { toValue: 1, ...SPRING_SQUISH }),
			]),
			Animated.spring(spin, {
				toValue: 60,
				mass: 0.45,
				damping: 14,
				stiffness: 200,
				useNativeDriver: true,
			}),
		]).start(({ finished }) => {
			if (finished) spin.setValue(0)
		})
	}, [reduceMotion, scale, spin])

	useTabPressEffect('settings', selected, play)

	const Gear = staticIcon('settings')
	if (!Gear) return null

	const rotate = spin.interpolate({
		inputRange: [0, 60],
		outputRange: ['0deg', '60deg'],
	})

	return (
		<Animated.View style={{ transform: [{ scale }, { rotate }] }}>
			<Gear size="md" color={color} />
		</Animated.View>
	)
}
