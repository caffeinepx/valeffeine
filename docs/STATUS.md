# Status

Living list of plugins in this repo. Update this file in the same change that adds, renames, or removes one.

Last updated: 2026-12-20. NoYouBar 1.4.4: restored Discord Nitro client gradient themes (`useGradientValue(GradientPercentage.END)`) on the bottom tab bar and custom You profile theme tinting (`useUserProfileColors` inside `UnconnectedYouScreen`'s `ThemeContextProvider`) so neither falls back to pure black. Chatbar Restore 2.3.2: restored Nitro client gradient theme coloring on the docked bar and preserved alpha on the input pill and round button fills so they blend cleanly over gradient themes. Specs are in `docs/DEVELOPMENT.md`.

## Plugins

| Folder | Id | Version | Status | What it does |
| --- | --- | --- | --- | --- |
| `plugins/chatbar-restore` | `dev.caffeinepx.chatbar-restore` | 2.3.2 | shipped | Task 1. Restore the docked 329.13 chat bar (40dp round buttons + pill, no scrim) with Nitro gradient theme, Material You Expressive, and Chatbox Avatar compatibility. |
| `plugins/no-you-bar` | `dev.caffeinepx.no-you-bar` | 1.4.4 | shipped | Task 2. Remove the You bar and restore the classic 329.13 bottom tabs, animated icons, Nitro gradient and You profile themes, avatar status/decoration, and top-right You header. |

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
