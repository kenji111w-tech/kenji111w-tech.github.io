#!/usr/bin/env python3
"""一覧ページの確かめ（Playwright）。
使い方: リポジトリの1つ上で `python3 -m http.server 8765` を立てて、
  python3 tests/test_portal.py [ベースURL] [写真の保存先]
"""
import asyncio, json, pathlib, re, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8765/kenji111w-tech.github.io/'
SHOTS = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
cat = json.loads((ROOT / 'catalog.json').read_text(encoding='utf-8'))
js = (ROOT / 'catalog.js').read_text(encoding='utf-8')
fails = []
def ok(cond, msg):
    print(('OK  ' if cond else 'NG  ') + msg)
    if not cond: fails.append(msg)

# catalog.js と catalog.json が同じ中身か
m = re.search(r'window\.KYUPPO_CATALOG = (.*);\s*$', js, re.S)
ok(m and json.loads(m.group(1)) == cat, 'catalog.js と catalog.json の中身が同じ')
for g in cat['games']:
    p = ROOT / g['image']
    ok(p.exists() and p.stat().st_size <= 100_000, f"画像 {g['image']} ({p.stat().st_size if p.exists() else 0} B)")

def expected(u):
    return u + ('&' if '?' in u else '?') + 'tutorial=1'

async def check(b, w, h, mobile, name):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile)
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    bad = []
    pg.on('response', lambda r: r.status >= 400 and bad.append(r.url))
    await pg.goto(BASE, wait_until='networkidle')
    tag = f'[{name} {w}x{h}]'
    n = await pg.locator('.card').count()
    ok(n == len(cat['games']), f'{tag} カード {n} 枚')
    vis = await pg.locator('.card:visible').count()
    ok(vis == len(cat['games']), f'{tag} すべて表示 {vis}')
    # ボタンのリンク
    links = await pg.eval_on_selector_all('.go', 'es=>es.map(e=>[e.dataset.game,e.getAttribute("href"),e.innerText])')
    want = {g['id']: expected(g['url']) for g in cat['games']}
    ok(all(want[i] == h_ for i, h_, _ in links) and len(links) == len(want), f'{tag} ボタンのリンク先 {len(links)} 本すべて ?tutorial=1 付き')
    ok(all('▶ チュートリアル' in t and 'ダウンロード不要・すぐ遊べる' in t for _, _, t in links), f'{tag} ボタン文言')
    # 横はみ出し
    ow = await pg.evaluate('document.documentElement.scrollWidth - innerWidth')
    ok(ow <= 0, f'{tag} 横はみ出しなし ({ow})')
    # カードの中のはみ出し
    over = await pg.evaluate('''[...document.querySelectorAll('.card')].filter(c=>c.scrollWidth>c.clientWidth+1).map(c=>c.dataset.id)''')
    ok(not over, f'{tag} カード内はみ出しなし {over}')
    # 画像が全部読めたか（lazy なので一番下まで流す）
    for y in range(0, 20000, 600):
        await pg.evaluate(f'scrollTo(0,{y})'); await pg.wait_for_timeout(40)
    await pg.wait_for_timeout(400)
    broken = await pg.evaluate('''[...document.querySelectorAll('.th img')].filter(i=>!(i.complete&&i.naturalWidth>0)||i.src.endsWith('kyuppo.svg')).map(i=>i.src)''')
    ok(not broken, f'{tag} 画像 全部読めた {broken}')
    await pg.evaluate('scrollTo(0,0)')
    if SHOTS:
        await pg.screenshot(path=str(SHOTS / f'portal_{name}_top.png'))
        await pg.screenshot(path=str(SHOTS / f'portal_{name}_full.png'), full_page=True)
    # 絞りこみ
    for g in ['すべて'] + cat['genres']:
        await pg.click(f'.chip[data-genre="{g}"]')
        ids = await pg.eval_on_selector_all('.card:not([hidden])', 'es=>es.map(e=>e.dataset.id)')
        exp = [x['id'] for x in cat['games'] if g == 'すべて' or g in x['genres']]
        pressed = await pg.eval_on_selector_all('.chip[aria-pressed="true"]', 'es=>es.map(e=>e.dataset.genre)')
        cnt = await pg.inner_text('#count')
        ok(ids == exp and pressed == [g] and cnt == f'{len(exp)}本', f'{tag} 絞りこみ「{g}」{len(ids)}本')
        if name == 'phone390' and SHOTS and g == '勉強':
            await pg.screenshot(path=str(SHOTS / 'portal_phone390_filter_benkyo.png'))
    # URL ?genre= で開く
    await pg.goto(BASE + '?genre=' + '暇つぶし', wait_until='networkidle')
    ids = await pg.eval_on_selector_all('.card:not([hidden])', 'es=>es.map(e=>e.dataset.id)')
    ok(ids == [x['id'] for x in cat['games'] if '暇つぶし' in x['genres']], f'{tag} ?genre=暇つぶし で開く')
    ok(not errs, f'{tag} ページエラー 0 {errs}')
    ok(not bad, f'{tag} 読みこみ失敗 0 {bad}')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, h, mob, name in [(320, 568, True, 'phone320'), (390, 844, True, 'phone390'), (430, 932, True, 'phone430'), (1280, 900, False, 'pc1280'), (800, 1000, False, 'tablet800')]:
            await check(b, w, h, mob, name)
        # catalog.js が無いときは catalog.json を読む
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        pg = await ctx.new_page()
        await pg.route('**/catalog.js', lambda r: r.abort())
        await pg.goto(BASE, wait_until='networkidle')
        ok(await pg.locator('.card').count() == len(cat['games']), 'catalog.js なしでも catalog.json から表示')
        await ctx.close()
        # manifest
        ctx = await b.new_context(); pg = await ctx.new_page()
        r = await pg.goto(BASE + 'manifest.webmanifest'); mf = json.loads(await r.text())
        for ic in mf['icons']:
            rr = await pg.goto(BASE + ic['src']); ok(rr.status == 200, f"manifest アイコン {ic['src']}")
        rr = await pg.goto(BASE + 'img/og.jpg'); ok(rr.status == 200, 'OGP 画像')
        await b.close()
    print('\n' + ('全部OK' if not fails else f'NG {len(fails)} 件'))
    sys.exit(1 if fails else 0)

asyncio.run(main())
