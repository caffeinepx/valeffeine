# Status

Living list of plugins in this repo. Update this file in the same change that adds, renames, or removes one.

Last updated: 2026-12-20. NoYouBar 1.4.6: matched 329.13's exact Home vs Notifications badge logic (`Home` shows red count for server mentions via `getTotalMentionCount(true)` or purple dot for unread non-mention server channels via `hasAnyUnread()`, ignoring DMs; `Notifications` shows only friend requests / notification center items plus pending DM/message requests without adding server mentions or regular DMs). Chatbar Restore 2.3.6: fixed the active blue Send button getting clipped flat on the left/right edges, fixed `AutoHideCircleSlot` staying stuck collapsed when toggling `+` back on in `mlemception.chatbuttons`, and evened out icon spacing inside the input pill. Specs are in `docs/DEVELOPMENT.md`.

## Plugins

| Folder | Id | Version | Status | What it does |
| --- | --- | --- | --- | --- |
| `plugins/chatbar-restore` | `dev.caffeinepx.chatbar-restore` | 2.3.6 | shipped | Task 1. Restore the docked 329.13 chat bar (40dp round buttons + pill, full-width edit/reply bar, no scrim) with Nitro gradient theme, Material You Expressive, Chatbox Avatar, and Chat Buttons compatibility. |
| `plugins/no-you-bar` | `dev.caffeinepx.no-you-bar` | 1.4.6 | shipped | Task 2. Remove the You bar and restore the classic 329.13 bottom tabs, animated icons, Nitro gradient and You profile themes, avatar status/decoration, and top-right You header. |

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
