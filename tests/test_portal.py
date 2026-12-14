#!/usr/bin/env python3
"""一覧ページと「記録のひきつぎ」（backup.html）の確かめ（Playwright）。
使い方: python3 tests/test_portal.py [ベースURL] [写真の保存先]
  ベースURL を省くと、空いているポートで 自分でサーバーを立てる（終わると止まる）。
  ベースURL に - を渡すと 自分のサーバー＋写真の保存先 を使う。
"""
import asyncio, functools, http.server, json, pathlib, re, socketserver, sys, threading
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] != '-' else None
if BASE is None:
    class _Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    _srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(_Q, directory=str(ROOT.parent)))
    _srv.daemon_threads = True
    threading.Thread(target=_srv.serve_forever, daemon=True).start()
    BASE = 'http://127.0.0.1:%d/%s/' % (_srv.server_address[1], ROOT.name)
SHOTS = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
BSHOTS = pathlib.Path('/home/claude/ui-refresh/shots')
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

SEED = {
    'ichinyan-bowl-save-v3': json.dumps({'stages': {str(i): {'best': i, 'stars': 3} for i in range(1, 120)}, 'skin': 'b1'}),
    'ichinyan-bowl-wallet': '{"coins":1234,"items":["hat"]}',
    'ichinyan-bowl-playlog': '{"days":{"2026-12-01":3},"hio":[]}',
    'ichinyan-bowl-sound': '0',
    'meiro.save': '{"stages":{"1":{"best":12.3,"stars":7},"2":{"best":20.1,"stars":3}}}',
    'meiro.settings': '{"ctl":"drag","sens":1.4}',
    'irokasane_state': '{"cleared":[1,2,3],"name":"いろ"}',
    'atama.v1': json.dumps({'v': 1, 'games': {'stroop': {'best': 42}}, 'memo': '日本語と絵文字🐣'}, ensure_ascii=False),
    'tsumiage-tower.v2': '{"v":2,"games":{"tower":{"best":88}}}',
    'hima.v1': '{"v":1}',
    'ofuro.best': '31',
    'tsumitsumi.stage': '12',
    'korokoro.best': '4096',
    'hippari.clear': '[1,2,3,4,5]',
    'ten-puzzle.v1': '{"v":1,"solved":77}',
}
CAL = {'ichinyan-bowl-cal': '{"events":[{"d":"2026-12-24","name":"歯医者"}]}'}
STUDY = {'otsu4-rpg.save': 'OTSU', 'takken-rpg-v1': 'TAKKEN', 'seibi-lab.data': 'SEIBI'}
OTHER = {'kyuppo:xfer-id': '0123456789abcdef', 'unrelated': 'x'}

async def dump(pg):
    return await pg.evaluate('(()=>{const o={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);o[k]=localStorage.getItem(k)}return o})()')

async def backup_tests(b):
    shots = BSHOTS if BSHOTS.is_dir() else None
    # 一覧から行ける
    ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    await pg.goto(BASE, wait_until='networkidle')
    ok(await pg.locator('a[href="backup.html"]').count() == 2, '一覧の上と下に「記録のひきつぎ」')
    await pg.click('#recLink'); await pg.wait_for_load_state('networkidle')
    ok(pg.url.endswith('/backup.html') and await pg.inner_text('h1') == '記録のひきつぎ', '「記録のひきつぎ」ページが開く')
    # 記録を入れておく（ゲーム・カレンダー・勉強アプリ・ほか）
    allv = {**SEED, **CAL, **STUDY, **OTHER}
    await pg.evaluate('o=>{localStorage.clear();for(const k in o)localStorage.setItem(k,o[k])}', allv)
    await pg.goto(BASE + 'backup.html?from=iro-kasane', wait_until='networkidle')
    ok('いろかさね にもどる' in await pg.inner_text('#back'), '?from=iro-kasane → 「いろかさね にもどる」')
    ok(await pg.locator('.kyb-bar').count() == 1 and await pg.locator('.kyb-bar a.kyb-rec').count() == 0, 'キットの帯あり（このページでは「記録」ボタンを出さない）')
    ok(await pg.evaluate('document.documentElement.scrollWidth-innerWidth') <= 0, '横はみ出しなし')
    if shots: await pg.screenshot(path=str(shots / 'backup_top.png'))
    # 1 コードを出す
    await pg.click('#outBtn')
    await pg.wait_for_function("document.getElementById('outCode').value.startsWith('KW1:')")
    code = await pg.input_value('#outCode')
    names = await pg.inner_text('#outList')
    ok(code.startswith('KW1:z'), 'コードを出す → KW1:z…（%d 文字）' % len(code))
    ok(all(n in names for n in ['キュッポのころりんポケット', '手のひら迷路', 'いろかさね', 'あたまの たいそう', 'タワースタック', 'キュッポのおふろ', 'ひっぱりキュッポ', 'メイクテン']), 'ゲームごとの一覧が出る')
    ok(not re.search('カレンダー|RPG|学校', names), '一覧にカレンダー・勉強アプリは出ない')
    inside = await pg.evaluate('c=>KyuppoBrand.records.decode(c).then(r=>Object.keys(r.keys).sort())', code)
    ok(inside == sorted(SEED), 'コードの中身は ゲームのキーだけ（カレンダー・勉強アプリ・kyuppo:・ほかは入らない）%s' % [k for k in inside if k not in SEED])
    if shots:
        await pg.locator('#outBox').scroll_into_view_if_needed()
        await pg.screenshot(path=str(shots / 'backup_out.png'))
    # このゲームだけのコード
    opts = await pg.eval_on_selector_all('#outWhich option', 'es=>es.map(e=>e.value)')
    ok(opts[0] == '' and 'hippari-kyuppo' in opts and 'kyuppoke' in opts and len(opts) == 12, '「出す記録」に ぜんぶ＋この画面にあるゲーム（%d）' % (len(opts) - 1))
    await pg.select_option('#outWhich', 'hippari-kyuppo'); await pg.click('#outBtn')
    await pg.wait_for_function("document.getElementById('outCode').value.startsWith('KW1:')")
    one = await pg.input_value('#outCode')
    one_keys = await pg.evaluate('c=>KyuppoBrand.records.decode(c).then(r=>Object.keys(r.keys))', one)
    ok(one_keys == ['hippari.clear'] and await pg.inner_text('#outList') == 'ひっぱりキュッポ\n記録 1 こ（11 文字）', '「このゲームだけのコード」（ひっぱりキュッポ）%s' % one_keys)
    if shots: await pg.screenshot(path=str(shots / 'backup_onegame.png'))
    await pg.select_option('#outWhich', ''); await pg.click('#outBtn')
    await pg.wait_for_function("document.getElementById('outCode').value.startsWith('KW1:')")
    code = await pg.input_value('#outCode')
    ok(await pg.evaluate('c=>KyuppoBrand.records.decode(c).then(r=>Object.keys(r.keys).sort())', code) == sorted(SEED), '「ぜんぶのゲーム」に戻せる')
    # ファイルで保存
    async with pg.expect_download() as dl:
        await pg.click('#saveBtn')
    d = await dl.value
    txt = pathlib.Path(await d.path()).read_text(encoding='utf-8')
    ok(d.suggested_filename.startswith('kyuppo-kiroku-') and code in txt, 'ファイルで保存（%s）にコードが入る' % d.suggested_filename)
    # 消す（別の開き方のつもり）：カレンダーと勉強アプリは この端末の別の値、迷路は別の記録
    other_dev = {**{k: v + '-dev2' for k, v in CAL.items()}, **{k: v + '-dev2' for k, v in STUDY.items()}, 'meiro.save': '{"stages":{}}', 'matchbou.v1': '{"keep":1}'}
    await pg.evaluate('o=>{localStorage.clear();for(const k in o)localStorage.setItem(k,o[k])}', other_dev)
    await pg.reload(wait_until='networkidle')
    ok(await pg.locator('#undoBox').is_hidden(), '控えが無いときは「元に戻す」を出さない')
    # 2 コードを入れる：こわれたコード
    for bad, want in [('こんにちは', 'KW1:'), (code[:len(code) // 2], '切れて'), ('KW1:z' + 'A' * 50, 'こわれ'), ('KW9:zabc', '新しい形'), ('KQ2-abcdef', 'キュッポケの中')]:
        await pg.fill('#inCode', bad); await pg.click('#checkBtn')
        await pg.wait_for_selector('#inErr:not([hidden])')
        e = await pg.inner_text('#inErr')
        ok(want in e and await pg.locator('#preview').is_hidden(), 'こわれたコード → やさしいエラー「%s」' % e)
    if shots:
        await pg.locator('#inBox').scroll_into_view_if_needed()
        await pg.screenshot(path=str(shots / 'backup_error.png'))
    ok((await dump(pg)) == other_dev, 'こわれたコードでは 何も書きかえない')
    # ファイルから読む
    await pg.set_input_files('#inFile', files=[{'name': 'kyuppo.txt', 'mimeType': 'text/plain', 'buffer': txt.encode('utf-8')}])
    await pg.wait_for_selector('#preview:not([hidden])')
    ok(await pg.input_value('#inCode') == txt, 'ファイルから読む → 中身を見る')
    pv = await pg.eval_on_selector_all('#pvList li', 'es=>es.map(e=>[e.dataset.game,e.innerText])')
    ok(len(pv) == 11 and any(g == 'tenohira-meiro' and '置きかわります' in t for g, t in pv) and any(g == 'kyuppoke' and 'まだ記録なし' in t for g, t in pv), '入れる前に ゲームごとの中身を見せる（%d 本・置きかわる/まだなし）' % len(pv))
    if shots:
        await pg.locator('#preview').scroll_into_view_if_needed()
        await pg.screenshot(path=str(shots / 'backup_preview.png'))
    # やめる → 何も変わらない
    await pg.click('#cancelBtn')
    ok(await pg.locator('#preview').is_hidden() and (await dump(pg)) == other_dev, '「やめる」で何も変わらない')
    # はりつけ → 入れる
    await pg.fill('#inCode', '\n  ' + code[:30] + '\n' + code[30:] + '\n')
    await pg.click('#checkBtn'); await pg.wait_for_selector('#preview:not([hidden])')
    await pg.click('#applyBtn'); await pg.wait_for_selector('#inOk:not([hidden])')
    after = await dump(pg)
    ok(all(after.get(k) == v for k, v in SEED.items()), '出す→消す→入れる：%d キー（%d ゲーム分）が ぴったり同じ' % (len(SEED), 11))
    ok(all(after.get(k) == v + '-dev2' for k, v in {**CAL, **STUDY}.items()), 'カレンダー・勉強アプリのキーは この端末のまま（さわらない）')
    ok(after.get('matchbou.v1') == '{"keep":1}' and 'kyuppo:xfer-id' not in after and 'unrelated' not in after, 'コードに無いゲームは そのまま・ほかのキーは入らない')
    ok('kyuppo.backup.prev' in after and await pg.locator('#undoBox').is_visible(), '入れる前の記録を kyuppo.backup.prev に控える・「元に戻す」が出る')
    if shots:
        await pg.locator('#inBox').scroll_into_view_if_needed()
        await pg.screenshot(path=str(shots / 'backup_done.png'))
    # 元に戻す
    pg.once('dialog', lambda dg: asyncio.ensure_future(dg.accept()))
    await pg.click('#undoBtn'); await pg.wait_for_timeout(300)
    ok((await dump(pg)) == other_dev, '「元に戻す」で 入れる前と ぴったり同じ（控えも消える）')
    ok(await pg.locator('#undoBox').is_hidden(), '戻したら「元に戻す」は消える')
    if shots:
        await pg.screenshot(path=str(shots / 'backup_full.png'), full_page=True)
    ok(not errs, 'ひきつぎページ エラー 0 %s' % errs)
    await ctx.close()
    # 記録が無いとき・320px
    ctx = await b.new_context(viewport={'width': 320, 'height': 568}, is_mobile=True, has_touch=True)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(BASE + 'backup.html', wait_until='networkidle')
    await pg.click('#outBtn'); await pg.wait_for_selector('#outErr:not([hidden])')
    ok('まだ' in await pg.inner_text('#outErr'), '記録が無いときは「まだ…ありません」')
    ok(await pg.evaluate('document.documentElement.scrollWidth-innerWidth') <= 0, '[320] 横はみ出しなし')
    ok(not errs, '[320] エラー 0 %s' % errs)
    await ctx.close()
    # 保存できない開き方：ページは案内を出し、入れようとしても やさしいエラー
    ctx = await b.new_context(viewport={'width': 390, 'height': 844})
    await ctx.add_init_script("Storage.prototype.setItem=function(){throw new DOMException('QuotaExceededError','QuotaExceededError')};")
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(BASE + 'backup.html', wait_until='networkidle')
    ok('保存できません' in await pg.inner_text('#env') and await pg.locator('.kyb-hint').count() == 1, '保存できない開き方 → ページとキットの案内')
    if shots: await pg.screenshot(path=str(shots / 'backup_nostorage.png'))
    await pg.fill('#inCode', code); await pg.click('#checkBtn'); await pg.wait_for_selector('#preview:not([hidden])')
    await pg.click('#applyBtn'); await pg.wait_for_selector('#inErr:not([hidden])')
    ok('保存できません' in await pg.inner_text('#inErr'), '入れようとしても やさしいエラー')
    ok(not errs, '保存できない開き方 エラー 0 %s' % errs)
    await ctx.close()
    # キットが読めないとき
    ctx = await b.new_context(viewport={'width': 390, 'height': 844})
    pg = await ctx.new_page()
    await pg.route('**/kit/kyuppo-brand.js', lambda r: r.abort())
    await pg.goto(BASE + 'backup.html')
    ok('読みこめません' in await pg.inner_text('#env') and await pg.is_disabled('#outBtn'), 'キットが読めないときは 案内を出してボタンを止める')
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
        await backup_tests(b)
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
