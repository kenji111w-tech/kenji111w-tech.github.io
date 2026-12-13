/* キュッポ工房 ブランドキット（KYUPPO WORKS brand kit）
 * 各ゲームは次の1行を読むだけ：
 *   <script src="https://kenji111w-tech.github.io/kit/kyuppo-brand.js" defer></script>
 * - 上の帯（#other-games-slot があればその中）に 円形マーク＋「キュッポ工房」＋「ほかのゲーム」
 * - 右下に小さな円形の刻印（[data-kyuppo-play] の画面が出ている間・KyuppoBrand.setPlaying(true) の間は隠す）
 * - ?tutorial=1 で開かれたら KyuppoBrand.onTutorial() を1回呼ぶ（登録が無ければ何もしない）
 * - KyuppoBrand.say("…") でキュッポの小さな吹き出し
 * 外部ライブラリなし。読めなくてもゲームは壊れない（ゲーム側は KyuppoBrand が無くても動くように書く）。 */
(function () {
  'use strict';
  var W = window, D = document;
  var K = W.KyuppoBrand = W.KyuppoBrand || {};
  if (K.ready) return; // 2回読まれても1回だけ
  K.version = '1.0.0';

  var PORTAL = 'https://kenji111w-tech.github.io/';
  var BASE = PORTAL + 'kit/';
  try {
    var cs = D.currentScript;
    if (cs && cs.src) { BASE = cs.src.replace(/[^\/]*([?#].*)?$/, ''); PORTAL = new URL('../', BASE).href; }
  } catch (e) {}
  K.base = BASE;
  K.portal = PORTAL;

  function gameId() {
    if (K.id) return String(K.id);
    var m = D.querySelector('meta[name="kyuppo-game"]');
    if (m && m.content) return m.content;
    var segs = location.pathname.split('/').filter(Boolean);
    if (segs.length && /\.[a-z0-9]+$/i.test(segs[segs.length - 1])) segs.pop();
    return segs.length ? segs[segs.length - 1] : '';
  }
  K.otherGamesUrl = function () {
    var id = gameId();
    return PORTAL + (id ? '?from=' + encodeURIComponent(id) : '');
  };

  /* ---------- ?tutorial=1 ---------- */
  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { params = { get: function () { return null; } }; }
  K.tutorialRequested = params.get('tutorial') === '1';
  var tutFn = typeof K.onTutorial === 'function' ? K.onTutorial : null;
  var tutDone = false, domReady = false;
  function fireTutorial() {
    if (tutDone || !domReady || !K.tutorialRequested || typeof tutFn !== 'function') return;
    tutDone = true;
    setTimeout(function () { try { tutFn(); } catch (e) { if (W.console) console.warn('[kyuppo] onTutorial', e); } }, 0);
  }
  try {
    Object.defineProperty(K, 'onTutorial', {
      configurable: true, enumerable: true,
      get: function () { return tutFn; },
      set: function (f) { tutFn = f; fireTutorial(); }
    });
  } catch (e) {}

  /* ---------- 画面の部品 ---------- */
  var ui = { bar: null, stamp: null, bubble: null, text: null, cssOk: false };
  var playing = false, sayTimer = 0, queued = null;

  function el(tag, cls, text) {
    var e = D.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function img(src, cls, alt) {
    var i = el('img', cls);
    i.src = BASE + src; i.alt = alt || ''; i.decoding = 'async'; i.draggable = false;
    return i;
  }

  function makeBar(inSlot) {
    var bar = el('div', 'kyb-bar ' + (inSlot ? 'kyb-in-slot' : 'kyb-top'));
    bar.setAttribute('role', 'navigation');
    bar.setAttribute('aria-label', 'キュッポ工房');
    var brand = el('span', 'kyb-brand');
    brand.appendChild(img('kyuppo-mark.svg', 'kyb-mark'));
    brand.appendChild(el('span', 'kyb-name', 'キュッポ工房'));
    var a = el('a', 'kyb-other', 'ほかのゲーム');
    a.href = K.otherGamesUrl();
    bar.appendChild(brand);
    bar.appendChild(a);
    return bar;
  }

  function mount() {
    if (ui.bar || !D.body) return;
    var slot = D.getElementById('other-games-slot');
    if (K.noBar) {
      // バーなし
    } else if (slot) {
      ui.bar = makeBar(true);
      slot.innerHTML = '';
      slot.removeAttribute('aria-hidden');
      slot.appendChild(ui.bar);
      slot.classList.add('kyb-slot-filled');
    } else {
      ui.bar = makeBar(false);
      D.body.insertBefore(ui.bar, D.body.firstChild);
      D.documentElement.classList.add('kyb-has-top');
    }
    if (!K.noStamp) {
      ui.stamp = el('div', 'kyb-stamp');
      ui.stamp.setAttribute('aria-hidden', 'true');
      ui.stamp.appendChild(img('kyuppo-mark.svg', ''));
      D.body.appendChild(ui.stamp);
    }
    ui.bubble = el('div', 'kyb-say');
    ui.bubble.setAttribute('role', 'status');
    ui.bubble.setAttribute('aria-live', 'polite');
    ui.bubble.appendChild(img('kyuppo.svg', 'kyb-face'));
    ui.text = el('span', 'kyb-say-text');
    ui.bubble.appendChild(ui.text);
    D.body.appendChild(ui.bubble);
    refresh();
    setInterval(refresh, 400);
    if (queued) { var q = queued; queued = null; K.say(q[0], q[1]); }
  }

  function visible(e) {
    if (!e || e.hidden) return false;
    if (!e.getClientRects().length) return false;
    var s = W.getComputedStyle(e);
    return s.visibility !== 'hidden' && s.display !== 'none';
  }
  /* 遊んでいる最中か（ゲーム側の setPlaying か、[data-kyuppo-play] の画面が見えているか） */
  function isPlaying() {
    if (playing) return true;
    var list = D.querySelectorAll('[data-kyuppo-play]');
    for (var i = 0; i < list.length; i++) if (visible(list[i])) return true;
    return false;
  }
  function refresh() {
    var p = isPlaying();
    D.documentElement.classList.toggle('kyb-playing', p);
    if (ui.stamp) ui.stamp.classList.toggle('kyb-hide', p);
  }
  K.setPlaying = function (v) { playing = !!v; refresh(); };
  K.isPlaying = isPlaying;

  /* キュッポの一言。opts: { ms: 表示ミリ秒, pos: 'bottom' | 'top' } */
  K.say = function (text, opts) {
    text = text == null ? '' : String(text);
    opts = opts || {};
    if (!ui.bubble) { queued = [text, opts]; return; }
    clearTimeout(sayTimer);
    var b = ui.bubble;
    ui.text.textContent = text;
    b.classList.toggle('kyb-top-pos', opts.pos === 'top');
    b.classList.remove('kyb-show');
    void b.offsetWidth;
    if (!text) return;
    b.classList.add('kyb-show');
    var ms = opts.ms || Math.min(6000, 2200 + text.length * 90);
    sayTimer = setTimeout(function () { b.classList.remove('kyb-show'); }, ms);
  };
  K.hush = function () { clearTimeout(sayTimer); if (ui.bubble) ui.bubble.classList.remove('kyb-show'); };

  /* ---------- 読みこみ ---------- */
  var cssReady = false;
  function maybeMount() { if (cssReady && domReady) mount(); }
  function onDom() {
    domReady = true;
    fireTutorial();
    maybeMount();
  }
  var link = D.createElement('link');
  link.rel = 'stylesheet';
  link.href = BASE + 'kyuppo-brand.css?v=' + K.version;
  link.onload = function () { cssReady = true; maybeMount(); };
  // CSS が読めないときは見た目を出さない（チュートリアルの呼び出しだけ働く）
  link.onerror = function () { K.say = function () {}; };
  (D.head || D.documentElement).appendChild(link);

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', onDom);
  else onDom();
  K.ready = true;
})();
