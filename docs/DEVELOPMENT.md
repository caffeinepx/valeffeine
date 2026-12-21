# Development tasks

This file is the queue. A session that is told "do task 1" implements only task 1. "Do task 2" implements only task 2. Do not start the other task, and do not invent a third plugin.

Read `AGENTS.md` first. Host API docs: https://valenced.app/docs/plugin-development

Update the matching row in `docs/STATUS.md` when the task moves (`planned` to `in progress` to `shipped`). Leave a short note at the bottom of the task section: what you patched, which Discord build you checked, and what you could not verify on a device.

## Shared rules

Both plugins are JS-only unless a session proves the old UI only exists in native code. Start with:

```
plugins/<folder>/manifest.json
plugins/<folder>/tsconfig.json      # { "extends": "../../tsconfig.base.json" }
plugins/<folder>/js/index.ts
```

- Id prefix `dev.caffeinepx.`. Folder name is the last segment.
- Author: `Scarlett (https://github.com/caffeinepx "GitHub")`.
- `format` is `1`. `dist.script` is `index.js`.
- Depend on `valenced.api` with `>=1 <2` and `discord` with `*`.
- Version starts at `0.1.0`. Bump to `1.0.0` only after the behavior below is confirmed in the app.
- `export default plugin({ start, stop })`. Put every patch and subscription into `cleanup`.
- Find modules with `@valenced/modules` finders. Do not hardcode webpack ids. Discord renames display names, so filter on stable props and re-check after a client update.
- If an experiment flag still gates the old UI, prefer setting that flag over redrawing the screen. If the flag is gone, patch the component that renders the new UI.
- No settings screen on the first version unless a toggle is required to avoid breaking a screen. Ship the restoration on by default while the plugin is enabled. Stopping the plugin must restore Discord's current UI.
- Do not fork an entire old plugin repo into this tree. Read it, reimplement against the Valenced API, and if a real chunk of code is copied, name the source in `plugins/<folder>/CREDITS.md` and add the author to `contributors` in the manifest. Match their license. This repo is GPL-3.0, so copied code has to be GPL-compatible.
- A search on 2026-11-02 did not find a Valenced, Revenge, or Vendetta plugin that already does either task as specified. The links below are leads, not ports.

## Task 1. Chatbar Restore (v2.3.6)

**Folder:** `plugins/chatbar-restore`  
**Id:** `dev.caffeinepx.chatbar-restore`  
**Name:** Chatbar Restore  
**Description:** Restores the docked 329.13 chat bar (40dp round buttons + pill, full-width edit/reply bar, no scrim) with Nitro gradient theme, Material You Expressive, Chatbox Avatar, and Chat Buttons compatibility.

### 2.3.6, 2026-12-20, fix clipped active Send circle, `+` re-show in Chat Buttons, and pill icon spacing

- **Round active Send button (`classic.ts`, `index.ts`):** Discord 358.15 sizes `ChatInputSendButton` and its inner `ChatInputActionButton` to a wider horizontal pill (`CHAT_INPUT_SEND_BUTTON_WIDTH` > 40dp), so our `40dp` `overflow: 'hidden'` circle sliced the left and right edges flat when typing. Normalized `ChatInputSendButton`'s container to `40x40` inside `patchSendButton` and added `patchActionButton` (`before(ChatInputActionButton.default, 'type', ...)` gated on `SendCircleContext`) so the active blue Send button renders as an exact `40dp` circle (`borderRadius: 20`).
- **Fix `+` staying collapsed when toggled back on (`classic.ts`):** In `AutoHideCircleSlot`, once collapsed (`width: 0, height: 0`), the outer `0x0` container constrained the inner measuring view to `width: 0`, so toggling `+` back on in `mlemception.chatbuttons` never fired `onLayout` with `width > 4` and left `+` overflowing below the pill. The inner measuring view now switches to `position: 'absolute'` while collapsed (with `opacity: 0, pointerEvents: 'none'` on the outer `0x0` shell) so re-enabling `+` immediately measures its intrinsic width and restores the `40dp` circle.
- **Even pill icon spacing (`classic.ts`):** Added `gap: 8` and `paddingRight: 8` to `pillStyle` (matching Discord's `CHAT_INPUT_FLOATING_CONTENT_GAP`) so injected buttons like Chat Buttons' menu icon space evenly alongside Silent Typing and the emoji button inside the pill.

### 2.3.5, 2026-12-20, full-width docked Editing/Replying bar with consistent theme and gradient colors

- **Edge-to-edge layout (`dock.tsx`, `classic.ts`):** Moved the `8dp` vertical / `12dp` horizontal padding from outer `DockedChatInputContainer` onto the outermost input row (`ROW_OUTER_PADDING` in `classic.ts`, including `ExpressiveMiddleGroundRow` and `Chat Buttons` rows, without double-padding nested split rows). `ChatInputContextBar` now sits flush edge-to-edge beneath the bar's `1px` top border with zero 12dp side gaps or 8dp top gap, and cleanly separated from the `40dp` `+`/pill/Send row by the row's `8dp` top padding.
- **Consistent surface & divider colors (`dock.tsx`, `index.ts`):** Added `DockedBarThemeContext` + `patchContextBar` (`after(ChatInputContextBar.default, 'type', ...)` wrapping `ContextBarItem` via a `WeakMap` cache). Each `ContextBarItem`'s `<Animated.View>` gets an inner `StyleSheet.absoluteFill` backdrop painted with our exact `barColor` (so it animates smoothly with Reanimated while overriding `MOBILE_FLOATING_ACCESSORY_BACKGROUND` across default themes, opaque custom wallpaper themes, and Nitro gradient themes) and a `1px` `borderBottomColor: borderColor` divider.

### 2.3.4, 2026-12-20, `mlemception.chatbuttons` compatibility

- **Let `Chat Buttons` run before classic row grouping (`classic.ts`):** `mlemception.chatbuttons` (`https://67.mlem.my/index.json`) patches `ChatInput` via `after()` and replaces `floatingMainContents`'s `<View>` with a wrapper component `V({ as: View, menu: true, ...props })`. Rewriting `V.props.children` before `V` executed caused `V` to miss `ChatInputSendButton` (sucking Send into the hidden menu) and splice its menu button outside our pill. `walkTree` now detects `V` (`isChatButtonsRowElement`) and wraps it via a `WeakMap`-cached wrapper (`getChatButtonsWrapper`) that calls `V` first with its unmodified props and then runs `restyleMainRow` on `V`'s rendered `<View>` output.
- **Preserve Context Providers, wrapped text field, and collapsible left circle (`classic.ts`):** Updated `isTextFieldElement` / `restyleMainRow` to recognize `mlemception.chatbuttons`'s `Ce`-wrapped `ChatInputNativeComponent` (`{ id, props }`), updated `wrapTargetInSlot` to descend through transparent React Context Providers (`<S.Provider value={true}>` around `ChatInputSendButton`), and wrapped `ChatInputActions` in `AutoHideCircleSlot` when `Chat Buttons` is active so moving all left action buttons into the menu collapses the left circle cleanly with zero blank circle or phantom gap while keeping the buttons mounted for the menu.

### 2.3.3, 2026-12-20, gradient-tinted pill and round buttons on Nitro gradient themes

- **Gradient pill & button fill (`colors.ts`, `dock.tsx`, `classic.ts`):** Discord 358.15's floating pill token (`MOBILE_CHATINPUT_BACKGROUND_DEFAULT`) resolves to nearly pure white (`#fafcf7`) on light Nitro gradient themes because the floating pill sits directly over chat messages rather than a docked strip. Added `resolveGradientPillColor(gradientEnd)` so when a Nitro client gradient theme is active, the input pill and `+`/Send round circles use a soft translucent white overlay (`rgba(255, 255, 255, 0.38)` on light gradients, `rgba(255, 255, 255, 0.15)` on dark gradients), letting the gradient color tint the pill and buttons cleanly like 329.13. Standard and custom wallpaper themes keep their existing token resolution unchanged.

### 2.3.2, 2026-12-20, Discord Nitro client gradient theme support

- **Gradient bar background (`dock.tsx`, `colors.ts`, `index.ts`, `state.ts`):** Discord 358.15 `ChatInput.tsx` colors `styles.container` with `useGradientValue(GradientPercentage.END)` from `modules/client_themes/native/ClientThemesUtils.tsx` whenever a Nitro preset or custom mobile gradient theme is active, and `BACKGROUND_BASE_LOWER` on gradient themes is `#000000`. `DockedChatInputContainer` now calls `useGradientValue(GradientPercentage.END)` (with a fallback reading any non-`BACKGROUND_BASE_LOW` color already present on `kept` styles) and applies it as the docked bar background when active, falling back to `BACKGROUND_BASE_LOWER` on standard Dark/Ash/Onyx/Light and wallpaper themes.
- **Translucent pill and circle fills (`colors.ts`, `classic.ts`):** Stopped stripping alpha (`opaque()`) from `resolvePillColor`, only rejecting fully transparent (`alpha === 0`) fills. Because the docked bar underneath is already opaque, keeping the alpha channel lets Discord's translucent `MOBILE_CHATINPUT_BACKGROUND_DEFAULT` blend naturally over Nitro gradient bars (matching 329.13).

### 2.3.1, 2026-12-20, avoid empty Send circle when another plugin returns null (temporary workaround)

- Moved the `40dp` Send circle shell onto `ChatInputSendButton`'s non-null rendered output using `SendCircleContext` + `patchSendButton` (`after(ChatInputSendButton, 'type', ...)` installed in `init()`), instead of wrapping `<ChatInputSendButton />` in an outer `View`.
- When Better Chat Buttons (`palmdevs.better-chat-buttons`) returns `null` from `ChatInputSendButton` (either before or after our `after` hook runs), no blank `40dp` circle is left behind and the input pill expands cleanly to the right edge until typing starts.
- **Removable workaround:** This exists specifically because of `Valenced/valenced-community-plugins#97`. Once that bug is fixed upstream (if no longer needed for intentionally collapsed send buttons), this commit is unnecessary and `patchSendButton` / `SendCircleContext` / `found.sendButtonPatched` can be deleted cleanly.

### 2.3.0, 2026-12-20, preserve siblings injected around `+` and Send buttons

- Fixed slot wrapping (`classic.ts`, `wrapTargetInSlot`): plugins such as Chatbox Avatar (`MarkLong0467/EskimoPlugins`) use `afterJSX` on `ChatInputActions` (`before_actions` / `after_actions`) or `ChatInputSendButton` (`near_send`) to wrap the target button alongside a sibling `<AvatarAction />` inside a `<View style={{ flexDirection: 'row', alignItems: 'center' }}>`. Previously our `40dp` circle/squircle shell was applied to the outer wrapper `View`, cramming both elements into one clipped `40dp` circle.
- `wrapTargetInSlot` now walks through plain `View` wrappers (keeping multi-child row wrappers transparent and unclipped with `gap: 4`) and applies the `40dp` circle (or M3 Expressive squircle) shell strictly to `ChatInputActions` / `ChatInputSendButton` itself, so injected siblings render cleanly beside the button in all positions and vanish with zero phantom gap if hidden (e.g. `showInDms: false`).

### 2.2.0, 2026-12-20, classic layout always on + Material You Expressive compatibility

- Removed the `Classic round buttons` setting toggle (`state.ts`, `settings.tsx`, `dock.tsx`): the 329.13 layout (`40dp` round `+` and Send/Mic circles around the `40dp` input pill) is now always the default behavior, leaving only `Opaque bar on custom themes` in settings.
- Added Material You Expressive (`dev.kmmiio99o.material-you-expressive@0.7.1`) chat input compatibility (`classic.ts`): inspected M3 Expressive's `beforeJSX(View)` patch, which replaces `floatingMainContents` with a custom composer component (`node`, `sendButton`, `sendIndex`, `backgroundColor`, `horizontalPadding`, `verticalPadding`, `contextContent`). When detected, `ExpressiveMiddleGroundRow` pulls the `+` add-media button out to the left in a Material 3 Expressive squircle (`borderRadius: 16`, dynamically synced to M3's exact measured composer height and fill color, replacing the actions slot with `null` to keep `sendIndex` intact) alongside M3's untouched composer pill and circular Send button inside our docked bar.

### 2.1.0, 2026-12-20, fix bar color, bottom clipping, and classic layout matching

- Fixed bar surface color (`colors.ts`, `dock.tsx`): Discord 358.15 switched `styles.container` from `BACKGROUND_BASE_LOWER` to `BACKGROUND_BASE_LOW`, producing a lighter `#202024` band between the `#1a1a1e` chat list and `#1a1a1e` bottom gesture navbar. Explicitly resolve `BACKGROUND_BASE_LOWER` (with render-time `opaque()` when `opaqueBackground` is enabled) so chat, docked bar, and bottom navbar match seamlessly.
- Fixed bottom clipping of the circles and input pill (`dock.tsx`): removed the `top: '100%'` safe-area skirt (which resolved 20 px too high on Android Yoga and painted over the bottom of the 40dp circles and pill) and rendered a plain `View` instead of `FloatingChatInputContainer`'s `Animated.View` so Reanimated's `useKeyboardOpenPaddingStyle()` (`paddingBottom: 0`) cannot override the symmetric `8dp` vertical padding (`12dp` horizontal padding to match 329.13).
- Kept `FloatingChatInputContainer` props flat (`[DockedChatInputContainer, args[1], args[2]]`) so other plugins running `after(ChatInput)` still traverse `props.children` normally.
- Enabled `classicButtons: true` by default and rewrote `classic.ts` to match by component identity (`ChatInputActions`, `ChatInputNativeComponent`, `ChatInputRightActions`, `ChatInputSendButton`, `ChatInputCharCounter` plus prop/name fallbacks) instead of brittle style-key checks. Supports both stock 358.15 (inline send button) and split-send plugins like Material You Design while keeping Hide Chat Buttons and Silent Typing intact.
- Verified pixel geometry against Scarlett's 329.13 and 358.15 Pixel 9 screenshots (`40dp` circles, `40dp` pill, `8dp` gaps, `12dp` horizontal padding, `8dp` vertical padding). Ready for device verification on 358.15.

### 2.0.0, 2026-12-20, clean rewrite for Discord 358.15 Stable

- Rewritten from scratch against the Hermes v98 bundle of Discord 358.15 Stable (`com.discord_358.15_-_Stable-358015.apkm`) and bumped to `2.0.0` (above the previously published `1.0.1` ZIP).
- Why `1.0.1` broke other plugins: it mutated `memo(ChatInput).type` directly instead of composing via `@valenced/patcher`, and it re-parented `floatingMainContents` children by fragile positional/padding heuristics (`kids[fieldIndex + 1]`, `isPaddingOnly`), breaking gift-button removers and chatbox-avatar plugins.
- Clean two-layer architecture installed in `init()` (before `AppRegistry.runApplication`):
  - **Safe default (`classicButtons: false`):** zero tree rewriting inside `floatingInputBox` or `floatingMainContents`. Uses `beforeJSX` on `ChatListNativeComponent` (`floatingChatInputEnabled: false`), `insteadJSX` on `ChatInputScrimGradient` (returns `null`), `@valenced/patcher` `after()` on `memo(ChatInput).type` (only strips `floatingScrimOverlap` and absolute-fill scrim siblings), and `beforeJSX` on `FloatingChatInputContainer` (drops `floatingContainer` to restore Discord's own `styles.container`, strips alpha from the resolved bar background on custom themes via `opaque()`, keeps symmetric 8dp bottom padding across keyboard animations, and paints the bottom safe-area skirt).
  - **Opt-in classic mode (`classicButtons: true`):** runs only when enabled in plugin settings (`classic.ts`). Strips `floatingInputBox` chrome and groups `floatingMainContents` by actual Discord component references (`ChatInputActions`, `ChatInputSendButton`, `ChatInputCharCounter`) rather than array indices, keeping any plugin-injected items (like avatars) or removed buttons (like gift) intact inside the inner pill.
- Not verified on a device in this session (no ADB device connected): both modes on 358.15 Stable (keyboard open/close, DMs, servers, threads, custom wallpaper themes, and interoperability with gift-hider / chatbox-avatar plugins).

## Task 2. NoYouBar

**Folder:** `plugins/no-you-bar`  
**Id:** `dev.caffeinepx.no-you-bar`  
**Name:** NoYouBar  
**Description:** Removes Discord's You bar and restores the old bottom tabs: DMs and servers, Notifications, and Profile plus Settings.

### What "done" looks like

The bottom of the app shows the older three-way tab bar:

1. DMs / servers (the old home tab).
2. Notifications.
3. Profile, with the path through to settings that used to live on that tab.

The You bar is not visible on those screens. Tapping each restored tab opens the same destinations it used to. Unread badges on notifications still show if Discord still computes them. Quitting the plugin puts the You bar back.

Out of scope: a custom server drawer, moving settings into a new screen we design, or restyling the tabs.

### Where to look first

Same Vendetta-era experiment list as task 1, from https://www.wikihow.com/Get-Old-Discord-Layout :

- **Tabs V2 - redesign opt-out for T2** set to **Treatment 1: show**
- **Tabs V2 - redesign opt-out/in for all** set to **Not Eligible**
- **You Tab Individual Feature** set to **Not Eligible**

Those names are from 2024 client builds. Confirm they still exist. If Discord deleted the legacy tab component, an experiment flip will no-op and the session has to patch the tab bar component itself.

Related, and not a port: [Server Drawer](https://github.com/kmmiio99o/vd-plugins) by kmmiio99o hides the quest dock / guilds bar and puts a drawer above the You bar. It does not restore the old tabs. Read it only if you need to see how someone found the bottom bar. Do not copy it unless you credit `plugins/no-you-bar/CREDITS.md`.

Valenced's typed Discord modules include things like `@valenced/discord/modules/main_tabs_v2`. Start there, then finders if the tab bar is not in that package. The import map is the runtime path. Do not guess `valenced.discord.modules.main_tabs_v2` from the specifier without checking `.importmap.json`.

### Implementation order

1. Scaffold the plugin and confirm it loads.
2. Find whether Tabs V2 / You Tab experiments still exist. If they do, apply the legacy treatment while the plugin is started and revert on cleanup.
3. If the experiments are gone, find the component that renders the You bar and the component that still contains the old tabs (dead code in the bundle is common). Patch the navigator so the three legacy routes mount and the You route does not.
4. Check cold start, switching accounts if you can, and opening a channel then going back. The You bar has a habit of returning on the channel list after navigation.
5. Walk the done checklist. If notifications or settings are unreachable, the task is not done.

### Notes from the session that does this

Shipped as 1.0.0 on 2026-11-02. Confirmed by Scarlett on a Pixel 9 (Valenced 352.6 Alpha, versionCode 352206). The code is the same as the 0.2.6 test build; only the version changed.

The experiment route is dead in 352.6. None of the Tabs V2 / You Tab experiments are in the bundle, and `modules/main_tabs_v2/native/TabsNavigator.tsx` was deleted (329.13 still ships it next to the You bar). There is no legacy tab component left to remount, so the plugin draws the bar itself.

How 352.6 navigates (logged from the live root navigation state):

- Root stack: `main` > `tabs` (MainTabs) > the You bar stack: `guilds`, `icymi`, `notifications`.
- `you` (YouScreen) and `settings` (Settings > SettingsNavigator, a native stack starting at `Overview`) are root screens over `main`.
- The You bar (`memo(YouBarThemed)` in `native/you_bar/YouBar.tsx`) floats over `guilds`. The bell pushes `notifications`, the avatar opens `you`. Channels slide over it, so it is hidden in chats without any logic of its own.
- Lists keep `useYouBarTotalHeight()` free at the bottom: 56 + the bottom inset (80 dp on the Pixel 9).

What the plugin does:

- Wraps `memo(YouBarThemed).type`. The wrapper still calls Discord's render, so the hook order never changes, and returns a docked bar: Home, Notifications, You, Settings. It is 56 dp plus the safe-area inset, the space screens already leave for the You bar.
- `beforeJSX` on the `Notifications`, `YouScreen`, and `Settings` screen components renders each in a box that stops above the bar, with the bar under it. Swapping their exports does nothing, because the navigators hold their own reference.
- Inside those screens, components that are not exported are swapped by type from the rendered tree (a cached wrapper per type that edits the output): `HeaderInner` loses its back button (`PressableOpacity > LeftBackIconWithBadge`), `UnconnectedYouScreen` loses `BackButton` (the X), `YouBannerDecorations` loses the item with `testID=you_tab_settings_button` and its bottom padding, and the `Overview` screen in `SettingsNavigator` gets `headerLeft: () => null`. Settings subpages keep their back arrow. Matching is by function name and testID as they are in 352.6, so re-check them after a client update.
- Tab switches crossfade: `beforeJSX` on React Navigation's shared `Screen` component sets `animation: 'fade'` on the `notifications`, `you`, and `settings` routes instead of Discord's slide-in / slide-up. Setting it from inside the screen was too late for Settings, which loads through `getComponent`. The fade also hides the You screen laying out its banner on the first frames, which looked like a jump with `animation: 'none'`.
- Switching tabs keeps at most one tab screen over the home layout, so hardware Back from any tab lands on Home. With the fade, whatever sits under the incoming screen shows through, so the order matters: You and Settings are pushed over whatever is showing, and the screens left underneath are dropped 500 ms later (a root `RESET` that keeps `main` and the top route, plus `POP_TO_TOP` on the tabs stack). Going to Home or Notifications sets up the tabs stack while it is still covered and then pops the root screen. 0.2.5 popped first and pushed second, which flashed Home between Notifications and Settings. Everything goes through `getRootNavigationRef()` from `RootNavigationRef.native.tsx`.
- Badges: Notifications uses Discord's `useNotificationsTabBadge()`. Home shows mentions across servers and DMs from `GuildReadStateStore.getTotalMentionCount()` (it sums every guild plus the DM bucket; passing `true` leaves DMs out), refreshed with the store's change listener. Each badge is its own small component. Settings are read with plain `useState` + `subscribe`. An earlier build called `jsonStorage.use()` and the badge hook directly in the bar and crashed with a hook-order error on the frozen Home screen.
- Plugin settings (`storage.json`): `showLabels`, and `tabs.notifications` / `tabs.profile` / `tabs.settings`. Home is always on. You and Settings cannot both be off. With the Settings tab off, the You menu gets its Settings button back and Settings keeps its close button.
- Icons: ChatIcon for Home (HomeIcon and ClydeIcon are not loaded on 352.6, and only modules Discord has already run can be found by path), BellIcon, SettingsIcon, and the user's avatar at `AvatarSizes.TABS_22`. Colors are tokens (`Tokens.default.colors`).

Checked on the phone: cold start; every tab from every other tab with the right one selected and no slide; Notifications without its back button; You without the X, with Quests / Shop / Nitro only; Settings without the close button, subpages with their back arrow, bar on all of them; label toggle live; Settings tab off (three tabs, Settings button back on You, close button back on Settings) and on again; hardware Back from Notifications to Home; screen recordings of Notifications > Settings, Notifications > You, You > Settings, Settings > Notifications, and You > Home, all straight crossfades with no Home frame; the selected server on Home survives the cleanup; opening a DM hides the bar and Back brings it back; disabling the plugin live puts the You bar back (checked on 0.1.15).

Not checked: either badge with a real count. The Notifications hook and `getTotalMentionCount()` both returned 0 whenever they were read, because the one live ping was read when the app reopened in that channel. switching accounts, server text channels and threads (only a DM), and the connection banner. The You bar drew Discord's "connecting" banner and this bar drops it. Re-enabling the plugin live only swaps the bar on the next render of the You bar; a restart always does. With the Notifications tab off there is no other way into Notifications. ICYMI has no tab, same as the old layout.

Gotchas for the next session: Valenced applies an update from the local repo on the next start ("pending reload"), so a test cycle is build, restart, restart. A plugin that throws during render gets disabled and stays disabled across updates until it is turned back on in Plugins. `Design.createStyles` cannot run at module load, only after init.

### 1.1.0, 2026-11-02, after review comments on 1.0.x

Code moves, same behavior unless named below:

- `js/index.ts` (895 lines) is now six files: `state.ts` (settings shape, found modules, settings hooks), `bar.tsx` (the docked bar, icons, styles, badges), `screens.tsx` (render rewriting, bar docking, fades), `navigation.ts` (tab switching), `settings.tsx` (the settings page), and a wiring-only `index.ts`. The bundler (rolldown + SWC, automatic JSX runtime) handles multiple files and `.tsx`; the `.tsx` files use JSX instead of `createElement`. One exception stays `createElement`: the screen rendered inside `ScreenWithTabs`, which must not go back through the patched JSX runtime.
- The bar background is `opaque(colors.BACKGROUND_BASE_LOWER)`: themes that give the token an alpha channel (wallpaper themes) let the channel list scroll through the docked bar. `opaque()` strips the alpha from `#rrggbbaa`, `#rgba`, `rgba()`, and `hsla()` strings and keeps the hue. Not verified on a transparent theme (none installed on the phone); the default theme is unchanged.
- New setting `fullScreenSettings`, default on: the Settings screen renders without the bar and without the reserved bottom space, and keeps Discord's close button (`editSettingsNavigator` returns the tree unedited). Off restores 1.0.x exactly. The toggle is live both ways, checked on the phone while sitting inside Settings. Scarlett's phone has it off; she prefers the bar there.
- Checked on the Pixel 9 (352.6): 1.1.0 loads with 0 errors, bar on Home, Settings full screen with the X going back to Home, the new toggle live in both directions, stored settings (labels off) survive the update.
- Not re-checked: Notifications and You flows (code paths unchanged), badges with real counts, a transparent theme.

Update-loop gotcha that cost an hour: the installed plugin is bound to the repo it was installed from, now the GitHub Pages repo (plugin details sheet > Repository), so the local `bun run serve` repo does not update it anymore, and "Check for updates" (Plugins > gear > Updates) is rate-limited after startup. What works: `bun run build no-you-bar`, zip `manifest.json` + `build/js/index.js` (`zip -j`), `adb push` the zip to `/sdcard/Download`, then on the phone Plugins > gear > Install from file. The install dialog shows old > new version and "reload to apply"; force-stop and relaunch once.

### 1.3.0, 2026-11-02, badge fix and avatar long press

- Badge bug (reported with the exact cause by a reviewer): `useBadge ??= found.badge ?? (() => ({}))` cached the no-op hook forever when `useNotificationsTabBadge.tsx` initialized after the bar's first render, and nothing re-rendered the bar when it arrived. Fix in three parts: `NotificationsBadge` captures its hook once per mounted instance (`useState` initializer, so React's hook order never changes while mounted); `TabButton` keys the badge on whether the module is there, so the arrival remounts it onto the real hook; `state.ts` has a tiny listener set (`foundModulesChanged` / `useFoundModules`) that start() bumps from the badge module callback and the bar subscribes to. Home's mentions badge was already live (store listener) and is unchanged.
- Long press on the You tab opens Discord's Account sheet (online status: Online / Idle / Do Not Disturb / Invisible, custom status, account switcher), like the stock You bar avatar. The sheet opener is `showYouAccountActionSheet` in `modules/main_tabs_v2/native/tabs/you/utils/showYouAccountActionSheet.tsx`, called with no arguments plus a soft haptic (`modules/haptics/HapticUtils.native.tsx` / `HapticFeedbackTypes.tsx`), same as stock (read from the 352.6 dump; the stock caller is an async long-press handler).
- The hard part: Discord initializes that util module only from the stock handlers this bar replaced, so `lookupModuleWithImportedPath` finds nothing and there is no public path-to-id map for uninitialized modules. The workaround in `sheetModule()`: the util is a lazy dependency of the already-initialized `you_bar` modules, so walk `getModuleDependencies` (from `@valenced/modules/metro`) of `YouBar.tsx` and its avatar/user submodules, `__r()` the few uninitialized dependency ids (capped at 12), and stop as soon as the path resolves. Confirmed on the phone: one long press initializes it and the sheet opens; later presses hit the initialized module directly.
- Checked on the Pixel 9 (352.6): 1.3.0 loads with 0 errors, long press on the You tab opens the Account sheet on the first try after a cold start, the home mentions badge shows live counts (a real "3" during testing). Not checked: the bell badge with a real notification count (needs an incoming notification), and the badge late-load path end to end (needs a cold start where the badge module loses the race; the remount logic is exercised by the same code path either way).

### 1.3.2, 2026-12-20, Discord 358.15 audit, custom theme opacity, and badge fixes

- Checked against the Hermes v98 bundle of Discord 358.15 Stable (`com.discord_358.15_-_Stable-358015.apkm`). All module paths (`YouBar.tsx`, `RootNavigationRef.native.tsx`, `useNotificationsTabBadge.tsx`, `showYouAccountActionSheet.tsx`, `Notifications.tsx`, `YouScreen.tsx`, `Settings.tsx`, icons, avatar, haptics) and internal matchers (`YouBarThemed`, `HeaderInner`, `LeftBackIconWithBadge`, `UnconnectedYouScreen`, `BackButton`, `YouBannerDecorations`, `you_tab_settings_button`, `SettingsNavigator`, `Overview`) are unchanged in 358.15.
- Custom theme transparency fix (`bar.tsx`): `Tokens.default.colors.BACKGROUND_BASE_LOWER` is a semantic color token object until `Design.createStyles` resolves it at render time, so calling `opaque()` inside `sheet()` was a no-op. `TabBar` now flattens the resolved `styles.bar` at render time, strips alpha channels (`#rrggbbaa`, `#rgba`, `rgba(...)`, `hsla(...)`, CSS 4 slash syntax), and falls back through `MOBILE_FLOATINGBAR_BACKGROUND`, `BACKGROUND_BASE_LOW`, and `BACKGROUND_BASE_LOWEST` if a theme sets the token to `transparent` or zero alpha.
- Bottom-bar indicator fixes (`bar.tsx`): `YouBarNotificationsButton` never mounts under NoYouBar, so `useNotificationsTabBadge.tsx` stayed uninitialized on cold start until Notifications was opened, and stock `YouBarNotificationsButton` also draws a red dot from `SavedMessagesStore.getOverdueMessageReminderCount()`. Added `useFluxStoreValue` backed by `@valenced/discord/flux`'s `getStore()` so cold-start store subscriptions never miss initialization. `NotificationsBadgeStore` now reads `NotificationCenterStore.localItems` (`INCOMING_FRIEND_REQUESTS`, `INCOMING_GAME_FRIEND_REQUESTS`, `MOBILE_NATIVE_UPDATE_AVAILABLE`) until `useNotificationsTabBadge.tsx` loads, and both live and fallback paths include `SavedMessagesStore.getOverdueMessageReminderCount()` for the red dot. `MentionsBadge` keeps numeric mention counts only from `GuildReadStateStore.getTotalMentionCount()` (no dot for non-mention unreads) with `getStore()` subscription.
- Typing indicator overlay strip investigated in 358.15: confirmed to be stock Discord's `ChatInputScrimGradient` (`modules/chat_input/native/ChatInputScrimGradient.tsx`) + `floatingInputBoxTyping` on wallpaper themes, not caused by NoYouBar. Left untouched to keep NoYouBar scoped to the tab bar.
- Not verified on a device in this session (no ADB device connected): custom wallpaper theme bar rendering, cold-start notification counts and overdue reminder dot on 358.15, and switching themes live.

### 1.3.3, 2026-12-20, cold-start race fix (issue #2) and render cleanup (issue #1)

- Cold-start race fix (`index.ts`, `state.ts`): moved all module subscriptions and screen patches (`fadeTabScreens`, `YouBar.tsx`, `Notifications.tsx`, `YouScreen.tsx`, `Settings.tsx`, `RootNavigationRef`, `useNotificationsTabBadge`, `ICON_PATHS`, `AVATAR_PATH`) from `start()` into `init()`. Previously `start()` waited behind async `jsonStorage` loading during `AppRegistry.runApplication`, so `YouBarThemed` could render its first frame before `memo(YouBarThemed).type` was swapped and stay stuck on the stock You bar until reload (issue #2). `start()` now only attaches `jsonStorage` via `setStorage()`, which notifies any already-mounted `useSettings()` hooks to switch from defaults to saved settings.
- Added `AVATAR_PATH` (`design/void/Avatar/native/Avatar.tsx`) subscription so the You tab switches to the user's avatar if `Avatar.tsx` initializes after the bar's first render.
- Render/store cleanup (`bar.tsx`, `state.ts`, `index.ts`): `useFluxStoreValue` now short-circuits via `Object.is` before calling `setValue` (reducing churn from noisy `UserStore` emits while scrolling), `useFoundModules` tracks a monotonic version to skip the unconditional double-render on mount, icon/avatar callbacks only bump when filling an uncached slot, and `TabButton` uses stable per-tab `onPress` handlers (issue #1).
- Verified in 1.3.2 on Scarlett's phone: custom theme bar opacity and mention pings work on Discord 358.15 Stable. Not yet re-verified on device for 1.3.3: cold-start timing with `init()` + `setStorage()` hydration.

### 1.4.0, 2026-12-20, 329.13 visual parity: smaller labels, animated icons, You avatar status/decoration, badge split, and top-right You header

- **Label typography (`bar.tsx`):** Discord 358.15 migrated to Mana typography (`text-xxs/medium` and `text-xxs/bold` no longer exist in `TextVariantsFlat`, so they fell back to 16px body text). Switched tab labels to `footnote/medium` (10dp, matching 329.13) and red badge counts to `footnote/semibold`.
- **Animated tab icons (`icons.tsx`, `state.ts`, `navigation.ts`):** Restored Discord's exact 329.13 animated dotLottie icons still shipped on `Design` in 358.15 (`Design.ServerTabLottie` for Home, `Design.NotificationsTabLottie` for Notifications, `Design.YouTabLottie` fallback when no custom avatar is set). Added 329.13's squish/tilt/wobble spring tap animation on the You tab avatar (`Animated.spring` with `useNativeDriver: true`, respecting `AccessibilityStore.useReducedMotion`) and a seamless 60deg spring turn + squish on the Settings gear icon. Added a timestamped tab-press pulse (`triggerTabAnimation` / `useTabPressEffect`) so animations play both on re-tapping an active tab and when a new tab screen mounts its `TabBar`.
- **You tab avatar & double-tap (`icons.tsx`, `bar.tsx`, `navigation.ts`):** Updated the You tab avatar to `size="xsmall"` (24dp), passed `avatarDecoration={user.avatarDecoration}`, subscribed to `SelfPresenceStore.getStatus()`, and enabled 358.15's native `autoStatusCutout={true}` so the bottom-right status dot cuts cleanly through both the avatar and any avatar decoration on any theme. Tapping the You tab while already on the You screen now opens Settings (matching 329.13).
- **Unread badges (`bar.tsx`):** Home tab now shows ONLY the 329.13 12dp `BACKGROUND_BRAND` purple unread dot at bottom-right (with native `ClipView` 18dp circular cutout, border fallback) for unread messages and mentions (`GuildReadStateStore.hasAnyUnread()` or `getTotalMentionCount() > 0`). Notifications tab shows the red numeric count combining local notifications (`useNotificationsTabBadge()` / `NotificationCenterItemsStore.localItems`, fixing the `NotificationCenterStore` name typo) plus unread mentions (`GuildReadStateStore.getTotalMentionCount()`), falling back to a red dot for overdue saved-message reminders.
- **You tab top-right header (`youHeader.tsx`, `screens.tsx`):** Replaced 358.15's bottom floating pill (`YouBannerDecorations`) with the classic 329.13 top-right row (`32dp` `CONTROL_OVERLAY_SECONDARY_BACKGROUND_DEFAULT` circles + `"Nitro"` pill with `30deg` diagonal shine stripes and `6dp` red cutout dots for Quests/Settings) positioned via `BackButton.props.paddingTop` inside `UserProfileFixedBackground` (already offset by `marginTop: overflowTop` and rendered above `ProfileFrameLayer (FRONT)` so profile frames never collide with or block the buttons), and trimmed the floating pill's extra bottom scroll padding. When the Settings bottom tab is enabled, Settings is omitted from the top-right row; when disabled, Settings appears alongside Quests, Shop, and Nitro.
- Ready for device verification on Discord 358.15 Stable.

### 1.4.1, 2026-12-20, polish from 1.4.0 side-by-side comparison

- **Home purple dot & Notifications red badge positions (`bar.tsx`):** Adjusted Home purple dot to `top: 11, left: 19` with centered `18dp` `ClipView` cutout (`x: 16, y: 8`) to match 329.13 pixel offsets. Moved the Notifications red count badge (`top: 9, left: 15`) and red dot (`top: 11, left: 17`) to the bottom-right of the bell icon with a native `ClipView` cutout (`size: 22` / `size: 14`).
- **Notifications bell animation timing (`state.ts`, `icons.tsx`, `bar.tsx`):** Fixed two interacting causes where tapping Notifications did not ring the bell until switching away: (1) fresh `NotificationsTabLottie` mounts now pass `autoPlay={true}` when `readRecentTabPress('notifications', selected)` is set so `LottieIcon`'s native `onAnimationLoaded` callback does not reset playback to frame 0; (2) `useTabPressEffect` now only fires live playback when `selected === true` so outgoing screens' inactive bell icons never start and freeze mid-animation.
- **Hide Nitro pill for Nitro subscribers (`youHeader.tsx`):** Checks `useHasPremiumSubscriptionToDisplay()` from `utils/PremiumUtils.tsx` (plus `UserStore.getCurrentUser()?.premiumType > 0` fallback), hiding the Nitro upsell pill on the You header for Nitro users while keeping it for non-Nitro users (matching 329.13).
- **Drop `BackButton` (X) on You screen (`screens.tsx`):** Fixed a regression in `1.4.0` where trimming `contentContainerStyle.paddingBottom` on `UnconnectedYouScreen`'s `ScrollView` returned early from `rewrite()` before recursing into the banner children to drop `BackButton`.

### 1.4.2, 2026-12-20, 329.13 slide-from-right transition for Settings when opened from You

- **Conditional Settings transition (`screens.tsx`):** When the Settings bottom tab is enabled (`tabEnabled('settings') === true`), Settings keeps the tab `fade` animation. When the Settings bottom tab is hidden (so Settings is opened from the You header gear button or a second tap on You), `fadeTabScreens` and `ScreenWithTabs` set `{ presentation: 'card', animation: 'slide_from_right' }` and render Settings full-screen so You slides left while Settings pushes in from the right (and pops back in reverse on Back).
- **Preserve You underneath Settings (`navigation.ts`):** When double-tapping You while the Settings tab is hidden, skip `scheduleCleanup('settings')` so the You screen remains directly underneath Settings in the root stack and Back slides cleanly back to You.

### 1.4.3, 2026-12-20, warm You header lazy Metro dependencies on cold start

- **Cold-start You header buttons (`youHeader.tsx`):** Because `YouTopRightHeader` replaces `YouBannerDecorations` before its body runs, Metro never executed the inline lazy requires inside `YouBannerDecorations.tsx` and `CollectiblesShopEntryButton.tsx` (`QuestsIcon`, `ShopIcon`, `NitroWheelIcon`, `useHasNewAdContent`, `QuestUtils.native`, etc.), leaving only `Settings` visible until opening Settings initialized those modules. Added `ensureYouHeaderModulesLoaded()` (using `getModuleDependencies` + `isModuleInitialized` + `__r`) and direct `Design[name]` lookup in `headerIcon()` so Quests, Shop, Nitro, badges, and press handlers appear immediately on the first visit to the You tab after cold start.

### 1.4.4, 2026-12-20, Discord Nitro client gradient themes and You profile custom themes

- **Nitro client gradient themes (`bar.tsx`, `state.ts`, `index.ts`):** Subscribed to `modules/client_themes/native/ClientThemesUtils.tsx` and called `useGradientValue(GradientPercentage.END)` inside `TabBarInner` (keyed by module readiness so Rules of Hooks remain invariant if the module initializes late). Whenever a Nitro preset or custom mobile gradient theme is active, the bottom tab bar renders its softened gradient end color instead of pure black `BACKGROUND_BASE_LOWER`, while still stripping alpha for custom Valenced wallpaper themes.
- **You tab profile custom theme (`screens.tsx`, `bar.tsx`):** Docked `<TabBar active="profile" profileTheme={...} />` via `YouDockedLayout` directly inside `UnconnectedYouScreen`'s `<ThemeContextProvider theme primaryColor secondaryColor>` (with defensive fallbacks if `UnconnectedYouScreen` or `ThemeContextProvider` isn't present). When the user's profile has custom `primaryColor` and `secondaryColor`, `TabBarInner` resolves `useUserProfileColors({ theme, primaryColor, secondaryColor })` from `modules/user_profile/hooks/native/useUserProfileColors.tsx` and paints the bar with `gradientSecondaryBackground` and `containerBorderColor` (matching 329.13) while inheriting the profile's light/dark theme contrast for icons and labels. Profiles without custom colors fall through cleanly to the active Nitro gradient theme or `BACKGROUND_BASE_LOWER`.

### 1.4.5, 2026-12-20, scroll You top-right header with banner

- **Non-sticky You header (`screens.tsx`):** `YouBannerDecorations` sits outside `UnconnectedYouScreen`'s `Animated.ScrollView` (because 358.15 pins it as a floating bottom pill), which kept our top-right header buttons sticky while scrolling the profile. `editYouInner` now captures `YouBannerDecorations`'s navigation props, places `YouTopRightHeader` into `BackButton`'s slot inside the `ScrollView` banner, and drops `YouBannerDecorations` (falling back to the old slot only if `BackButton` is absent), so Quests, Shop, Nitro, and Settings scroll up and off-screen smoothly with the banner just like 329.13.

### 1.4.6, 2026-12-20, exact 329.13 Home vs Notifications badge rules

- **Home tab (`bar.tsx`):** Reads server-only mentions via `GuildReadStateStore.getTotalMentionCount(true)` (`excludePrivate = true`, skipping the DM bucket) and unread non-mention server channels via `GuildReadStateStore.hasAnyUnread()`. Shows the red count badge at bottom-right when `serverMentions > 0`, falls back to the purple unread dot when `hasAnyUnread()` is true, and shows nothing when only regular DMs are unread.
- **Notifications tab (`bar.tsx`):** Removed `GuildReadStateStore` mention addition from `NotificationsIconLive` and `NotificationsIconStore`, so Notifications counts strictly `useNotificationsTabBadge()` / `NotificationCenterItemsStore.localItems` (friend requests, game friend requests, app updates) plus `MessageRequestStore.getMessageRequestsCount()` (pending DM/message requests) and overdue saved-message reminder dots, matching 329.13.
