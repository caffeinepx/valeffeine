import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import {
	hideScrimGradient,
	patchChatInputRoot,
	patchChatList,
	patchFloatingContainer,
} from './dock'
import SettingsComponent from './settings'
import { DEFAULT_SETTINGS, found, setStorage } from './state'
import type { Storage } from './state'

// Verified against the Hermes v98 bundle of Discord 358.15 Stable.
// Notes are in docs/DEVELOPMENT.md, task 1.
//
// Clean v2.0.0 rewrite designed for compatibility with other chatbar plugins
// (gift button removers, chatbox avatar plugins, etc.):
//   state.ts     settings shape, resolved component refs, storage hooks
//   colors.ts    render-time alpha stripping and theme surface fallbacks
//   dock.tsx     safe docked-bar foundation (Option A, zero row rewriting)
//   classic.ts   opt-in 329.13 round buttons + inner pill (Option B)
//   settings.tsx plugin settings page

const CHAT_INPUT_BASE = 'modules/chat_input/native/'
const CHAT_LIST_PATHS = [
	'../discord_common/js/packages/rtn-codegen/js/ChatListNativeComponent.tsx',
	'discord_common/js/packages/rtn-codegen/js/ChatListNativeComponent.tsx',
]

export default plugin({
	jsonStorage: {
		load: true,
		default: DEFAULT_SETTINGS,
	},
	// Install patches in init() before AppRegistry.runApplication so ChatInput
	// and ChatListNativeComponent are patched before their first render.
	init({ cleanup, logger }) {
		cleanup(
			() => {
				found.chatInputActions = undefined
				found.chatInputSendButton = undefined
				found.chatInputCharCounter = undefined
			},
			...CHAT_LIST_PATHS.map(path =>
				getModuleWithImportedPath(path, exports => {
					const undo = patchChatList(exports, logger)
					if (undo) cleanup(undo)
				}),
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}ChatInputScrimGradient.tsx`,
				exports => {
					const undo = hideScrimGradient(exports, logger)
					if (undo) cleanup(undo)
				},
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}FloatingChatInputContainer.tsx`,
				exports => {
					const undo = patchFloatingContainer(exports, logger)
					if (undo) cleanup(undo)
				},
			),
			getModuleWithImportedPath(`${CHAT_INPUT_BASE}ChatInput.tsx`, exports => {
				const undo = patchChatInputRoot(exports, logger)
				if (undo) cleanup(undo)
			}),
			// Component references used only when settings.classicButtons is enabled.
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}action_buttons/ChatInputActions.tsx`,
				exports => {
					found.chatInputActions = (
						exports as { default?: unknown } | undefined
					)?.default
				},
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}accessories/ChatInputSendButton.tsx`,
				exports => {
					found.chatInputSendButton = (
						exports as { default?: unknown } | undefined
					)?.default
				},
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}accessories/ChatInputCharCounter.tsx`,
				exports => {
					found.chatInputCharCounter = (
						exports as { default?: unknown } | undefined
					)?.default
				},
			),
		)
	},
	start({ cleanup, logger, jsonStorage }) {
		logger.log('Chatbar Restore started')
		setStorage(jsonStorage as unknown as Storage)
		cleanup(() => {
			setStorage(undefined)
		})
	},
	stop({ logger }) {
		this.requireReload()
		logger.log('Chatbar Restore stopped')
	},
	SettingsComponent,
})
