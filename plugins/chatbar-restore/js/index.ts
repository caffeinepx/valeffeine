import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { patchActionButton, patchSendButton } from './classic'
import {
	CLIENT_THEMES_UTILS_PATH,
	hideScrimGradient,
	patchChatInputRoot,
	patchChatList,
	patchContextBar,
	patchFloatingContainer,
} from './dock'
import SettingsComponent from './settings'
import {
	DEFAULT_SETTINGS,
	found,
	foundModulesChanged,
	setStorage,
} from './state'
import type { ClientThemesUtilsModule, Storage } from './state'

// Verified against the Hermes v98 bundle of Discord 358.15 Stable.
// Notes are in docs/DEVELOPMENT.md, task 1.
//
// Compatible with other chatbar plugins (Hide Chat Buttons, Silent Typing,
// Material You Design, chatbox avatar plugins):
//   state.ts     settings shape, resolved component refs, storage hooks
//   colors.ts    BACKGROUND_BASE_LOWER surface + render-time alpha stripping
//   dock.tsx     docked full-width strip (no Reanimated paddingBottom override)
//   classic.ts   329.13 40dp round (+) and send/mic circles + 40dp inner pill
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
				found.chatInputNative = undefined
				found.chatInputRightActions = undefined
				found.chatInputSendButton = undefined
				found.chatInputCharCounter = undefined
				found.clientThemesUtils = undefined
				found.sendButtonPatched = false
			},
			getModuleWithImportedPath(CLIENT_THEMES_UTILS_PATH, exports => {
				found.clientThemesUtils = exports as ClientThemesUtilsModule | undefined
				foundModulesChanged()
			}),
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
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}ChatInputContextBar.tsx`,
				exports => {
					const undo = patchContextBar(exports, logger)
					if (undo) cleanup(undo)
				},
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}action_buttons/ChatInputActions.tsx`,
				exports => {
					found.chatInputActions = (
						exports as { default?: unknown } | undefined
					)?.default
					foundModulesChanged()
				},
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}ChatInputNativeComponent.tsx`,
				exports => {
					found.chatInputNative = (
						exports as { default?: unknown } | undefined
					)?.default
					foundModulesChanged()
				},
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}action_buttons/ChatInputRightActions.tsx`,
				exports => {
					found.chatInputRightActions = (
						exports as { default?: unknown } | undefined
					)?.default
					foundModulesChanged()
				},
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}action_buttons/ChatInputActionButton.tsx`,
				exports => {
					const undo = patchActionButton(exports, logger)
					if (undo) cleanup(undo)
				},
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}accessories/ChatInputSendButton.tsx`,
				exports => {
					found.chatInputSendButton = (
						exports as { default?: unknown } | undefined
					)?.default
					const undo = patchSendButton(exports, logger)
					if (undo) cleanup(undo)
					foundModulesChanged()
				},
			),
			getModuleWithImportedPath(
				`${CHAT_INPUT_BASE}accessories/ChatInputCharCounter.tsx`,
				exports => {
					found.chatInputCharCounter = (
						exports as { default?: unknown } | undefined
					)?.default
					foundModulesChanged()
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
