// ── player: keeps kick's player where it was ───────────────────────────────
// kick re-renders the player whenever its layout crosses the 1024px breakpoint (resizing or snapping the window,
// opening devtools) and reloads the stream: a vod starts again from 0, a live stream drops to a low quality for a
// moment (docs/research.md). kick keeps the quality only per tab (sessionStorage `stream_quality`).
// volume, mute, theatre (t), fullscreen (f) and seeking (arrows) are kick's own and left alone.
defineModule({
  id: 'player',
  name: 'player',
  hint: 'fixes for kick\'s video player',
  defaults: { keepPosition: true, quality: true, scrollVolume: false },
  fields: [
    ['playback', [
      ['keepPosition', 'keep the position when the layout changes', 'switch', 'kick restarts a vod from the beginning when the window crosses 1024px'],
      ['quality', 'remember the quality in new tabs', 'switch', 'kick forgets it in every new tab'],
    ]],
    ['controls', [
      ['scrollVolume', 'scroll over the player to change the volume', 'switch'],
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
      v.addEventListener('timeupdate', () => { remember(v); rememberQuality(); });
      v.addEventListener('pause', () => remember(v));
      v.addEventListener('seeked', () => remember(v));
      v.addEventListener('emptied', reloaded);
      // after kick's own start-up code, which plays from 0
      v.addEventListener('loadedmetadata', () => setTimeout(() => restore(v)));
      v.addEventListener('play', () => { if (Date.now() < holdPause) v.pause(); });
    };
    for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, (e) => { if (e.isTrusted) holdPause = 0; }, true);
    onRoute(() => { last = null; pending = null; holdPause = 0; video = null; });
    observe(() => {
      const v = $('video');
      if (!v || v === video) return;
      // kick swapped the whole <video>: the old one is gone, the new one starts at 0
      if (last && last.video === video && !video?.isConnected) reloaded();
      video = v;
      if (!hooked.has(v)) hook(v);
      if (v.readyState >= 1) setTimeout(() => restore(v));
    });

    document.addEventListener('wheel', (e) => {
      if (!settings.scrollVolume || !video || e.deltaY === 0 || !e.target.closest?.(SEL.player.css)) return;
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.05 : -0.05;
      const volume = Math.round(Math.min(1, Math.max(0, (video.muted ? 0 : video.volume) + step)) * 100) / 100;
      video.volume = volume;
      video.muted = volume === 0;
      toast(`Volume ${Math.round(volume * 100)}%`);
    }, { passive: false, capture: true });

    return { refresh() {} };
  },
});
