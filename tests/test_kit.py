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
    b.close()

print('\n%s（NG %d）' % ('ぜんぶ OK' if not fails else 'NG あり', len(fails)))
sys.exit(1 if fails else 0)
