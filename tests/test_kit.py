#!/usr/bin/env python3
"""キュッポ工房キット（kit/kyuppo-brand.js）の確かめ。
使い方: このリポジトリのフォルダで `python3 tests/test_kit.py`（サーバーは自分で立てる）"""
import functools, http.server, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
fails = []
def ok(cond, msg):
    print(('OK  ' if cond else 'NG  ') + msg)
    if not cond: fails.append(msg)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(ROOT.parent)))
srv.daemon_threads = True
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/%s/' % (srv.server_address[1], ROOT.name)
SHOTDIR = pathlib.Path('/home/claude/ui-refresh/shots')

with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w=390, h=700):
        ctx = b.new_context(viewport={'width': w, 'height': h})
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        return ctx, pg, errs

    # 1) 空き場所（#other-games-slot）に帯が入る
    ctx, pg, errs = page()
    pg.goto(BASE + 'kit/demo.html')
    pg.wait_for_selector('#other-games-slot .kyb-bar')
    href = pg.get_attribute('#other-games-slot a.kyb-other', 'href')
    ok(href == BASE + '?from=kit-demo', '「ほかのゲーム」→ 一覧?from=kit-demo (%s)' % href)
    ok(pg.inner_text('.kyb-bar .kyb-name') == 'キュッポ工房', '帯に「キュッポ工房」')
    ok(pg.evaluate("document.querySelector('.kyb-mark').naturalWidth>0"), '帯の円形マークが読めた')
    ok(pg.locator('.kyb-top').count() == 0, '空き場所があるときは上に固定の帯を出さない')
    ok(pg.evaluate("getComputedStyle(document.querySelector('.kyb-stamp')).opacity") != '0', '右下の刻印が出る')
    ok(pg.evaluate("getComputedStyle(document.querySelector('.kyb-stamp')).pointerEvents") == 'none', '刻印はさわれない（操作の邪魔をしない）')
    ok(pg.evaluate('window.tutorialCalls') == 0, '?tutorial=1 が無いときは onTutorial を呼ばない')
    pg.click('#toggle'); pg.wait_for_timeout(600)
    ok(pg.evaluate("document.querySelector('.kyb-stamp').classList.contains('kyb-hide')"), '[data-kyuppo-play] が見えている間は刻印を隠す')
    pg.click('#toggle'); pg.wait_for_timeout(600)
    ok(not pg.evaluate("document.querySelector('.kyb-stamp').classList.contains('kyb-hide')"), 'ゲーム画面が消えたら刻印がもどる')
    pg.evaluate('KyuppoBrand.setPlaying(true)'); pg.wait_for_timeout(50)
    ok(pg.evaluate("document.querySelector('.kyb-stamp').classList.contains('kyb-hide')"), 'setPlaying(true) で隠す')
    pg.evaluate('KyuppoBrand.setPlaying(false)')
    pg.click('#say'); pg.wait_for_timeout(400)
    ok(pg.is_visible('.kyb-say.kyb-show') and 'キュッポだよ' in pg.inner_text('.kyb-say'), 'say() で吹き出しが出る')
    ok(pg.evaluate("getComputedStyle(document.querySelector('.kyb-say')).pointerEvents") == 'none', '吹き出しもさわれない')
    pg.screenshot(path=str(ROOT.parent / 'brand' / 'shots' / 'kit_demo.png')) if (ROOT.parent / 'brand' / 'shots').is_dir() else None
    pg.wait_for_timeout(6200)
    ok(pg.locator('.kyb-say.kyb-show').count() == 0, '吹き出しは数秒で消える')
    ok(not errs, 'エラー 0 %s' % errs)
    ctx.close()

    # 2) ?tutorial=1 で onTutorial を1回だけ呼ぶ／2回読んでも1回
    ctx, pg, errs = page()
    pg.goto(BASE + 'kit/demo.html?tutorial=1')
    pg.wait_for_timeout(500)
    ok(pg.evaluate('window.tutorialCalls') == 1, '?tutorial=1 → onTutorial を1回呼ぶ')
    pg.add_script_tag(url=BASE + 'kit/kyuppo-brand.js'); pg.wait_for_timeout(300)
    ok(pg.locator('.kyb-bar').count() == 1 and pg.evaluate('window.tutorialCalls') == 1, '2回読みこんでも帯1つ・呼び出し1回')
    # あとから登録しても呼ばれる
    pg.evaluate("window.late=0; KyuppoBrand.onTutorial=function(){window.late++}; 0"); pg.wait_for_timeout(100)
    ok(pg.evaluate('window.late') == 0, '呼び出しは1回きり（あとから差しかえても2回目は呼ばない）')
    ctx.close()
    ctx, pg, errs = page()
    # 登録の無いページ（一覧ページにキットをあとから入れる）
    pg.goto(BASE + 'index.html?tutorial=1'); pg.wait_for_timeout(200)
    pg.add_script_tag(url=BASE + 'kit/kyuppo-brand.js'); pg.wait_for_timeout(300)
    ok(not errs, '登録が無いページで ?tutorial=1 でもエラーなし %s' % errs)
    pg.evaluate("window.c=0; KyuppoBrand.onTutorial=function(){window.c++}; 0"); pg.wait_for_timeout(100)
    ok(pg.evaluate('window.c') == 1, 'キットのあとで登録しても ?tutorial=1 なら呼ぶ')
    ok(pg.locator('.kyb-top').count() == 1, '空き場所が無いページでは上に固定の帯')
    ok(pg.get_attribute('a.kyb-other', 'href').endswith('?from=' + ROOT.name), 'id はフォルダ名から（%s）' % pg.get_attribute('a.kyb-other', 'href'))
    ctx.close()

    # 3) 一覧ページ ?from=<id> で「いま遊んでいるゲーム」
    ctx, pg, errs = page()
    pg.goto(BASE + '?from=iro-kasane', wait_until='networkidle')
    now = pg.eval_on_selector_all('.card.now', 'es=>es.map(e=>e.dataset.id)')
    ok(now == ['iro-kasane'], '一覧 ?from=iro-kasane で そのカードに印 %s' % now)
    ok('いま遊んでいるゲーム' in pg.inner_text('.card.now .cat'), '「いま遊んでいるゲーム」と出る')
    pg.goto(BASE + '?from=nai', wait_until='networkidle')
    ok(pg.locator('.card.now').count() == 0, '知らない id では印なし')
    ok(not errs, '一覧 エラー 0 %s' % errs)
    ctx.close()
    # 4) 帯の「記録」ボタン（→ backup.html?from=<id>）。せまい幅でも はみ出さない
    for w in (390, 320):
        ctx, pg, errs = page(w)
        pg.goto(BASE + 'kit/demo.html'); pg.wait_for_selector('.kyb-bar')
        rec = pg.locator('a.kyb-rec')
        ok(rec.count() == 1 and pg.get_attribute('a.kyb-rec', 'href') == BASE + 'backup.html?from=kit-demo', '[%d] 帯に「記録」→ backup.html?from=kit-demo' % w)
        ok(pg.evaluate("(()=>{const b=document.querySelector('.kyb-bar');return b.scrollWidth<=b.clientWidth+1})()"), '[%d] 帯の中で はみ出さない' % w)
        ok(pg.is_visible('a.kyb-other'), '[%d] 「ほかのゲーム」は見える' % w)
        ok(pg.locator('.kyb-hint').count() == 0, '[%d] ふつうの開き方では 案内を出さない' % w)
        ok(not errs, '[%d] エラー 0 %s' % (w, errs))
        ctx.close()

    # 5) 許可リスト（KYUPPO_KEYS）：ゲームのキーだけ。カレンダー・勉強アプリ・キットの控えは入らない
    ctx, pg, errs = page()
    pg.goto(BASE + 'kit/demo.html'); pg.wait_for_selector('.kyb-bar')
    yes = ['ichinyan-bowl-save-v3', 'ichinyan-bowl-playlog', 'ichinyan-bowl-wallet', 'meiro.save', 'meiro.settings', 'irokasane_state',
           'atama.v1', 'tsumiage-tower.v2', 'ippun-shop.v2', 'kotoba-tsunagi.v2', 'puchi-ikusei.v2', 'hima.v1', 'matchbou.v1', 'tashite-ten.v1',
           'suuji-tsunagi.v1', 'ten-puzzle.v1', 'ofuro.best', 'tsumitsumi.stage', 'korokoro.best', 'hippari.clear']
    no = ['ichinyan-bowl-cal', 'ichinyan-bowl-cal-v2', 'kyuppo-calendar-x', 'ichinyan-bowl-ghost', 'kyuppo:xfer-id', 'kyuppo:xfer-used',
          'kyuppo.backup.prev', 'kyuppo.hint', 'otsu4-rpg.save', 'otsu4rpg_save', 'eisei-rpg-v1', 'unkan.save', 'takken-rpg', 'fp3-rpg:s',
          'denko-lab', 'seibi-lab.v1', 'foo', 'irokasane', 'meiro.', '']
    got = pg.evaluate('([y,n])=>[y.filter(k=>!KyuppoBrand.records.isGameKey(k)), n.filter(k=>KyuppoBrand.records.isGameKey(k))]', [yes, no])
    ok(got == [[], []], '許可リスト：ゲームのキーは入る・カレンダー/勉強アプリ/控えは入らない %s' % got)
    ok(pg.evaluate('window.KYUPPO_KEYS.length') >= 17, 'window.KYUPPO_KEYS がある（%d グループ）' % pg.evaluate('window.KYUPPO_KEYS.length'))
    # 出す→消す→入れる（API）でぴったり同じ・元に戻す
    rt = pg.evaluate("""async () => {
      const R = KyuppoBrand.records; localStorage.clear();
      const seed = {'meiro.save':'{"stages":{"1":{"best":12.3,"stars":7}}}','atama.v1':JSON.stringify({v:1,games:{a:{best:99}}, t:'日本語🐣'}),
        'ichinyan-bowl-save-v3':'x'.repeat(30000),'hippari.clear':'[1,2,3]','ichinyan-bowl-cal':'CAL-A','otsu4-rpg.save':'S'};
      for (const k in seed) localStorage.setItem(k, seed[k]);
      const code = await R.encode(R.collect());
      localStorage.clear(); localStorage.setItem('ichinyan-bowl-cal','CAL-B'); localStorage.setItem('meiro.save','OLD');
      const d = await R.decode('  \\n' + code.slice(0,40) + '\\n' + code.slice(40) + '  ');
      const n = R.apply(d.keys);
      const after = {}; for (let i=0;i<localStorage.length;i++){const k=localStorage.key(i); after[k]=localStorage.getItem(k);}
      const u = R.undo();
      const undone = {meiro: localStorage.getItem('meiro.save'), atama: localStorage.getItem('atama.v1'), bk: localStorage.getItem('kyuppo.backup.prev'), cal: localStorage.getItem('ichinyan-bowl-cal')};
      return {code: code.slice(0,5), len: code.length, n, keys: Object.keys(d.keys).sort(), same: ['meiro.save','atama.v1','ichinyan-bowl-save-v3','hippari.clear'].every(k=>after[k]===seed[k]), cal: after['ichinyan-bowl-cal'], study: 'otsu4-rpg.save' in after, u, undone};
    }""")
    ok(rt['code'] == 'KW1:z' and rt['len'] < 2000, 'コードは KW1:z（圧縮。%d 文字）' % rt['len'])
    ok(rt['keys'] == ['atama.v1', 'hippari.clear', 'ichinyan-bowl-save-v3', 'meiro.save'] and rt['n'] == 4 and rt['same'], 'API：出す→消す→入れる で 4 キー ぴったり同じ %s' % rt['keys'])
    ok(rt['cal'] == 'CAL-B' and not rt['study'], 'API：カレンダーはこの端末のまま・勉強アプリのキーは入らない')
    ok(rt['undone'] == {'meiro': 'OLD', 'atama': None, 'bk': None, 'cal': 'CAL-B'}, 'API：元に戻す（前の値・無かったキーは消す・控えも消す）%s' % rt['undone'])
    pl = pg.evaluate("async()=>{const R=KyuppoBrand.records;const c=await R.encode({'ofuro.x':'1','kyuppo:xfer-id':'z'},{plain:true});const d=await R.decode(c);return [c.slice(0,5),Object.keys(d.keys)]}")
    ok(pl == ['KW1:p', ['ofuro.x']], '圧縮なし（KW1:p）も読める・許可リスト外は入れない %s' % pl)
    bad = pg.evaluate("""async()=>{const R=KyuppoBrand.records, out=[]; const good=await R.encode({'ofuro.x':'1'});
      for (const t of ['', 'hello', 'KW1:z!!!!', 'KW1:zAAAA', good.slice(0, good.length-6), 'KW2:zabc', 'KQ2-abc', 'KW1:p'+btoa('{"v":1,"k":{"foo":"1"},"n":1}')])
        { try { await R.decode(t); out.push('通った'); } catch(e) { out.push(e.code || ('?' + e)); } }
      return out;}""")
    ok(bad == ['format', 'format', 'broken', 'broken', 'broken', 'version', 'kq', 'empty'], 'こわれたコードは e.code つきのエラー %s' % bad)
    ok(not errs, 'エラー 0 %s' % errs)
    ctx.close()

    # 6) 記録が消えやすい開き方の案内（保存できない・アプリの中のブラウザ）は そのときだけ・1回だけ。ゲームは止めない
    IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
    IPHONE_WK = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
    IPHONE_LINE = IPHONE_WK + ' Safari Line/14.19.0'
    BREAK_SET = "Storage.prototype.setItem=function(){throw new DOMException('QuotaExceededError','QuotaExceededError')};"
    BREAK_ALL = "Object.defineProperty(window,'localStorage',{get(){throw new DOMException('SecurityError','SecurityError')}});Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('SecurityError','SecurityError')}});"
    STANDALONE = "Object.defineProperty(navigator,'standalone',{get(){return true}});"
    PERSIST = "window.__persist=0;if(navigator.storage){navigator.storage.persisted=()=>Promise.resolve(false);navigator.storage.persist=()=>{window.__persist++;return Promise.resolve(true)};}"
    def hint_case(name, ua=None, init='', expect=None, reload_again=False):
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, user_agent=ua) if ua else b.new_context(viewport={'width': 390, 'height': 844})
        if init: ctx.add_init_script(init)
        ctx.add_init_script(PERSIST)
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + 'kit/demo.html'); pg.wait_for_selector('.kyb-bar'); pg.wait_for_timeout(200)
        n = pg.locator('.kyb-hint').count()
        if expect:
            txt = pg.inner_text('.kyb-hint') if n else ''
            ok(n == 1 and expect in txt, '%s：案内が出る「%s」' % (name, txt.replace('\n', ' ')[:60]))
            ok(pg.get_attribute('.kyb-hint a', 'href') == BASE + 'backup.html?from=kit-demo', '%s：「くわしく」→ 記録のひきつぎ' % name)
            if name.startswith('保存できない'):
                pg.screenshot(path=str(SHOTDIR / 'backup_kit_hint.png')) if SHOTDIR.is_dir() else None
            pg.click('.kyb-hint-x'); pg.wait_for_timeout(100)
            ok(pg.locator('.kyb-hint').count() == 0, '%s：× でとじる' % name)
            pg.click('#toggle'); pg.wait_for_timeout(500)
        else:
            ok(n == 0, '%s：案内は出ない' % name)
        # ゲーム（見本）は ふつうに動く
        pg.click('#say'); pg.wait_for_timeout(300)
        ok(pg.is_visible('.kyb-say.kyb-show') and pg.locator('.kyb-bar').count() == 1, '%s：帯・一言は ふつうに動く' % name)
        ok(pg.evaluate('window.__persist') <= 1, '%s：persist() は 多くても1回 (%s)' % (name, pg.evaluate('window.__persist')))
        if reload_again:
            pg.reload(); pg.wait_for_selector('.kyb-bar'); pg.wait_for_timeout(200)
            ok(pg.locator('.kyb-hint').count() == 0, '%s：2回目は 出さない（1回だけ）' % name)
        ok(not errs, '%s：エラー 0 %s' % (name, errs))
        ctx.close()
    hint_case('ふつう（Chromium）')
    hint_case('iPhone Safari', IPHONE_SAFARI)
    hint_case('iPhone ホーム画面のアイコン', IPHONE_WK, STANDALONE)
    hint_case('保存できない（setItem が失敗）', None, BREAK_SET, '記録が保存されない開き方です。Safariで開いてホーム画面に追加すると記録が残ります')
    hint_case('保存できない（localStorage が使えない）', None, BREAK_ALL, '記録が保存されない開き方です')
    hint_case('LINE の中のブラウザ', IPHONE_LINE, '', 'アプリの中のブラウザ', reload_again=True)
    hint_case('iPhone アプリの中の画面（WKWebView）', IPHONE_WK, '', 'アプリの中のブラウザ')
    ctx = b.new_context(); ctx.add_init_script(PERSIST); pg = ctx.new_page()
    pg.goto(BASE + 'kit/demo.html'); pg.wait_for_selector('.kyb-bar'); pg.wait_for_timeout(200)
    ok(pg.evaluate('window.__persist') == 1, 'navigator.storage.persist() を1回よぶ')
    ctx.close()
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
