// ── player: keeps kick's player where it was ───────────────────────────────
// kick re-renders the player whenever its layout crosses the 1024px breakpoint (resizing or snapping the window,
// opening devtools) and reloads the stream: a vod starts again from 0, a live stream drops to a low quality for a
// moment (docs/research.md). kick keeps the quality only per tab (sessionStorage `stream_quality`).
// kick doesn't resume vods (logged out, 2026-12-11); a link with ?t=<seconds> is its own way to start somewhere.
// volume, mute, theatre (t), fullscreen (f) and seeking (arrows) are kick's own and left alone.
// the reload comes from kick's two layouts: desktop and phone, switched at 64rem (1024px) by matchMedia and by the same
// breakpoint in its css. each layout builds its own player, and the phone one hides clip, theatre and quality behind a
// tap. desktopLayout moves that breakpoint down to 40rem (640px), so a half-snapped window keeps the desktop page.
defineModule({
  id: 'player',
  name: 'player',
  hint: 'fixes for kick\'s video player',
  defaults: { desktopLayout: true, keepPosition: true, resume: true, quality: true, scrollVolume: false, volumeStep: '5' },
  fields: [
    ['playback', [
      ['desktopLayout', 'keep the desktop layout in small windows', 'switch', 'down to 640px: no reload and all player buttons when the window gets narrow; applies after reloading kick'],
      ['keepPosition', 'keep the position when the layout changes', 'switch', 'kick restarts a vod from the beginning when a resize reloads the player'],
      ['resume', 'continue vods where you stopped', 'switch', 'also after closing the tab; a link with ?t= wins'],
      ['quality', 'remember the quality in new tabs', 'switch', 'kick forgets it in every new tab'],
    ]],
    ['controls', [
      ['scrollVolume', 'scroll over the volume control to change the volume', 'switch', 'over kick\'s mute button and volume slider'],
      ['volumeStep', 'volume step per scroll', [['1', '1%'], ['2', '2%'], ['5', '5%'], ['10', '10%']]],
    ]],
  ],
  start(settings) {
    // every setting but desktopLayout is read when it is needed, so saving the panel applies it without a reload
    const layout = settings.desktopLayout;
    if (layout) keepDesktopLayout();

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

    return { refresh() { if (settings.desktopLayout !== layout) toast('reload kick to switch the layout'); } };
  },
});

// kick's desktop/phone breakpoint, in its js and its css, moved from 64rem down to 40rem. runs before kick's own code.
// js: kick asks matchMedia('(min-width: 64rem)') (and 'not all and …'), so it gets the 40rem answer and its change events.
// css: kick's stylesheets come from assets.kick.com without cors headers, so the page can't read their rules; they are
// fetched with GM_xmlhttpRequest, and only the 64rem @media blocks are copied, with 40rem and inside the same @layer, into
// one <style> after kick's sheets. copies are cached per stylesheet url; the urls change with every kick deploy.
// state: kick also keeps 'mobile|tablet|desktop' from a ResizeObserver and its breakPoints object (desktop: 1024), read
// by useIsMobile (the chat footer, for one). its bundles register through globalThis.TURBOPACK, so every module factory
// gets a look at its exports, and that object gets desktop: 640.
// controls: the desktop bar needs ~530px; next to chat the player gets narrower than that below ~950px, so a narrow
// player gets smaller buttons without the uptime clock and the clip label, and a very narrow one a dot for LIVE.
function keepDesktopLayout() {
  const DESKTOP = /\(min-width:\s*64rem\)/g;
  const LOW = '(min-width: 40rem)';
  const CACHE = 'player:layoutCss';
  const KEEP = 60;
  const matchMedia = unsafeWindow.matchMedia;
  unsafeWindow.matchMedia = function (query) { return matchMedia.call(this, String(query).replace(DESKTOP, LOW)); };
  lowerBreakPoints();

  const isDesktop = (media) => media.replace(DESKTOP, '') !== media;
  // the rules on the way to a 64rem @media block, so the copy keeps kick's layers and conditions
  const copy = (rules) => {
    let out = '';
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule && isDesktop(rule.media.mediaText)) {
        out += `@media ${rule.media.mediaText.replace(DESKTOP, LOW)}{${[...rule.cssRules].map((r) => r.cssText).join('')}}`;
        continue;
      }
      const inner = rule.cssRules ? copy(rule.cssRules) : '';
      if (!inner) continue;
      if (rule instanceof CSSLayerBlockRule && rule.name) out += `@layer ${rule.name}{${inner}}`;
      else if (rule instanceof CSSMediaRule) out += `@media ${rule.media.mediaText}{${inner}}`;
      else if (rule instanceof CSSSupportsRule) out += `@supports ${rule.conditionText}{${inner}}`;
      else if (rule instanceof CSSStyleRule) out += `${rule.selectorText}{${inner}}`;
    }
    return out;
  };

  const cache = GM_getValue(CACHE, {}); // { url: [css, used at] }
  const copies = {};
  const asked = new Set();
  const style = document.createElement('style');
  style.id = 'kt-player-layout';
  const sheets = () => [...document.querySelectorAll('link[rel="stylesheet"][href^="https://assets.kick.com/"]')];
  const render = () => {
    const css = sheets().map((link) => copies[link.href]).filter(Boolean).join('\n');
    if (style.textContent !== css) style.textContent = css;
    // after kick's sheets, also the ones next.js adds later: same layer, later wins, like kick's own order
    const parent = document.head || document.documentElement;
    if (parent && parent.lastElementChild !== style) parent.append(style);
  };
  const save = (url, css) => {
    cache[url] = [css, Date.now()];
    const urls = Object.keys(cache);
    if (urls.length > KEEP) urls.sort((a, b) => cache[a][1] - cache[b][1]).slice(0, urls.length - KEEP).forEach((u) => delete cache[u]);
    GM_setValue(CACHE, cache);
  };
  const load = (url) => {
    if (asked.has(url)) return;
    asked.add(url);
    if (cache[url]) { copies[url] = cache[url][0]; return; }
    GM_xmlhttpRequest({
      method: 'GET',
      url,
      onload: (r) => {
        if (r.status !== 200) return console.error(LOG, 'desktop layout: no stylesheet', r.status, url);
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(r.responseText);
        copies[url] = copy(sheet.cssRules);
        save(url, copies[url]);
        render();
      },
      onerror: () => console.error(LOG, 'desktop layout: no stylesheet', url),
    });
  };
  observe(() => {
    if (!document.documentElement) return;
    for (const link of sheets()) load(link.href);
    render();
  });
  compactControls();
}

// the bar: a left group (play, mute, clock, LIVE) and a right one (pip, clip, captions, theatre, fullscreen, quality)
const NARROW = 560;
const TINY = 340;
function compactControls() {
  const bar = (level) => {
    const player = `#injected-channel-player[data-kt-player-narrow${level ? `="${level}"` : ''}]`;
    const right = `${player} div:has(> [data-testid="video-player-pip"])`;
    const left = `${player} div:has(+ div > [data-testid="video-player-pip"])`;
    return { left, right, buttons: `${left} > button, ${left} > div > button, ${right} > button` };
  };
  const narrow = bar();
  const tiny = bar('tiny');
  GM_addStyle(`
    ${narrow.left}, ${narrow.right} { gap: 0 !important; }
    ${narrow.buttons} { min-width: 0 !important; width: 34px !important; padding-inline: 0 !important; }
    ${narrow.left} > span, ${narrow.right} > [data-testid="video-player-clip"] span { display: none !important; }
    ${tiny.buttons} { width: 28px !important; }
    ${tiny.left} > button:has(> svg) > span { display: none !important; }
  `);
  const sizes = new ResizeObserver((entries) => {
    for (const { target, contentRect: { width } } of entries) {
      const level = width >= NARROW || !width ? null : width < TINY ? 'tiny' : 'narrow';
      if (level) target.setAttribute('data-kt-player-narrow', level);
      else target.removeAttribute('data-kt-player-narrow');
    }
  });
  let watched;
  observe(() => {
    const player = $('player');
    if (player && player !== watched) { if (watched) sizes.unobserve(watched); sizes.observe((watched = player)); }
  });
}

// chunks push [script, id, factory, id, factory, …]: first onto an array, then onto the runtime's { push } that
// replaces it. a factory exports with ctx.s([name, kind, value, …]), and breakPoints is a plain object read on every
// resize, so changing it in place moves kick's viewport state too.
function lowerBreakPoints() {
  const exports = (list) => {
    const i = Array.isArray(list) ? list.indexOf('breakPoints') : -1;
    const points = i >= 0 && list[i + 2];
    if (points && points.desktop === 1024) points.desktop = 640;
  };
  const wrap = (factory) => function (ctx) {
    if (ctx && typeof ctx.s === 'function' && !Object.hasOwn(ctx, 's')) {
      const s = ctx.s;
      ctx.s = function (list) { exports(list); return s.apply(this, arguments); };
    }
    return factory.apply(this, arguments);
  };
  const patch = (chunk) => {
    if (Array.isArray(chunk)) for (let i = 1; i < chunk.length; i++) if (typeof chunk[i] === 'function') chunk[i] = wrap(chunk[i]);
    return chunk;
  };
  const hook = (target) => {
    if (!target || typeof target.push !== 'function' || target.__kt) return target;
    const push = target.push;
    Object.defineProperty(target, 'push', { configurable: true, writable: true, value(...chunks) { return push.apply(this, chunks.map(patch)); } });
    Object.defineProperty(target, '__kt', { value: true });
    if (Array.isArray(target)) target.forEach(patch);
    return target;
  };
  let current = hook(unsafeWindow.TURBOPACK);
  Object.defineProperty(unsafeWindow, 'TURBOPACK', { configurable: true, get: () => current, set: (v) => { current = hook(v); } });
}
