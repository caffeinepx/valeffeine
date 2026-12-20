# Status

Living list of plugins in this repo. Update this file in the same change that adds, renames, or removes one.

Last updated: 2026-12-20. NoYouBar 1.4.0: matched 329.13 tab label sizing (`footnote/medium`), restored animated `ServerTabLottie` / `NotificationsTabLottie` icons plus You avatar squish/wobble and Settings gear tap animations, added You tab status cutout dot + avatar decoration + second-tap-opens-Settings, moved mention red count badges to Notifications with a purple unread dot on Home, and moved You tab Quests/Shop/Nitro/Settings actions to the classic top-right header (profile-frame safe). Chatbar Restore 2.3.1: moved the 40dp Send circle onto `ChatInputSendButton`'s rendered output via `SendCircleContext` + `patchSendButton` so returning `null` collapses cleanly. Specs are in `docs/DEVELOPMENT.md`.

## Plugins

| Folder | Id | Version | Status | What it does |
| --- | --- | --- | --- | --- |
| `plugins/chatbar-restore` | `dev.caffeinepx.chatbar-restore` | 2.3.1 | shipped | Task 1. Restore the docked 329.13 chat bar (40dp round buttons + pill, no scrim) with Material You Expressive and Chatbox Avatar compatibility. |
| `plugins/no-you-bar` | `dev.caffeinepx.no-you-bar` | 1.4.0 | shipped | Task 2. Remove the You bar and restore the classic 329.13 bottom tabs, animated icons, avatar status/decoration, and top-right You header. |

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
