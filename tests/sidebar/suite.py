"""Sidebar checks for streamtweaks: kick's sidebar keeps the state you picked across breakpoint resets and reloads.

Runs the release build in headless Chromium on tests/fixtures/kick.html, whose sidebar copies kick's sidebar store and
its reset to the breakpoint's default (open from 1280px, closed below) on load and on every breakpoint change. The GM_*
stand-ins are the core suite's; no kick traffic.

    node build.js
    python tests/sidebar/suite.py                     # tests streamtweaks.user.js
    python tests/sidebar/suite.py path/to/other.user.js
"""
import asyncio, json, os, sys
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent.parent
SCRIPT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / 'streamtweaks.user.js'
FIXTURE = (ROOT / 'tests' / 'fixtures' / 'kick.html').read_text(encoding='utf-8')
CSS = (ROOT / 'tests' / 'fixtures' / 'kick.css').read_text(encoding='utf-8')
SHIMS = (ROOT / 'tests' / 'core' / 'suite.py').read_text(encoding='utf-8').split('SHIMS = r"""', 1)[1].split('"""', 1)[0]
R = []

def check(name, ok, info=''):
    R.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (('  [' + str(info) + ']') if info != '' else ''), flush=True)

async def setup(p, gm=None, width=1600):
    b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    ctx = await b.new_context(viewport={'width': width, 'height': 800})
    st = {'errs': []}
    await ctx.route('https://kick.com/**', lambda r: r.fulfill(body=FIXTURE, content_type='text/html'))
    await ctx.route('https://assets.kick.com/**', lambda r: r.fulfill(body=CSS, content_type='text/css', headers={'access-control-allow-origin': '*'}))
    seed = json.dumps({k: json.dumps(v) for k, v in (gm or {}).items()})
    await ctx.add_init_script(f"for (const [k, v] of Object.entries({seed})) if (localStorage.getItem('gm:' + k) === null) localStorage.setItem('gm:' + k, v);")
    await ctx.add_init_script(SHIMS)
    await ctx.add_init_script(path=SCRIPT)
    return b, ctx, st

async def open_page(ctx, st, path='/xqc'):
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: st['errs'].append(str(e)))
    await pg.goto('https://kick.com' + path)
    await pg.wait_for_function('window.__ready === true')
    return pg

async def side(pg): return await pg.evaluate("() => document.getElementById('sidebar-wrapper').dataset.state")
async def saved(pg): return await pg.evaluate("() => JSON.parse(localStorage.getItem('gm:sidebar:state'))")
async def resize(pg, width):
    await pg.set_viewport_size({'width': width, 'height': 800})
    await pg.wait_for_timeout(150)
    return await side(pg)
async def toggle(pg):
    await pg.click('#sidebar-wrapper > button')
    return await side(pg)

async def main():
    async with async_playwright() as p:
        # the bug: kick resets the sidebar on every breakpoint change
        b, ctx, st = await setup(p, gm={'modules': {'sidebar': False}})
        pg = await open_page(ctx, st)
        await toggle(pg)
        trail = [await side(pg), await resize(pg, 1100), await resize(pg, 1600)]
        check('fixture: kick opens a closed sidebar again at 1280px (tweak off)', trail == ['closed', 'closed', 'open'], trail)
        await b.close()

        b, ctx, st = await setup(p)
        pg = await open_page(ctx, st)
        check('nothing picked yet: kick\'s default (open at 1600px)', await side(pg) == 'open' and await saved(pg) is None)
        trail = [await toggle(pg), await resize(pg, 1100), await resize(pg, 1600), await resize(pg, 700), await resize(pg, 1600)]
        check('closed by hand: stays closed at 1100 / 1600 / 700 / 1600px', trail == ['closed'] * 5, trail)
        check('the pick is saved', await saved(pg) == 'closed')
        pg2 = await open_page(ctx, st)
        check('a new tab at 1600px starts closed', await side(pg2) == 'closed')
        await pg2.close()
        await resize(pg, 1100)
        trail = [await toggle(pg), await resize(pg, 1050), await resize(pg, 1600), await resize(pg, 1100)]
        check('opened by hand at 1100px: stays open at 1050 / 1600 / 1100px', trail == ['open'] * 4, trail)
        trail = [await resize(pg, 500), await resize(pg, 1100)]
        check('phone layout (below 640px) keeps kick\'s own state, desktop gets the pick back', trail == ['closed', 'open'], trail)
        await resize(pg, 500)
        await toggle(pg)
        check('a toggle in the phone layout is not saved', await saved(pg) == 'open')
        await resize(pg, 1100)
        await pg.reload()
        await pg.wait_for_function('window.__ready === true')
        check('after a reload at 1100px: open as picked', await side(pg) == 'open')
        check('no page errors', not st['errs'], st['errs'])
        await b.close()

        # without the player's desktop layout, kick's desktop page starts at 1024px
        b, ctx, st = await setup(p, gm={'player': {'desktopLayout': False}, 'sidebar:state': 'open'}, width=1100)
        pg = await open_page(ctx, st)
        trail = [await side(pg), await resize(pg, 900), await resize(pg, 1100)]
        check('desktop layout off: the pick from 1024px, kick\'s own state below', trail == ['open', 'closed', 'open'], trail)
        check('no page errors (desktop layout off)', not st['errs'], st['errs'])
        await b.close()

    failed = [n for n, ok in R if not ok]
    print(f'\n{len(R) - len(failed)}/{len(R)} passed')
    sys.exit(1 if failed else 0)

asyncio.run(main())
