"""Player checks for kicktweaks: position kept across kick's breakpoint reload, quality in new tabs, scroll volume.

Runs the release build in headless Chromium on tests/fixtures/kick.html, which plays tests/fixtures/clip.webm and copies
kick's reload when the window crosses 1024px. The GM_* stand-ins are the core suite's; no kick traffic.

    node build.js
    python tests/player/suite.py                     # tests kicktweaks.user.js
    python tests/player/suite.py path/to/other.user.js
"""
import asyncio, json, os, sys
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent.parent
SCRIPT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / 'kicktweaks.user.js'
FIXTURE = (ROOT / 'tests' / 'fixtures' / 'kick.html').read_text(encoding='utf-8')
CLIP = (ROOT / 'tests' / 'fixtures' / 'clip.webm').read_bytes()
SHIMS = (ROOT / 'tests' / 'core' / 'suite.py').read_text(encoding='utf-8').split('SHIMS = r"""', 1)[1].split('"""', 1)[0]
VOD = '/xqc/videos/abc-123'
R = []

def check(name, ok, info=''):
    R.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (('  [' + str(info) + ']') if info != '' else ''), flush=True)

async def setup(p, gm=None, width=1100):
    b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--autoplay-policy=no-user-gesture-required'])
    ctx = await b.new_context(viewport={'width': width, 'height': 800})
    st = {'errs': []}
    async def kick(r):
        if not r.request.url.endswith('/__clip.webm'): return await r.fulfill(body=FIXTURE, content_type='text/html')
        # byte ranges, or the browser can't seek in the clip
        start, _, end = (r.request.headers.get('range') or 'bytes=0-').removeprefix('bytes=').partition('-')
        start, end = int(start), int(end or len(CLIP) - 1)
        await r.fulfill(status=206, body=CLIP[start:end + 1], headers={'content-type': 'video/webm', 'accept-ranges': 'bytes',
                        'content-range': f'bytes {start}-{end}/{len(CLIP)}'})
    await ctx.route('https://kick.com/**', kick)
    # stored settings, as the userscript manager would have them; only where nothing is stored yet
    seed = json.dumps({k: json.dumps(v) for k, v in (gm or {}).items()})
    await ctx.add_init_script(f"for (const [k, v] of Object.entries({seed})) if (localStorage.getItem('gm:' + k) === null) localStorage.setItem('gm:' + k, v);")
    await ctx.add_init_script(SHIMS)
    await ctx.add_init_script(path=SCRIPT)
    return b, ctx, st

async def open_page(ctx, st, path=VOD):
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: st['errs'].append(str(e)))
    await pg.goto('https://kick.com' + path)
    await pg.wait_for_function('window.__ready === true')
    await playing(pg)
    return pg

async def ev(pg, js, arg=None): return await pg.evaluate(js, arg)
async def playing(pg): await pg.wait_for_function("() => { const v = document.querySelector('video#video-player'); return v && v.readyState >= 3 && !v.paused; }")
async def state(pg): return await ev(pg, """() => { const v = document.querySelector('video#video-player');
    return { t: Math.round(v.currentTime * 10) / 10, paused: v.paused, volume: v.volume, muted: v.muted, reloads: window.__reloads, scroll: scrollY }; }""")

async def seek(pg, t):
    await ev(pg, f"() => new Promise(ok => {{ const v = document.querySelector('video#video-player'); v.addEventListener('seeked', ok, {{ once: true }}); v.currentTime = {t}; }})")
    await pg.wait_for_timeout(600)

async def resize(pg, width):
    before = (await state(pg))['reloads']
    await pg.set_viewport_size({'width': width, 'height': 800})
    await pg.wait_for_function(f'window.__reloads > {before}')
    await pg.wait_for_timeout(1200)

async def wheel(pg, selector, dy):
    box = await (await pg.query_selector(selector)).bounding_box()
    await pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    await pg.mouse.wheel(0, dy)
    await pg.wait_for_timeout(300)

async def main():
    async with async_playwright() as p:
        # ── the bug: without kicktweaks, kick's reload starts the vod over ─────
        b, ctx, st = await setup(p, gm={'modules': {'player': False}})
        pg = await open_page(ctx, st)
        await seek(pg, 30)
        await resize(pg, 1000)
        s = await state(pg)
        check('fixture: the breakpoint reload starts the vod over without the tweak', s['t'] < 10, s)
        await b.close()

        # ── keep the position ──────────────────────────────────────────────────
        b, ctx, st = await setup(p)
        pg = await open_page(ctx, st)
        await seek(pg, 30)
        await resize(pg, 1000)
        s = await state(pg)
        check('vod: position kept when the window gets narrow', 29 <= s['t'] <= 34 and not s['paused'], s)
        await resize(pg, 1100)
        s = await state(pg)
        check('vod: position kept when the window gets wide again', 29 <= s['t'] <= 36 and not s['paused'], s)
        await ev(pg, "() => document.querySelector('video#video-player').pause()")
        await seek(pg, 45)
        await resize(pg, 1000)
        await pg.wait_for_timeout(4500)
        s = await state(pg)
        check('vod: a paused vod stays paused where it was', 44 <= s['t'] <= 46 and s['paused'], s)
        await pg.click('#injected-channel-player')
        await ev(pg, "() => document.querySelector('video#video-player').play()")
        await pg.wait_for_timeout(300)
        check('vod: the user can play it again right away', not (await state(pg))['paused'])
        await ev(pg, "() => window.__go('/xqc')")
        await playing(pg)
        await resize(pg, 1100)
        s = await state(pg)
        check('channel: a live stream is not seeked', s['t'] < 5 and not s['paused'], s)
        check('no page errors', not st['errs'], st['errs'])
        await b.close()

        b, ctx, st = await setup(p, gm={'player': {'keepPosition': False}})
        pg = await open_page(ctx, st)
        await seek(pg, 30)
        await resize(pg, 1000)
        s = await state(pg)
        check('keep position switched off: kick starts the vod over', s['t'] < 10, s)
        await b.close()

        # ── quality in new tabs ────────────────────────────────────────────────
        b, ctx, st = await setup(p)
        pg = await open_page(ctx, st)
        check('quality: nothing stored, nothing set', await ev(pg, '() => window.__bootQuality') is None)
        await ev(pg, "() => sessionStorage.setItem('stream_quality', '160')")
        await pg.wait_for_timeout(800)
        check('quality: kick\'s pick is remembered', await ev(pg, "() => JSON.parse(localStorage.getItem('gm:player:quality'))") == '160')
        tab = await open_page(ctx, st)
        check('quality: a new tab starts with it', await ev(tab, '() => window.__bootQuality') == '160')
        await ev(tab, "() => sessionStorage.setItem('stream_quality', '480')")
        await tab.close()
        check('quality: remembered when a tab closes', await ev(pg, "() => JSON.parse(localStorage.getItem('gm:player:quality'))") == '480')
        await ev(pg, "() => sessionStorage.setItem('stream_quality', '720')")
        await pg.reload()
        await pg.wait_for_function('window.__ready === true')
        check('quality: a tab keeps its own pick', await ev(pg, '() => window.__bootQuality') == '720')
        check('no page errors (quality)', not st['errs'], st['errs'])
        await b.close()

        b, ctx, st = await setup(p, gm={'player': {'quality': False}, 'player:quality': '160'})
        pg = await open_page(ctx, st)
        check('quality switched off: a new tab is left to kick', await ev(pg, '() => window.__bootQuality') is None)
        await b.close()

        # ── scroll volume ──────────────────────────────────────────────────────
        b, ctx, st = await setup(p)
        pg = await open_page(ctx, st)
        before = await state(pg)
        await wheel(pg, '#injected-channel-player', -100)
        s = await state(pg)
        check('scroll volume: off by default', s['volume'] == before['volume'], s)
        await b.close()

        b, ctx, st = await setup(p, gm={'player': {'scrollVolume': True}})
        pg = await open_page(ctx, st)
        await ev(pg, "() => { const v = document.querySelector('video#video-player'); v.volume = 0.5; }")
        await wheel(pg, '#injected-channel-player', -100)
        s = await state(pg)
        check('scroll volume: up raises it by 5%', s['volume'] == 0.55 and not s['muted'] and s['scroll'] == 0, s)
        check('scroll volume: shows the volume', await ev(pg, "() => document.querySelector('.kt-toast')?.textContent") == 'Volume 55%')
        for _ in range(12): await wheel(pg, '#injected-channel-player', 100)
        s = await state(pg)
        check('scroll volume: down to 0 mutes', s['volume'] == 0 and s['muted'], s)
        await wheel(pg, '#injected-channel-player', -100)
        s = await state(pg)
        check('scroll volume: up again unmutes', s['volume'] == 0.05 and not s['muted'], s)
        await ev(pg, "() => window.__go('/xqc')")
        await playing(pg)
        await ev(pg, "() => { const v = document.querySelector('video#video-player'); v.muted = false; v.volume = 0.5; }")
        await wheel(pg, '#chatroom-messages', -100)
        check('scroll volume: not outside the player', (await state(pg))['volume'] == 0.5)
        check('no page errors (scroll volume)', not st['errs'], st['errs'])
        await b.close()

    failed = [n for n, ok in R if not ok]
    print(f'\n{len(R) - len(failed)}/{len(R)} passed')
    sys.exit(1 if failed else 0)

asyncio.run(main())
