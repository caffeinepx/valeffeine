# Status

Living list of plugins in this repo. Update this file in the same change that adds, renames, or removes one.

Last updated: 2026-12-20. Chatbar Restore 2.3.0: fixed slot wrapping (`wrapTargetInSlot`) so plugins that inject siblings around `ChatInputActions` or `ChatInputSendButton` via `afterJSX` (like Chatbox Avatar in `before_actions`, `after_actions`, or `near_send` positions) render cleanly alongside the `+` or Send circle/squircle instead of being merged inside it. NoYouBar 1.3.3: moved patches into `init()` and reduced bar re-renders. Specs are in `docs/DEVELOPMENT.md`.

## Plugins

| Folder | Id | Version | Status | What it does |
| --- | --- | --- | --- | --- |
| `plugins/chatbar-restore` | `dev.caffeinepx.chatbar-restore` | 2.3.0 | shipped | Task 1. Restore the docked 329.13 chat bar (40dp round buttons + pill, no scrim) with Material You Expressive and Chatbox Avatar compatibility. |
| `plugins/no-you-bar` | `dev.caffeinepx.no-you-bar` | 1.3.3 | shipped | Task 2. Remove the You bar and bring back the old bottom tabs. |

## Themes

| Folder | Id | Version | Status | What it does |
| --- | --- | --- | --- | --- |
| | | | | |

## Decisions that already stick

- Repo is one Valenced plugin repository, published from `main` to `gh-pages` at `https://caffeinepx.github.io/valeffeine` after the first versioned release.
- Ids look like `dev.caffeinepx.<kebab-name>`. Folder name matches the last segment.
- Author line: `Scarlett (https://github.com/caffeinepx "GitHub")`.
- JS entry is `js/index.ts` unless the plugin is native-only.
- Native Kotlin is opt-in per plugin (`src/main/kotlin` plus `dist.android`). Most plugins should stay JS-only.
- Shared code between plugins is a library plugin under `plugins/`, not a private package.
- Versions in manifests are the Valenced format (`1.2.0`, optional `-label` of `[a-z0-9]+`). Bump the manifest before expecting a publish.
