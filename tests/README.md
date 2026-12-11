# tests

the test build of `kicktweaks.user.js` runs on a simulated kick.com in headless chromium: `tests/fixtures/kick.html` is served for every `https://kick.com/…` url and copies kick's markup and its client-side routing. the userscript manager's `GM_*` functions are stand-ins backed by `localStorage`. no real kick traffic.

```
pip install -r tests/requirements.txt
python -m playwright install chromium
node build.js --test
python tests/core/suite.py
```

`python tests/core/suite.py path/to/other.user.js` runs the checks against another build, e.g. the one on `main`, to see whether a check catches a bug.

covers:
- **core** (`tests/core`, with the test modules in `tests/core/module.js`): modules start with their defaults, a module that throws leaves the others running; page detection (home, channel, vod, clip, kick's own pages); `onRoute` on link clicks, `replaceState`, back / forward, not on query or hash changes; `observe` once per frame; every `SEL` entry matches the fixture on its pages; the settings panel (defaults, dependent fields, save, cleaning, refresh without reload, the reload toasts, switches stored and honoured after a reload, reset, esc, click outside, the shared `13c37:settings-open` event, kick's dark and light theme); a second copy of the script; the release build without test modules; page errors.

## live canary

```
node build.js --test
python tests/canary.py
```

opens the real kick.com (home, a live channel from the sidebar and one of its vods), read-only and logged out, and checks every `SEL` entry on its pages. exit 1 means kick changed its markup; exit 2 means kick showed a bot check. `.github/workflows/canary.yml` runs it weekly and opens an issue when it fails.
