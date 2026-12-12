# decisions

## decisions

- **a userscript, not a browser extension.** one file on greasy fork and github, works in violentmonkey, tampermonkey and scriptcat on chrome, firefox and edge; no store reviews, updates from the raw github url. an extension can come later from the same `src/` if a tweak ever needs extension-only apis.
- **same architecture as xtweaks.** core (module registry, per-module storage, one settings panel, toast, second-copy guard) plus one file per tweak in `src/modules/`, glued by a dependency-free `build.js`. copied from xtweaks and prefixed `kt-`; no shared library yet (two copies are cheaper than a package to version).
- **small switchable tweaks, each off-able.** every module has its own switch; risky ones (anything that touches the player's internals) default to off until they have survived a few kick updates.
- **scope: kick's player, nothing else** (2026-12-11; widened 2026-12-12 to the sidebar, see below). the point is smooth playback: vods and streams that don't reset, and vods that resume. chat tweaks, page cleanup, latency tools and watched-vod marks were on the first roadmap and are dropped; 7tv, nipahtv and kick-enhancer cover most of them.
- **no emotes, no mod tools, no ad blocking.** 7tv and nipahtv cover emotes and mod tools well; ad blocking belongs to ublock origin and would make the script a target for kick. kicktweaks must coexist with 7tv, nipahtv and kick-enhancer.
- **no settings kick already has.** chat font size, spacing, timestamps, leaderboard and the activity banner live in kick's own chat settings; we don't duplicate them.
- **selectors: ids, `data-testid`, `aria-label`, element names. never tailwind classes.** every selector lives in one `SEL` table in `src/core.js`, so a kick update is fixed in one place and the canary (see below) checks all of them.
- **spa-aware.** kick routes client-side; modules subscribe to the core's `onRoute` (history patch + `popstate`) and `observe` (one shared `MutationObserver`) instead of running once.
- **tests: fixtures modelled on kick's markup, plus a live canary.** playwright suites run the built script on fixture pages with `GM_*` stand-ins (like xtweaks). a separate scheduled `canary.yml` loads real kick.com pages and checks that every `SEL` entry still matches, so kick changes show up as a failing check before users report them.
- **player: keep kick's desktop layout instead of repairing after its reload** (0.3.0). the 1024 px reload can't be stopped from outside the player, but kick only reloads because it swaps layouts, so the switch moves kick's breakpoint (matchMedia, a copy of its 64rem css rules, its `breakPoints` object) down to 640 px. below that the phone layout and its reload stay, and the 0.1.0 vod position fix still covers them. the css is fetched with `GM_xmlhttpRequest` (kick's sheets have no cors) and cached per deploy url; only `@media` blocks are copied, so values like `max-width: 64rem` stay. a narrow player gets compact controls rather than kick's phone controls.
- **player: fix what kick gets wrong, leave what it has.** kick already remembers the volume (cookie), and has keys for seek, theatre, fullscreen and mute, so kicktweaks adds no volume memory, unmute or keyboard tweaks. the 1024 px reload is answered by restoring a vod's position, speed and pause on the reloaded stream (the `<video>` node survives, so nothing has to be swapped); live streams are never seeked. quality is remembered by copying kick's own `sessionStorage['stream_quality']` into new tabs, not by clicking its menu.
- **sidebar: its own module, through kick's store** (0.4.0). the maintainer asked for the page not to change when the window moves, so the sidebar's resets on resize count as in scope. it is a module of its own (`sidebar`), not a `player` switch, because it has nothing to do with the video. kick resets the sidebar from an effect on its breakpoint name, so moving breakpoints would change other layout code; instead the sidebar store's `useStore` is wrapped (core `onExports`, shared with the player's breakPoints) and only those resets (`updateSidebar(…, false)`) get the saved pick. clicking kick's button from outside would animate the sidebar open and shut on every crossing.
- **vod resume and scroll volume live in `player`.** resume is a switch, not a module: it shares the player's `<video>` tracking and the reload handling. positions are saved every 5 s, on pause, on leaving by a link and on closing the tab; not in the first 30 s, dropped in the last 60 s, the 200 newest kept, ads skipped, `?t=` wins. scroll volume drives kick's own slider with a pointer press on its track (kick keeps the volume in step that way) and only reacts over the mute button and slider, like youtube.
- **automatic theatre mode deferred.** theatre is a click away (`t`) and kick doesn't keep it; worth doing once there is a reliable way to tell kick's state apart from the button (its label doesn't change).
- **the test build has the test modules only.** `node build.js --test` builds core + `tests/core/module.js`; the module suites run against the release build `kicktweaks.user.js`, which is what users install.
- **greasy fork syncs from github.** one listing, synced from the raw url plus `GREASYFORK.md`, like xtweaks.

## rejected

- **a fork of an existing project**: nipahtv and kick-enhancer are extensions with their own scope (emotes / discovery cleanup) and build setups; kicktweaks covers what they don't and runs next to them.
- **replacing the ivs player** (custom player like kicktiny): huge surface, breaks with every kick player update.
- **watermark-free clip / vod downloads**: kick-enhancer already does it; maybe later as its own module if users ask.

## open

- name and greasy fork listing: `kicktweaks` is free on github under 13c37; check greasy fork before publishing.
