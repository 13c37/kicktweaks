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
