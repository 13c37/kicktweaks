# decisions

## decisions

- **a userscript, not a browser extension.** one file on greasy fork and github, works in violentmonkey, tampermonkey and scriptcat on chrome, firefox and edge; no store reviews, updates from the raw github url. an extension can come later from the same `src/` if a tweak ever needs extension-only apis.
- **same architecture as xtweaks.** core (module registry, per-module storage, one settings panel, toast, second-copy guard) plus one file per tweak in `src/modules/`, glued by a dependency-free `build.js`. copied from xtweaks and prefixed `kt-`; no shared library yet (two copies are cheaper than a package to version).
- **small switchable tweaks, each off-able.** every module has its own switch; risky ones (anything that touches the player's internals) default to off until they have survived a few kick updates.
- **no emotes, no mod tools, no ad blocking.** 7tv and nipahtv cover emotes and mod tools well; ad blocking belongs to ublock origin and would make the script a target for kick. kicktweaks must coexist with 7tv, nipahtv and kick-enhancer.
- **no settings kick already has.** chat font size, spacing, timestamps, leaderboard and the activity banner live in kick's own chat settings; we don't duplicate them.
- **selectors: ids, `data-testid`, `aria-label`, element names. never tailwind classes.** every selector lives in one `SEL` table in `src/core.js`, so a kick update is fixed in one place and the canary (see below) checks all of them.
- **spa-aware.** kick routes client-side; modules subscribe to the core's `onRoute` (history patch + `popstate`) and `observe` (one shared `MutationObserver`) instead of running once.
- **tests: fixtures modelled on kick's markup, plus a live canary.** playwright suites run the built script on fixture pages with `GM_*` stand-ins (like xtweaks). a separate scheduled `canary.yml` loads real kick.com pages and checks that every `SEL` entry still matches, so kick changes show up as a failing check before users report them.
- **greasy fork syncs from github.** one listing, synced from the raw url plus `GREASYFORK.md`, like xtweaks.

## rejected

- **a fork of an existing project**: nipahtv and kick-enhancer are extensions with their own scope (emotes / discovery cleanup) and build setups; kicktweaks covers what they don't and runs next to them.
- **replacing the ivs player** (custom player like kicktiny): huge surface, breaks with every kick player update.
- **watermark-free clip / vod downloads**: kick-enhancer already does it; maybe later as its own module if users ask.

## open

- the resize reset: root cause not known yet (react remount on a breakpoint change, or the ivs player re-initialising on fullscreen). decides whether the fix is "keep the player node" or "restore position, quality and volume after a remount".
- name and greasy fork listing: `kicktweaks` is free on github under 13c37; check greasy fork before publishing.
