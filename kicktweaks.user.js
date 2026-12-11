// ==UserScript==
// @name         kicktweaks
// @namespace    https://github.com/13c37/kicktweaks
// @version      0.2.0
// @description  Small tweaks for kick.com in one script, each with its own switch: player, chat and a cleaner page. Works next to 7TV, NipahTV and Kick Enhancer.
// @author       13c37
// @license      MIT
// @homepageURL  https://github.com/13c37/kicktweaks
// @supportURL   https://github.com/13c37/kicktweaks/issues
// @downloadURL  https://raw.githubusercontent.com/13c37/kicktweaks/main/kicktweaks.user.js
// @updateURL    https://raw.githubusercontent.com/13c37/kicktweaks/main/kicktweaks.user.js
// @match        https://kick.com/*
// @exclude      https://kick.com/dashboard*
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @sandbox      JavaScript
// @inject-into  page
// @run-at       document-start
// @noframes
// ==/UserScript==

// built from src/ by build.js, edit the sources there

(() => {
  'use strict';

  // ── core: modules, settings, settings panel, toast ─────────────────────────
  // every tweak is a module (src/modules/*.js) that registers itself with defineModule().
  // the core loads each module's settings, starts the switched-on ones (each on its own, so one
  // broken module can't take the others down) and builds one settings panel for all of them.

  // a second copy (installed twice, or in two managers) would run every tweak twice
  // (a flag on the page's window: at document-start there is no <html> element yet)
  if (unsafeWindow.kicktweaksLoaded) return;
  unsafeWindow.kicktweaksLoaded = true;

  const LOG = '[kicktweaks]';

  /**
   * @typedef {object} Module
   * @property {string} id         storage key and css prefix (`kt-<id>-…`), never renamed
   * @property {string} name       switch label in the panel
   * @property {string} [hint]     one line under the switch
   * @property {object} defaults   the module's settings
   * @property {Array} fields      [[section, [[key, label, control, hint?]]]]; control: 'switch' | 'text' | 'text:<placeholder>' | [[value, text]]
   * @property {(settings: object) => void} [load]   fixes stored values after loading (e.g. a removed preset)
   * @property {(key: string, value: any) => any} [clean]  cleans a form value before it is saved
   * @property {(inputs: object) => void} [sync]     enables / disables fields that depend on others
   * @property {(settings: object) => ({ refresh?: () => void } | void)} start  runs once, if switched on; without
   *   refresh, changed settings apply after reloading kick
   */
  /** @type {Module[]} */
  const MODULES = [];
  const defineModule = (mod) => MODULES.push(mod);

  const enabled = GM_getValue('modules', {});
  const isOn = (mod) => enabled[mod.id] !== false;
  const store = {};
  const running = {};

  function h(tag, props, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...children.filter(Boolean));
    return el;
  }

  // kick is dark unless <html> has the `light` class; the body colour is the fallback for anything else
  function isDark() {
    const root = document.documentElement.classList;
    if (root.contains('light')) return false;
    if (root.contains('dark')) return true;
    const [r, g, b, a = 1] = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    return r === undefined || a === 0 || r + g + b < 384;
  }

  let toastTimer;
  function toast(text) {
    let el = document.querySelector('.kt-toast');
    if (!el) document.body.append((el = h('div', { className: 'kt-toast', role: 'status' })));
    el.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), 2500);
  }

  // ── kick: selectors, pages, route changes, dom changes ────────────────────
  // every selector the script relies on lives here, so a kick update is fixed in one place.
  // `on` lists the pages where it must match; tests/canary.py checks them against the real kick.com.
  // rules: ids, data-testid, aria-label and element names only. kick's class names are tailwind
  // utilities that change with every redesign.
  const SEL = {
    player: { css: '#injected-channel-player', on: ['channel', 'vod'] },
    video: { css: 'video#video-player', on: ['channel', 'vod'] },
    chat: { css: '#channel-chatroom', on: ['channel'] },
    chatMessages: { css: '#chatroom-messages', on: ['channel'] },
    channelContent: { css: '#channel-content', on: ['channel'] },
    sidebar: { css: '#sidebar-wrapper', on: ['home', 'channel'] },
    sidebarFollowing: { css: '[data-testid^="sidebar-following-channel-"]', on: [] },
    sidebarRecommended: { css: '[data-testid^="sidebar-recommended-channel-"]', on: ['home', 'channel'] },
    collapseChat: { css: 'button[aria-label="Collapse chat"]', on: ['channel'] },
    // the player's controls only render while the mouse is over the player, so no page has them on load
    muteButton: { css: '#injected-channel-player button[aria-label^="Mute"], #injected-channel-player button[aria-label^="Unmute"]', on: [] },
    volumeSlider: { css: '#injected-channel-player [role="slider"][aria-label="Volume"]', on: [] },
  };
  const $ = (key, root = document) => root.querySelector(SEL[key].css);
  const $$ = (key, root = document) => [...root.querySelectorAll(SEL[key].css)];

  // first path segments that are kick pages, not channels
  const RESERVED = new Set(['browse', 'category', 'categories', 'following', 'search', 'dashboard', 'settings', 'subscriptions',
    'drops', 'events', 'kicks', 'terms-of-service', 'privacy-policy', 'community-guidelines', 'popout', 'clips', 'video', 'signup', 'login']);

  /** 'home' | 'channel' | 'vod' | 'clip' | 'other', with the channel slug where there is one */
  function page(url = location.href) {
    const parts = new URL(url, location.href).pathname.split('/').filter(Boolean);
    if (!parts.length) return { type: 'home' };
    const slug = parts[0].toLowerCase();
    if (RESERVED.has(slug)) return { type: 'other' };
    if (parts.length === 1) return { type: 'channel', slug };
    if (parts[1] === 'videos' && parts[2]) return { type: 'vod', slug, id: parts[2] };
    if (parts[1] === 'clips' && parts[2]) return { type: 'clip', slug, id: parts[2] };
    return { type: 'other', slug };
  }

  // kick is a next.js app: it changes pages with history.pushState, without a reload.
  // onRoute(fn) calls fn(page()) now and after every change of the path.
  const routeListeners = [];
  let lastPath = location.pathname;
  function onRoute(fn) {
    routeListeners.push(fn);
    try { fn(page()); } catch (err) { console.error(LOG, err); }
  }
  function routeChanged() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    const info = page();
    for (const fn of routeListeners) {
      try { fn(info); } catch (err) { console.error(LOG, err); }
    }
  }
  for (const name of ['pushState', 'replaceState']) {
    const history = unsafeWindow.history;
    const original = history[name];
    history[name] = function (...args) {
      const result = original.apply(this, args);
      routeChanged();
      return result;
    };
  }
  unsafeWindow.addEventListener('popstate', routeChanged);

  // one MutationObserver for every module: observe(fn) calls fn() at most once per frame after the dom changed
  const domListeners = [];
  let domQueued = false;
  const domObserver = new MutationObserver(() => {
    if (domQueued) return;
    domQueued = true;
    requestAnimationFrame(() => {
      domQueued = false;
      for (const fn of domListeners) {
        try { fn(); } catch (err) { console.error(LOG, err); }
      }
    });
  });
  function observe(fn) {
    domListeners.push(fn);
    if (domListeners.length === 1) domObserver.observe(document, { childList: true, subtree: true });
    fn();
  }

  function startModules() {
    for (const mod of MODULES) {
      store[mod.id] = { ...mod.defaults, ...GM_getValue(mod.id, {}) };
      try {
        mod.load?.(store[mod.id]);
        if (isOn(mod)) running[mod.id] = mod.start(store[mod.id]) || {};
      } catch (err) {
        console.error(LOG, `${mod.id} failed to start`, err);
      }
    }
  }

  // ── settings panel ───────────────────────────────────────────────────────
  // shared with the author's other userscripts (xtweaks, xembed, xsave, twOpenOriginalImage): opening one settings
  // panel closes the others. the name is a contract between all of them.
  const PANEL_EVENT = '13c37:settings-open';
  let announcing = false;

  function openSettings() {
    if (document.querySelector('.kt-overlay')) return;
    announcing = true;
    document.dispatchEvent(new CustomEvent(PANEL_EVENT));
    announcing = false;

    /** inputs[module id] = { '': module switch, [key]: field } */
    const inputs = {};
    const control = (id, key, kind) => {
      const input = kind === 'switch' ? h('input', { type: 'checkbox', role: 'switch', className: 'kt-switch' })
        : typeof kind === 'string' ? h('input', { type: 'text', spellcheck: false, placeholder: kind.slice(5) })
        : h('select', {}, ...kind.map(([value, text]) => h('option', { value, textContent: text })));
      input.dataset.key = key ? `${id}.${key}` : id;
      (inputs[id] ||= {})[key] = input;
      return input;
    };
    const row = (input, label, hint, className = 'kt-row') =>
      h('label', { className }, h('span', { textContent: label }, hint && h('small', { textContent: hint })), input);
    const section = (mod) => h('section', { className: 'kt-module' },
      row(control(mod.id, '', 'switch'), mod.name, mod.hint, 'kt-row kt-head'),
      ...mod.fields.map(([title, rows]) => h('div', { className: 'kt-fields' },
        h('h3', { textContent: title }),
        ...rows.map(([key, label, kind, hint]) => row(control(mod.id, key, kind), label, hint)))));

    const value = (input) => (input.type === 'checkbox' ? input.checked : input.value);
    const sync = () => {
      for (const mod of MODULES) {
        const { '': on, ...fields } = inputs[mod.id];
        for (const input of Object.values(fields)) input.disabled = !on.checked;
        if (on.checked) mod.sync?.(fields);
      }
    };
    const fill = (values, modules) => {
      for (const mod of MODULES) {
        for (const [key, input] of Object.entries(inputs[mod.id])) {
          input[input.type === 'checkbox' ? 'checked' : 'value'] = key ? values(mod)[key] : modules(mod);
        }
      }
      sync();
    };
    const close = () => {
      overlay.remove();
      theme.disconnect();
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener(PANEL_EVENT, onOtherPanel);
    };
    const onOtherPanel = () => announcing || close();
    const save = () => {
      let reload = false;
      let apply = false;
      for (const mod of MODULES) {
        const { '': on, ...fields } = inputs[mod.id];
        const settings = store[mod.id];
        const before = JSON.stringify(settings);
        for (const [key, input] of Object.entries(fields)) settings[key] = mod.clean ? mod.clean(key, value(input)) : value(input);
        GM_setValue(mod.id, { ...settings });
        if (on.checked !== isOn(mod)) reload = true;
        enabled[mod.id] = on.checked;
        if (running[mod.id]?.refresh) running[mod.id].refresh();
        else if (running[mod.id] && JSON.stringify(settings) !== before) apply = true;
      }
      GM_setValue('modules', { ...enabled });
      close();
      if (reload) toast('Reload kick to switch tweaks on or off');
      else if (apply) toast('Reload kick to apply the changes');
    };
    const onKey = (e) => e.key === 'Escape' && (e.stopPropagation(), close());
    const button = (textContent, className, onclick) => h('button', { type: 'button', textContent, className, onclick });

    const overlay = h('div', { className: 'kt-overlay', onclick: (e) => { if (e.target === overlay) close(); } },
      h('div', { className: `kt-panel${isDark() ? ' kt-dark' : ''}`, role: 'dialog', ariaLabel: 'kicktweaks settings' },
        h('header', {},
          h('h2', { textContent: 'kicktweaks' }),
          h('span', { textContent: `v${GM_info.script.version}` }),
          button('×', 'kt-x', close)),
        h('main', {}, ...(MODULES.length ? MODULES.map(section) : [h('p', { className: 'kt-empty', textContent: 'no tweaks yet' })])),
        h('footer', {},
          button('reset to defaults', 'kt-link', () => fill((mod) => mod.defaults, () => true)),
          h('a', { href: 'https://github.com/13c37/kicktweaks', target: '_blank', rel: 'noopener', textContent: 'github', className: 'kt-link' }),
          button('save', 'kt-primary', save),
          button('close', 'kt-secondary', close))));
    // follow kick's theme while the panel is open: kick switches the class on <html>
    const theme = new MutationObserver(() => overlay.firstChild.classList.toggle('kt-dark', isDark()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    theme.observe(document.body, { attributes: true, attributeFilter: ['style'] });
    overlay.addEventListener('change', sync);
    fill((mod) => store[mod.id], isOn);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener(PANEL_EVENT, onOtherPanel);
    document.body.append(overlay);
  }

  const CORE_CSS = `
    .kt-toast { position: fixed; left: 50%; bottom: 32px; transform: translateX(-50%); z-index: 2147483647; pointer-events: none;
      padding: 12px 16px; border-radius: 4px; background: #53fc18; color: #000; font-weight: 600;
      font: 15px/20px var(--font-sans, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif);
      box-shadow: 0 4px 16px rgba(0, 0, 0, .4); animation: kt-in .15s ease-out; }
    @keyframes kt-in { from { opacity: 0; transform: translate(-50%, 8px); } }
    .kt-overlay { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center; background: rgba(0, 0, 0, .6);
      font: 15px/1.35 var(--font-sans, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif); }
    .kt-panel { color-scheme: light; --bg: #fff; --fg: #0b0e0f; --muted: #5b6469; --line: #d5dadd; --accent: #2fa80b;
      position: relative; inset: auto; display: block; margin: 0; padding: 0; border: 0;
      box-sizing: border-box; width: min(560px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto;
      background: var(--bg); color: var(--fg); border-radius: 16px; box-shadow: 0 8px 28px rgba(0, 0, 0, .25); }
    .kt-panel.kt-dark { color-scheme: dark; --bg: #191b1f; --fg: #eff1f2; --muted: #8b9396; --line: #34383c; --accent: #53fc18; box-shadow: 0 0 0 1px #34383c, 0 8px 28px rgba(0, 0, 0, .5); }
    .kt-panel * { box-sizing: border-box; font: inherit; color: inherit; }
    .kt-panel header, .kt-panel footer { position: sticky; z-index: 1; display: flex; align-items: center; gap: 12px; padding: 14px 20px; background: var(--bg); }
    .kt-panel header { top: 0; border-bottom: 1px solid var(--line); }
    .kt-panel footer { bottom: 0; border-top: 1px solid var(--line); }
    .kt-panel h2 { margin: 0; font-size: 20px; font-weight: 800; }
    .kt-panel header span { color: var(--muted); font-size: 13px; }
    .kt-panel main { padding: 0 20px; }
    .kt-module { padding: 8px 0 12px; }
    .kt-empty { margin: 16px 0; color: var(--muted); }
    .kt-module + .kt-module { border-top: 1px solid var(--line); }
    .kt-head > span { font-size: 17px; font-weight: 800; }
    .kt-head small { font-weight: 400; }
    .kt-panel h3 { margin: 10px 0 2px; color: var(--muted); font-size: 13px; font-weight: 700; }
    .kt-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 8px 0; cursor: pointer; }
    .kt-row:has(:disabled) { opacity: .5; cursor: default; }
    .kt-fields:not(:has(:enabled)) h3 { opacity: .5; }
    .kt-row small { display: block; color: var(--muted); font-size: 13px; }
    .kt-row input[type="text"], .kt-row select { flex: none; width: 230px; padding: 8px 10px; border: 1px solid var(--line);
      border-radius: 6px; background: var(--bg); outline: none; }
    .kt-row input[type="text"]:focus, .kt-row select:focus { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
    .kt-switch { appearance: none; flex: none; position: relative; width: 44px; height: 24px; margin: 0; border-radius: 12px;
      background: var(--line); cursor: pointer; transition: background-color .2s; }
    .kt-switch::before { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%;
      background: #fff; transition: transform .2s; }
    .kt-switch:checked { background: var(--accent); }
    .kt-switch:checked::before { transform: translateX(20px); }
    .kt-panel button, .kt-link { border: 0; background: none; cursor: pointer; text-decoration: none; }
    .kt-link { color: var(--muted) !important; font-size: 14px; }
    .kt-link:hover { text-decoration: underline; }
    .kt-panel footer a { margin-right: auto; }
    .kt-x { margin-left: auto; font-size: 26px !important; line-height: 1 !important; padding: 0 4px; }
    .kt-primary, .kt-secondary { padding: 8px 20px; border-radius: 9999px; font-weight: 700 !important; }
    .kt-primary { background: var(--accent) !important; color: #000 !important; }
    .kt-secondary { border: 1px solid var(--line) !important; }
  `;

  // ── player: keeps kick's player where it was ───────────────────────────────
  // kick re-renders the player whenever its layout crosses the 1024px breakpoint (resizing or snapping the window,
  // opening devtools) and reloads the stream: a vod starts again from 0, a live stream drops to a low quality for a
  // moment (docs/research.md). kick keeps the quality only per tab (sessionStorage `stream_quality`).
  // kick doesn't resume vods (logged out, 2026-12-11); a link with ?t=<seconds> is its own way to start somewhere.
  // volume, mute, theatre (t), fullscreen (f) and seeking (arrows) are kick's own and left alone.
  defineModule({
    id: 'player',
    name: 'player',
    hint: 'fixes for kick\'s video player',
    defaults: { keepPosition: true, resume: true, quality: true, scrollVolume: false, volumeStep: '5' },
    fields: [
      ['playback', [
        ['keepPosition', 'keep the position when the layout changes', 'switch', 'kick restarts a vod from the beginning when the window crosses 1024px'],
        ['resume', 'continue vods where you stopped', 'switch', 'also after closing the tab; a link with ?t= wins'],
        ['quality', 'remember the quality in new tabs', 'switch', 'kick forgets it in every new tab'],
      ]],
      ['controls', [
        ['scrollVolume', 'scroll over the volume control to change the volume', 'switch', 'over kick\'s mute button and volume slider'],
        ['volumeStep', 'volume step per scroll', [['1', '1%'], ['2', '2%'], ['5', '5%'], ['10', '10%']]],
      ]],
    ],
    start(settings) {
      // every setting is read when it is needed, so saving the panel applies it without a reload
      const QUALITY = 'stream_quality';
      let quality = GM_getValue('player:quality', null);
      // before kick's player starts (document-start): a new tab gets the last quality picked in any tab
      if (settings.quality && quality !== null && sessionStorage.getItem(QUALITY) === null) sessionStorage.setItem(QUALITY, quality);
      const rememberQuality = () => {
        const current = sessionStorage.getItem(QUALITY);
        if (!settings.quality || current === null || current === quality) return;
        quality = current;
        GM_setValue('player:quality', quality);
      };
      unsafeWindow.addEventListener('pagehide', rememberQuality);

      // where the player was before kick reloaded it; restored once the reloaded stream has its metadata
      let last = null;
      let pending = null;
      let holdPause = 0;
      let video = null;
      const hooked = new WeakSet();

      // vod positions, saved per vod id: { id: [seconds, saved at] }; the oldest go past KEEP
      const KEEP = 200;
      let vod = null; // id of the vod on this page; kept, because onRoute runs once the url already shows the next page
      let resumed = false; // this page's vod was resumed, or had nothing to resume
      let saved = 0;
      const isAd = (v) => /\/ads\//.test(v.currentSrc);
      // a late event of a <video> from the page before must not take this page's resume
      const current = (v) => v === video && v.isConnected;
      const savePosition = (v, now) => {
        if (!settings.resume || !resumed || !vod || pending || !current(v) || isAd(v) || v.readyState < 1) return;
        if (!now && Date.now() - saved < 5000) return;
        saved = Date.now();
        const positions = GM_getValue('player:positions', {});
        // the start and the end aren't worth resuming; a vod of a stream still running keeps growing, so its end moves
        if (v.currentTime < 30 || v.duration - v.currentTime < 60) delete positions[vod];
        else positions[vod] = [Math.floor(v.currentTime), Date.now()];
        const ids = Object.keys(positions);
        if (ids.length > KEEP) ids.sort((a, b) => positions[a][1] - positions[b][1]).slice(0, ids.length - KEEP).forEach((id) => delete positions[id]);
        GM_setValue('player:positions', positions);
      };
      const resume = (v) => {
        if (resumed || pending || !vod || !current(v)) return;
        if (!settings.resume || new URLSearchParams(location.search).has('t')) { resumed = true; return; }
        const position = GM_getValue('player:positions', {})[vod];
        if (!position) { resumed = true; return; }
        // a preroll ad plays in the same <video> first; the vod comes with the next metadata
        if (isAd(v) || !(v.duration > position[0] + 10)) return;
        resumed = true;
        if (Math.abs(v.currentTime - position[0]) > 10) v.currentTime = position[0];
      };
      const remember = (v) => {
        // only the page's current <video>: a removed one keeps playing for a moment, then the browser pauses it
        if (v !== video || !v.isConnected || pending || v.readyState < 2 || v.currentTime < 1 || v.ended) return;
        last = { path: location.pathname, video: v, time: v.currentTime, duration: v.duration, paused: v.paused, rate: v.playbackRate };
      };
      const reloaded = () => {
        // same page, not just played to the end (then kick may start it over on purpose)
        if (!settings.keepPosition || !last || last.path !== location.pathname || last.duration - last.time < 5) return;
        pending = last;
      };
      const restore = (v) => {
        if (!pending) return;
        const before = pending;
        pending = null;
        if (page().type === 'vod' && Math.abs(v.currentTime - before.time) > 1) v.currentTime = before.time;
        if (v.playbackRate !== before.rate) v.playbackRate = before.rate;
        if (before.paused) {
          // kick plays the reloaded stream, sometimes more than once; a play by the user starts with a click or a key
          holdPause = Date.now() + 10000;
          v.pause();
        }
      };
      const hook = (v) => {
        hooked.add(v);
        v.addEventListener('timeupdate', () => { remember(v); rememberQuality(); savePosition(v); });
        v.addEventListener('pause', () => { remember(v); savePosition(v, true); });
        v.addEventListener('seeked', () => remember(v));
        v.addEventListener('emptied', reloaded);
        // after kick's own start-up code, which plays from 0
        v.addEventListener('loadedmetadata', () => setTimeout(() => { restore(v); resume(v); }));
        v.addEventListener('play', () => { if (Date.now() < holdPause) v.pause(); });
      };
      for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, (e) => { if (e.isTrusted) holdPause = 0; }, true);
      unsafeWindow.addEventListener('pagehide', () => { if (video) savePosition(video, true); });
      onRoute(() => {
        // leaving a vod by a link: its position is saved before the next page starts
        if (video) savePosition(video, true);
        const p = page();
        vod = p.type === 'vod' ? p.id : null;
        last = null; pending = null; holdPause = 0; video = null; resumed = false; saved = 0;
      });
      observe(() => {
        const v = $('video');
        if (!v || v === video) return;
        // kick swapped the whole <video>: the old one is gone, the new one starts at 0
        if (last && last.video === video && !video?.isConnected) reloaded();
        video = v;
        if (!hooked.has(v)) hook(v);
        if (v.readyState >= 1) setTimeout(() => { restore(v); resume(v); });
      });

      // through kick's own slider (a pointer press on its track), so the slider, the player and kick's volume cookie agree;
      // setting video.volume directly leaves kick's slider and cookie behind
      document.addEventListener('wheel', (e) => {
        if (!settings.scrollVolume || e.deltaY === 0) return;
        const slider = $('volumeSlider');
        const mute = $('muteButton');
        const area = mute?.parentElement;
        if (!slider || !area?.contains(slider) || !area.contains(e.target)) return;
        e.preventDefault();
        const track = slider.parentElement.parentElement;
        const step = (Number(settings.volumeStep) || 5) * (e.deltaY < 0 ? 1 : -1);
        const volume = Math.min(100, Math.max(0, Number(slider.getAttribute('aria-valuenow')) + step));
        const box = track.getBoundingClientRect();
        const at = { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true,
          clientX: box.left + box.width * volume / 100, clientY: box.top + box.height / 2, button: 0 };
        track.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 }));
        track.dispatchEvent(new PointerEvent('pointerup', { ...at, buttons: 0 }));
      }, { passive: false, capture: true });

      return { refresh() {} };
    },
  });

  // ── start ────────────────────────────────────────────────────────────────
  GM_addStyle(CORE_CSS);
  GM_registerMenuCommand('settings', openSettings);
  startModules();
})();
