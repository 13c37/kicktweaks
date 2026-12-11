# research

what exists for kick.com, what users ask for, and what kick's page looks like. checked 2026-12-11; re-check before each phase.

## existing projects

| project | kind | state | what it does | takeaway |
|---|---|---|---|---|
| [nipahtv](https://github.com/Xzensi/NipahTV) | extension + userscript | active (dec 2026), 25 stars | emote menu, 7tv emotes, mod commands, message history | emotes and mod tools are covered. its open issues are our wishlist: automatic theater mode, resizable chat width, pause chat while scrolling, timestamps |
| [7tv](https://7tv.app) | extension | active | emotes, paints, chat | user runs it: must coexist |
| [sixem/kick-enhancer](https://github.com/sixem/kick-enhancer) (greasy fork 589209) | extension + userscript | active (oct 2026) | unhide viewer counts, uptime, hide discovery sections and gambling, hide front page autoplay, chat styling, chat stats, keep deleted messages, clip download | closest overlap. user runs it: must coexist, don't duplicate blindly |
| kickmods (firefox) | extension | jun 2026 | ±5 s buttons, auto theater, mod logs, client-side slow mode | auto theater asked for again |
| kicklab (firefox) | extension | jun 2026 | quality control, bandwidth saver, 3rd-party emotes, auto theater | quality lock is a recurring need |
| wesutil (firefox) | extension | oct 2026 | kick + twitch merged chat, dashboard theater | out of scope |
| [CxWatcher/Kick-Enhancer](https://github.com/CxWatcher/Kick-Enhancer) | userscript | stale (mar 2025) | chat overlay, auto 1080p, auto unmute | outdated: the needs (quality, unmute) are still open |
| [awe-Custom-BetterKick](https://github.com/awendorr/awe-Custom-BetterKick) | extension | jun 2026 | video filters, speed, adaptive catch-up, zoom | adaptive catch-up is the useful part |
| [jakubn11/kick-emotes](https://github.com/jakubn11/kick-emotes) (+ kick-fullscreen-chat, kick-quality-saver, kick-vod-resume, kick-chat-utils) | userscripts | active, safari-first | bttv/7tv/ffz emotes; separate scripts for quality, vod resume, fullscreen chat | proves demand for quality saver, vod resume, fullscreen chat, but split over many scripts and safari-only tested |
| kick left chat (greasy fork 550282) | userscript | apr 2026 | chat on the left | small, popular layout tweak |
| killing kick latency (575877), kick stream delay display (504074) | userscripts | 2025–2026 | latency display, catch-up button | latency is a real pain point |
| kick chat flusher legacy (476381) | userscript | abandoned | fullscreen chat overlay | fullscreen chat is unserved by a maintained script |

the gap: nobody ships **one maintained, tested, cross-browser userscript of small switchable tweaks** for kick, like twitch has with frankerfacez / bttv addons and youtube with improve youtube / youtube tweaks. everything is either emote-centric, extension-only, or a pile of single-purpose scripts.

## reported problems (kick itself)

- **changing the window size resets the stream / vod** (google ai overview, unverified source): a viewport resize, fullscreen toggle or window snap can remount the player and lose position, quality and volume. **not reproduced yet** (see state.md, phase 1).
- quality falls back to auto / low after reloads and channel switches (kick-quality-saver, kicklab, cx enhancer all fix it).
- player starts muted (cx enhancer auto unmute).
- live latency drifts; no catch-up (3 scripts).
- vods don't remember the position (kick-vod-resume).
- hidden viewer counts, gambling everywhere, autoplay on the front page, recommended channels in the sidebar (kick-enhancer).
- chat: no pause on hover/scroll, no width control, no left side, no fullscreen overlay (nipahtv issues, left chat, chat flusher).
- other: no theater mode by default (nipahtv issue, kickmods, kicklab).

## kick.com page (probed 2026-12-11, channel page, desktop, logged in)

- next.js app (`window.next`, no `__NEXT_DATA__`): client-side routing, so modules must follow url changes without a reload.
- player (checked live 2026-12-11, channel and vod pages alike): `div#injected-channel-player` › `div#injected-embedded-channel-player-video` › `div` › `video#video-player` (amazon ivs web player, `localStorage` keys `amazon_ivs_*`, `kick:player_device_id:v1`). channel pages also have a `<video-player>` custom element, but the `<video>` is not inside it: select `#video-player`, not `video-player video`. preroll ads play `static.kick.com/ads/…mp4` in the same `<video>`.
- stable hooks: `#channel-chatroom`, `#chatroom-messages` (messages are `[data-index]`), `#channel-content`, `#sidebar-wrapper`, `#mini-player-dock`, many `data-testid` (`sidebar-following-channel-n`, `sidebar-recommended-channel-n`, `channel-videos-tab`, `chatroom-messages`, `category-<name>`, …) and `aria-label` buttons (`Collapse chat`, `Collapse sidebar`, `Show active chatters`, `Expand leaderboard`).
- kick keeps chat settings in `localStorage['chatroom-user-preferences']` (font size, spacing, timestamps, leaderboard, banner): don't duplicate those settings.
- class names are tailwind utility soup: never select by class; use ids, `data-testid`, `aria-label`, element names.
