# state

kicktweaks: small, switchable kick.com tweaks in one tested userscript. background in [research.md](research.md), choices in [decisions.md](decisions.md).

## now

- phase 0 done (0.0.1, unreleased): core ported from xtweaks with `SEL`, `page()`, `onRoute`, `observe`; fixture `tests/fixtures/kick.html`; core suite (45 checks); live canary green on home, a live channel and a vod (2026-12-11, no bot check from kick for headless chromium); readme, contributing, issue templates, tests / release / canary workflows.
- phase 1 done (0.1.0): module `player` (vod position kept over kick's 1024 px reload, quality remembered across tabs, optional scroll volume); player suite (22 checks); checked on real kick.com (vod resizes both ways, paused + theatre, vod → vod navigation). volume memory, unmute and keys dropped, kick has them; automatic theatre deferred (see decisions.md).
- phase 2 done (0.2.0): vod resume as a switch in `player` (positions per vod in `player:positions`, the 200 newest kept); scroll volume moved onto kick's own slider (mute button + slider only, step 1 / 2 / 5 / 10 %); player suite (40 checks); checked on real kick.com (resume in a new tab, `?t=` wins, scroll at 1 % and 5 % keeps kick's slider and `volume` cookie in step, nothing over the video). the ad path is covered by the fixture only, no ad played in the live runs.
- 0.3.0: `desktopLayout` switch in `player` (on by default): kick's desktop layout down to 640 px, so no reload and the full control bar in half-screen windows; compact controls for a narrow player. player suite (50 checks), canary checks the layout at 960 px; checked on real kick.com in chrome (live stream at 1100 / 1000 / 960 / 800 / 680 px: no reload, all 9 buttons, chat input full width; reload at 600 px as intended).
- 0.4.0: module `sidebar` (on by default): kick's sidebar keeps the open / closed state you picked over its breakpoint resets and reloads (`sidebar:state`); the turbopack hook moved to the core (`onExports`). sidebar suite (12 checks), canary checks it at 1600 → 960 → 1600 px; checked on real kick.com (closed at 1600 stays closed at 1100 / 700 / 1600 and after a reload, open at 1100 stays open at 1050 / 1600 and after a reload).
- next: nothing planned; the scope is the player (decisions.md). ideas go to issues.
- greasy fork: listed as script 610401 (2026-12-11), code and additional info synced from `main`.
- open: greasy fork push webhook (maintainer); real-browser check of 0.1.0 and 0.3.0 next to 7tv and kick-enhancer, logged in (maintainer's browser).

## plan

every phase is one pr, ends with a version bump and a release (`release.yml`), and is only done when its checks pass in ci **and** the real-browser checklist passes on kick.com with 7tv and kick-enhancer installed.

### phase 0: bootstrap (0.0.x, no release)

1. github repo `13c37/kicktweaks` (public, mit, description and topics like xtweaks, "protect main" ruleset, greasy fork as homepage once listed).
2. copy from xtweaks and rename `xt` → `kt`: `build.js`, `src/core.js` (+ `SEL` table, `onRoute`, `observe`), `src/main.js`, `src/header.js` (`@match https://kick.com/*`, `@run-at document-start`), `.github/workflows/tests.yml` and `release.yml`, `tests/requirements.txt`, `.gitignore`, `LICENSE`.
3. `README.md` (install, usage, troubleshooting, changelog, credits, license), `CONTRIBUTING.md` (template + xtweaks' repo rules adapted), `GREASYFORK.md`.
4. `.github/ISSUE_TEMPLATE/`: bug report (browser, userscript manager, script version, other kick extensions, url, what kick changed) and feature request.
5. fixture: `tests/fixtures/kick.html`, one small client-routed stand-in for home, channel and vod pages, modelled on kick's markup from `research.md` (ids, `data-testid`, `aria-label`). phase 1 adds a local test clip and a stand-in for the ivs player api.
6. `tests/core/suite.py`: panel, switches, storage, theme, second copy, spa route changes, page errors.
7. `tests/canary.py` + `.github/workflows/canary.yml` (weekly + manual): opens real kick.com pages (home, a live channel, a vod) in headless chromium, reports every `SEL` entry that matches nothing. if kick blocks headless runners, it runs locally only and the workflow is dropped (decide in this phase).

### phase 1: player (0.1.0, first release)

module `player`:
- **keep playback on resize** (the reported bug). first reproduce it in the real browser: resize across kick's `lg` breakpoint (1024 px), snap the window, toggle fullscreen and theater, on a live stream and a vod; record whether `#injected-channel-player` / `video#video-player` are replaced or the ivs player reloads. then fix: if the node is remounted, save `currentTime`, quality, volume, muted and paused right before and restore them on the new player; if not, find what reloads it. a fixture check simulates the remount and fails without the fix.
- **remember quality**: pick the saved quality (or "highest") after load, ads and channel switches.
- **remember volume and unmute**: restore volume, start unmuted (browsers allow it after the first interaction on kick).
- **scroll to change volume** over the player (off by default).
- **automatic theater mode** (off by default).
- **keyboard**: `←` / `→` ±5 s on vods and the live dvr, `t` theater, `f` fullscreen if kick doesn't already bind them.

### phase 2: vod resume (0.2.0), done

a switch in `player`:
- resume a vod where you stopped, after closing the tab or coming back days later; positions saved per vod, oldest dropped past a limit.
- no seek near the start (< 30 s) or the end (< 60 s left); a `?t=` in the url wins.

### dropped (2026-12-11)

chat tweaks, page cleanup, live latency / catch-up and watched-vod marks: out of scope, see decisions.md.

### after each phase

- update this file, the readme table and changelog, `GREASYFORK.md`.
- watch the canary and issues; a kick change gets a fixture update first, then the fix.

## testing (all phases)

| layer | what | where |
|---|---|---|
| syntax and build | `node build.js --check`, `node --check kicktweaks.user.js` | ci |
| behaviour | one playwright suite per module on fixture pages, `GM_*` stand-ins, no kick traffic. a bug fix comes with a check that fails without it | ci |
| workflows | actionlint with shellcheck | ci |
| selectors | canary against real kick.com | weekly + manual |
| real browser | checklist per module: violentmonkey on helium (chromium) and firefox, with 7tv and kick-enhancer on, live channel + vod + home, logged in and out | before every release |

## needs the maintainer

- ok to create the public repo and push the first commit to `main` (phase 0).
- greasy fork: the push webhook on this repo (the listing exists); needs the account's webhook secret.
- real-browser checks before releases.
