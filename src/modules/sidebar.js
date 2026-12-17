// ── sidebar: keeps kick's sidebar open or closed ───────────────────────────
// kick resets its left sidebar whenever the window crosses one of its breakpoints: open from 1280px, closed below,
// whatever you picked, because an effect calls updateSidebar(<default for the width>, false) on every breakpoint
// change. it also forgets your pick on reload. kick's sidebar store is a turbopack module (exports useStore and
// useSidebarContext): its useStore is wrapped so that those resets get the state you last picked with kick's own
// button (toggleSidebar), saved in `sidebar:state`. only on kick's desktop page; the phone layout has no sidebar.
defineModule({
  id: 'sidebar',
  sites: ['kick'],
  name: 'sidebar',
  hint: 'keeps kick\'s sidebar open or closed as you left it, also when the window is resized or kick is reloaded',
  defaults: {},
  fields: [],
  start() { keepSidebar(); },
});

function keepSidebar() {
  const KEY = 'sidebar:state';
  // the player's desktopLayout moves this query to 40rem, so it follows whichever layout kick shows
  const desktop = () => unsafeWindow.matchMedia('(min-width: 64rem)').matches;
  let saved = GM_getValue(KEY, null);
  let current = null;
  const made = new WeakMap();
  const once = (fn, make) => { if (!made.has(fn)) made.set(fn, make(fn)); return made.get(fn); };
  // stable replacements, so kick's effects don't run again for a new function
  const update = (fn) => function (state, animate) {
    if (animate === false && saved && desktop()) state = saved;
    return fn.apply(this, [state, ...[...arguments].slice(1)]);
  };
  const toggle = (fn) => function () {
    if (desktop() && (current === 'open' || current === 'closed')) {
      saved = current === 'open' ? 'closed' : 'open';
      GM_setValue(KEY, saved);
    }
    return fn.apply(this, arguments);
  };
  onExports((exp) => {
    if (!exp.has('useSidebarContext') || !exp.has('useStore')) return;
    exp.wrap('useStore', (useStore) => typeof useStore !== 'function' ? useStore : function (selector, ...rest) {
      return useStore.call(this, (state) => {
        current = state?.state ?? current;
        const value = typeof selector === 'function' ? selector(state) : state;
        if (value && value === state?.updateSidebar) return once(value, update);
        if (value && value === state?.toggleSidebar) return once(value, toggle);
        return value;
      }, ...rest);
    });
  });
}
