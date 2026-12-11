"""Live canary: do kicktweaks' selectors still match the real kick.com?

Opens the real kick.com home page, a live channel and one of its vods in headless Chromium with the test build
(`node build.js --test`) and checks every SEL entry in src/core.js on the pages its `on` list names. Read-only: no
login, no chat, nothing sent. Run by .github/workflows/canary.yml once a week and by hand before a release.

    node build.js --test
    python tests/canary.py

exit 0: all match · exit 1: a selector broke (fix SEL and the fixture) · exit 2: kick blocked the browser (bot check)
"""
import asyncio, os, sys
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / 'tests' / '.build' / 'kicktweaks.test.user.js'
SHIMS = (ROOT / 'tests' / 'core' / 'suite.py').read_text(encoding='utf-8').split('SHIMS = r"""', 1)[1].split('"""', 1)[0]
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36'

async def blocked(pg):
    title = (await pg.title()).lower()
    return 'just a moment' in title or 'attention required' in title or await pg.query_selector('#challenge-form, iframe[src*="challenges.cloudflare.com"]') is not None

async def settle(pg, css, timeout=20000):
    try:
        await pg.wait_for_selector(css, timeout=timeout, state='attached')
    except Exception:
        pass
    await pg.wait_for_timeout(1500)

async def check_page(pg, want):
    return await pg.evaluate("""(want) => {
      const kt = window.__kt;
      if (!kt) return { error: 'script did not run' };
      const type = kt.page().type;
      const out = { type, missing: [], ok: [] };
      if (type !== want) return { ...out, error: 'page type ' + type + ', expected ' + want };
      for (const [key, { css, on }] of Object.entries(kt.SEL)) {
        if (!on.includes(type)) continue;
        (document.querySelector(css) ? out.ok : out.missing).push(key);
      }
      return out;
    }""", want)

async def main():
    failed = False
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
        ctx = await b.new_context(viewport={'width': 1600, 'height': 900}, user_agent=UA, locale='en-US')
        await ctx.add_init_script(SHIMS)
        await ctx.add_init_script(path=SCRIPT)
        pg = await ctx.new_page()

        await pg.goto('https://kick.com/', wait_until='domcontentloaded')
        await settle(pg, '[data-testid^="sidebar-recommended-channel-"]')
        if await blocked(pg):
            print('BLOCKED kick.com showed a bot check; nothing checked')
            await b.close()
            sys.exit(2)

        # a live channel from the sidebar, then the newest vod of a channel that has one
        channels = await pg.eval_on_selector_all('[data-testid^="sidebar-recommended-channel-"]',
                                                 'els => els.map(a => (a.closest("a") || a.querySelector("a") || a).getAttribute("href")).filter(Boolean)')
        print('channels from the sidebar:', channels[:5])
        pages = [('home', None)]
        if channels:
            pages.append(('channel', 'https://kick.com' + channels[0]))
        else:
            print('FAIL no recommended channels in the sidebar')
            failed = True

        for want, url in pages:
            if url:
                await pg.goto(url, wait_until='domcontentloaded')
                await settle(pg, 'video-player video')
            r = await check_page(pg, want)
            failed |= bool(r.get('error') or r['missing'])
            print(('FAIL ' if r.get('error') or r['missing'] else 'PASS ') + f'{want} {url or "https://kick.com/"}', r)

        # the vod a viewer would click on the channel's videos tab; kick's /api/v2/channels/<slug>/videos lists ids
        # that are a 404 for some channels (checked 2026-12-11)
        vod = None
        for slug in channels[:5]:
            await pg.goto(f'https://kick.com{slug}/videos', wait_until='domcontentloaded')
            await settle(pg, 'a[data-testid="media-card-thumbnail"][href*="/videos/"]')
            href = await pg.evaluate("() => document.querySelector('a[data-testid=\"media-card-thumbnail\"][href*=\"/videos/\"]')?.getAttribute('href')")
            if href:
                vod = 'https://kick.com' + href
                break
        if vod:
            await pg.goto(vod, wait_until='domcontentloaded')
            await settle(pg, 'video-player video')
            r = await check_page(pg, 'vod')
            failed |= bool(r.get('error') or r['missing'])
            print(('FAIL ' if r.get('error') or r['missing'] else 'PASS ') + f'vod {vod}', r)
        else:
            print('SKIP vod: no vod found for the first channels')
        await b.close()
    sys.exit(1 if failed else 0)

asyncio.run(main())
