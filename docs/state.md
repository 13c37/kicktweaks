# state

kicktweaks: small, switchable kick.com tweaks in one tested userscript. background in [research.md](research.md), choices in [decisions.md](decisions.md).

## now

- phase 0 done (0.0.1, unreleased): core ported from xtweaks with `SEL`, `page()`, `onRoute`, `observe`; fixture `tests/fixtures/kick.html`; core suite (45 checks); live canary green on home, a live channel and a vod (2026-12-11, no bot check from kick for headless chromium); readme, contributing, issue templates, tests / release / canary workflows.
- phase 1 done (0.1.0): module `player` (vod position kept over kick's 1024 px reload, quality remembered across tabs, optional scroll volume); player suite (22 checks); checked on real kick.com (vod resizes both ways, paused + theatre, vod → vod navigation). volume memory, unmute and keys dropped, kick has them; automatic theatre deferred (see decisions.md).
- next: phase 2, chat.
- open: greasy fork listing and webhook (maintainer); real-browser check of 0.1.0 next to 7tv and kick-enhancer (maintainer's browser).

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

### phase 2: chat (0.2.0)

module `chat`:
- pause on hover (stop autoscroll while the mouse is over chat, with a "paused" marker; kick's `hoverSmoothMode` setting is the reference).
- chat width: drag handle, saved per browser.
- chat on the left.
- keyword and mention highlights, optional hide by keyword or user (client-side only).
- fullscreen chat overlay (transparent column over the video in fullscreen).

### phase 3: clean ui (0.3.0)

module `clean`, every item its own switch:
- hide gambling categories and streams (slots & casino, …) in sidebar, browse and front page.
- hide recommended / similar channels in the sidebar.
- no autoplay on the front page.
- hide clutter: drops / kicks prompts, claim reward popups.
- only what kick-enhancer is not doing better: compare with it before building each item and skip duplicates.

### phase 4: live and vod extras (0.4.0)

module `live`: latency display next to the viewer count, catch-up button, optional auto catch-up (speed 1.1× until within n seconds).
module `vod`: resume vods where you stopped, mark watched vods in the videos tab.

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
- greasy fork: create the listing (sync url `https://raw.githubusercontent.com/13c37/kicktweaks/main/kicktweaks.user.js`, additional info from `GREASYFORK.md`) and the push webhook; needs the account.
- real-browser checks before releases.
