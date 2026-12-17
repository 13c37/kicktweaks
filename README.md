# kicktweaks

[![tests](https://github.com/13c37/kicktweaks/actions/workflows/tests.yml/badge.svg)](https://github.com/13c37/kicktweaks/actions/workflows/tests.yml)
[![greasy fork version](https://img.shields.io/greasyfork/v/610401?label=greasy%20fork)](https://greasyfork.org/en/scripts/610401-kicktweaks)
[![greasy fork installs](https://img.shields.io/greasyfork/dt/610401?label=installs)](https://greasyfork.org/en/scripts/610401-kicktweaks)
[![license: mit](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

a userscript that makes kick.com's player smoother: no more streams reloading and vods restarting when you resize or snap the window, the full desktop player in half-screen windows, and a sidebar that stays open or closed as you left it. every tweak has its own switch in one settings panel. works next to 7tv, nipahtv and kick enhancer.

| tweak | what it does |
|---|---|
| **player** | keeps kick's desktop layout down to 640 px wide, so a half-snapped window keeps all player buttons and the stream doesn't reload (kick switches to its phone layout below 1024 px); keeps a vod's position (and pause) when kick still reloads the player; a vod continues where you stopped, also after closing the tab (a link with `?t=` wins); new tabs start with the quality you picked last; scroll over the volume control to change the volume, in steps of 1, 2, 5 or 10 % |
| **sidebar** | keeps kick's left sidebar open or closed as you left it: kick opens or closes it by itself when the window crosses 1280 px, and forgets your choice on reload |

## install

1. install a userscript manager: [violentmonkey](https://violentmonkey.github.io/), [tampermonkey](https://www.tampermonkey.net/) or [scriptcat](https://docs.scriptcat.org/en/).
2. chrome / edge only: open `chrome://extensions` (or `edge://extensions`), open your manager's **details** and enable **allow user scripts** (on older versions: turn on **developer mode** instead). without this, manifest v3 browsers don't run userscripts.
3. install the script from **[greasy fork](https://greasyfork.org/en/scripts/610401-kicktweaks)** or from the [latest github release](https://github.com/13c37/kicktweaks/releases/latest/download/kicktweaks.user.js), then reload kick.com.

updates arrive automatically through your userscript manager.

## usage

settings: userscript manager menu on kick.com → **settings**. every tweak has a switch at the top of its section; switching one on or off takes effect after reloading kick. changes save as you make them, **reset to defaults** asks once more before it resets, and `esc` closes it. the panel follows kick's dark / light theme.

## troubleshooting

- **nothing happens**: the script isn't running. check that it is enabled for kick.com in the manager and, on chrome / edge, that **allow user scripts** is on (install step 2).
- **a tweak does nothing, the others work**: it may be switched off in the settings. a tweak that fails logs an error and leaves the others running.
- **something broke after a kick update**: kick changed its page. [open an issue](https://github.com/13c37/kicktweaks/issues/new/choose) with the url and your other kick extensions.
- **debug**: open devtools (`f12`) → console and filter for `[kicktweaks]`.

## changelog

### 0.4.2

- player and sidebar: work again after a kick update. half-screen windows kept the desktop player but the chat input shrank to a sliver, and the sidebar no longer stayed open or closed as you left it

### 0.4.1

- settings: changes save as you make them, without a save button; **reset to defaults** asks once more first. the panel matches the author's x.com scripts: the title links the repo, "maintained by 13c37" in the footer, 600 px wide, full screen on small windows, and `tab` stays inside it
- player: scroll volume (scroll over the mute button or volume slider) is now on by default

### 0.4.0

- sidebar (new): kick's left sidebar stays open or closed as you left it, also when the window is resized (kick opened it again from 1280 px wide and closed it below) and after reloading kick

### 0.3.1

- settings: the header says "by 13c37" with a link to the repo, and "reset to defaults" is red

### 0.3.0

- player: kick's desktop layout stays down to 640 px wide (kick switches to its phone layout below 1024 px). snapping or resizing the window no longer reloads the stream, and a half-screen window keeps all player buttons (clip, theatre, quality, …); a narrow player gets smaller buttons. switch: **keep the desktop layout in small windows**
- the script now asks to connect to `assets.kick.com`: it reads kick's stylesheets there for the layout switch (nothing is sent)

### 0.2.0

- player: vods continue where you stopped, also after closing the tab or days later (the last 200 vods; not in the first 30 s or the last minute; a link with `?t=` wins; ads are skipped)
- player: scroll volume now moves kick's own volume slider, so the slider and the volume kick remembers stay in step; it works over the mute button and the slider only, not the whole player, with a step of 1, 2, 5 or 10 % (5 % by default)
- settings: links in the panel are underlined on hover only, as intended (a css typo underlined them always)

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
