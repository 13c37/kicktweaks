# contributing

userscript with small tweaks for kick.com, one switch each, in one settings panel; usage and changelog in [README.md](README.md), why things are the way they are in [docs/decisions.md](docs/decisions.md), what's done and what's next in [docs/state.md](docs/state.md), what kick looks like and what other tools do in [docs/research.md](docs/research.md).

## git and prs

- work on a branch, open a pr, squash-merge it once ci is green (title = pr title), then delete the branch.
- ci (`.github/workflows/tests.yml`) checks that `kicktweaks.user.js` is what `src/` builds, runs `node --check` and every playwright suite on every pr, plus actionlint on the workflows.
- pin actions to a commit sha with the version as a comment (`uses: actions/checkout@<sha> # v7.0.1`).
- lasting decisions go into this file or `docs/` in the same pr that makes them.

## writing style: lowercase only

everything written in this repo is lowercase: commit messages, pr titles and bodies, issue and review comments, readmes and other docs, headings.
- this includes names and acronyms: kick, twitch, github, ci, pr, vod.
- keep the original case only where changing it would break something: code, identifiers, file names and paths, commands, env vars, urls, ui strings the script shows (`Reload kick to apply the changes`), and anything inside `backticks` or code blocks.
- commits: conventional commits, lowercase subject, e.g. `fix(player): restore volume after an ad`. the scope is the module id or `core`.

## repo-specific rules

### build

- edit `src/`, never `kicktweaks.user.js`: `node build.js` writes it by plain concatenation (header, then core, modules and start inside one function). no dependencies, no bundler.
- commit the built `kicktweaks.user.js` with its sources: userscript managers install and update from the raw github url.
- module order in the settings panel is the `MODULES` list in `build.js`.
- `node build.js --test` also writes `tests/.build/kicktweaks.test.user.js` (gitignored): the core with the test modules from `tests/core/module.js` instead of the real ones; never ship those. module suites (`tests/<id>/suite.py`) run against the release build.

### modules

- one tweak = one file `src/modules/<id>.js` that calls `defineModule({ id, name, hint, defaults, fields, load, clean, sync, start })` (documented in `src/core.js`).
- `id` is the storage key (`GM_getValue(id)`) and the css prefix (`kt-<id>-…`): never rename it, users' settings live under it.
- everything a module does happens inside `start(settings)`; nothing at load time. the core starts each module in its own `try`, so one broken module can't take the others down.
- a module returns `{ refresh }` when saved settings should apply without a reload; without it, saving changed settings asks for a reload.
- kick changes pages without reloading: react to page changes with `onRoute(fn)` (gets `page()`: home, channel, vod, clip or other) and to dom changes with `observe(fn)` (one shared observer, at most once per frame). never add a module's own `MutationObserver` on the whole document.
- tweaks that change how the player behaves default to off until they've been checked in the real browser for a release.
- no emotes, mod tools or ad blocking, and nothing kick's own chat settings already do (see [docs/decisions.md](docs/decisions.md)).

### selectors

- every selector lives in the `SEL` table in `src/core.js`, with the pages it must match on (`on`). modules use `$('key')` / `$$('key')`, never their own selectors for kick's markup.
- select by id, `data-testid`, `aria-label` or element name. never by class: kick's classes are tailwind utilities that change with every redesign.
- kick's markup is documented in [docs/research.md](docs/research.md); `tests/fixtures/kick.html` copies it. when kick changes its markup, change the research notes and the fixture first, then `SEL`.

### tests

- run `node build.js --test`, then every suite (all pass) before every push (setup in [tests/README.md](tests/README.md)).
- a bug fix comes with a check that fails without it; new behaviour comes with checks.
- the suites cannot see the real kick: `tests/canary.py` checks every `SEL` entry against kick.com (weekly in ci, and by hand before a release), and user-facing changes are checked in the real browser before merging (see testing setup).

### releases

- every user-facing change bumps `@version` in `src/header.js` and adds a `### <version>` entry under `## changelog` in [README.md](README.md), in the same commit. userscript managers update from the raw github url (`@updateURL`), so a merge to `main` is a release.
- the changelog lists user-facing changes only, in plain words; no refactors, tests or ci.
- `.github/workflows/release.yml` turns a new `@version` on `main` into tag `v<version>` and a github release with that changelog entry as notes and the script attached. `0.0.x` versions are the unreleased bootstrap and get no tag. never tag or release by hand; a push without a version bump releases nothing.

### greasy fork

published as [script 610401](https://greasyfork.org/en/scripts/610401-kicktweaks). it syncs from `https://raw.githubusercontent.com/13c37/kicktweaks/main/kicktweaks.user.js`, so a merged version bump reaches greasy fork without manual steps. the additional info syncs from `https://raw.githubusercontent.com/13c37/kicktweaks/main/GREASYFORK.md`; update that file when user-facing text changes. the push webhook syncs both files on every push to `main`; until it is set up, greasy fork's periodic check picks changes up within about a day.

### other kick extensions

7tv, nipahtv and kick enhancer are what most people already run. kicktweaks must work next to them: check a change with them installed, and leave alone what they own (emotes, their own panels and buttons).

### testing setup

maintainer: violentmonkey on helium (chromium, windows), 1440p at 125 % and 1080p, with 7tv and kick enhancer installed.

### related

- [xtweaks](https://github.com/13c37/xtweaks) is the same shape for x: build, core and settings panel come from there; port core fixes both ways.
- all of the author's scripts talk through one document event, `13c37:settings-open`: opening one settings panel closes the others. the name is a contract: change it in all scripts in the same release, never in one.
