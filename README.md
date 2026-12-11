# kicktweaks

[![tests](https://github.com/13c37/kicktweaks/actions/workflows/tests.yml/badge.svg)](https://github.com/13c37/kicktweaks/actions/workflows/tests.yml)
[![license: mit](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

small tweaks for kick.com in one userscript, each with its own switch in one settings panel: player, chat and a cleaner page. built to work next to 7tv, nipahtv and kick enhancer, not to replace them.

what's planned next and in which order: [docs/state.md](docs/state.md).

| tweak | what it does |
|---|---|
| **player** | keeps a vod's position (and pause) when kick reloads the player because the window crossed 1024 px wide; new tabs start with the quality you picked last; optional: scroll over the player to change the volume |

| planned tweak | what it does |
|---|---|
| **chat** (0.2.0) | pause chat on hover, resizable width, chat on the left, keyword and mention highlights, chat over the fullscreen player |
| **clean page** (0.3.0) | hide gambling, recommended and similar channels, no autoplay on the front page, hide clutter |
| **live and vods** (0.4.0) | latency display and catch-up, resume vods where you left off, mark watched vods |

## install

1. install a userscript manager: [violentmonkey](https://violentmonkey.github.io/), [tampermonkey](https://www.tampermonkey.net/) or [scriptcat](https://docs.scriptcat.org/en/).
2. chrome / edge only: open `chrome://extensions` (or `edge://extensions`), open your manager's **details** and enable **allow user scripts** (on older versions: turn on **developer mode** instead). without this, manifest v3 browsers don't run userscripts.
3. install [`kicktweaks.user.js`](https://raw.githubusercontent.com/13c37/kicktweaks/main/kicktweaks.user.js), then reload kick.com. also as a github release, and on greasy fork once listed.

updates arrive automatically through your userscript manager.

## usage

settings: userscript manager menu on kick.com → **settings**. every tweak has a switch at the top of its section; switching one on or off takes effect after reloading kick. **save** applies right away, **reset to defaults** refills the form and still needs a save, and `esc` closes it. the panel follows kick's dark / light theme.

## troubleshooting

- **nothing happens**: the script isn't running. check that it is enabled for kick.com in the manager and, on chrome / edge, that **allow user scripts** is on (install step 2).
- **a tweak does nothing, the others work**: it may be switched off in the settings. a tweak that fails logs an error and leaves the others running.
- **something broke after a kick update**: kick changed its page. [open an issue](https://github.com/13c37/kicktweaks/issues/new/choose) with the url and your other kick extensions.
- **debug**: open devtools (`f12`) → console and filter for `[kicktweaks]`.

## changelog

### 0.1.0

- player: a vod no longer restarts from the beginning when the window crosses 1024 px wide (snapping, resizing, devtools); it keeps its position, speed and pause
- player: new tabs start with the quality you picked last (kick forgets it per tab)
- player: scroll over the player to change the volume (off by default)

### 0.0.1

- not released: the core (settings panel, one switch per tweak, page detection for kick's single-page navigation)

## credits

ideas and reported problems collected from the kick tweak scripts and extensions listed in [docs/research.md](docs/research.md). no code is copied from them.

## license

[mit](LICENSE)
