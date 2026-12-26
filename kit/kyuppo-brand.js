/* キュッポ工房 ブランドキット（KYUPPO WORKS brand kit）
 * 各ゲームは次の1行を読むだけ：
 *   <script src="https://kenji111w-tech.github.io/kit/kyuppo-brand.js" defer></script>
 * - 上の帯（#other-games-slot があればその中）に 円形マーク＋「キュッポ工房」＋「ほかのゲーム」
 * - 右下に小さな円形の刻印（[data-kyuppo-play] の画面が出ている間・KyuppoBrand.setPlaying(true) の間は隠す）。
 *   刻印の下（まわり 6px）にボタン・リンクなど押せるものがあれば、左下が空いていれば左下へ、空いていなければ消える（よける）
 * - ?tutorial=1 で開かれたら KyuppoBrand.onTutorial() を1回呼ぶ（登録が無ければ何もしない）
 * - KyuppoBrand.say("…") でキュッポの小さな吹き出し（下のボタンにかぶるなら上に。上下ともかぶるなら短く）
 * - 記録の引き継ぎ：KyuppoBrand.records（ゲームごとの保存キーの許可リスト KYUPPO_KEYS と、KW1: コードの出し入れ）。
 *   帯の「記録」ボタンで ゲームの中にパネル（KyuppoBrand.openRecords()。ページを はなれない＝ホーム画面のアイコンの記録のまま）。
 *   一覧側のページは PORTAL/backup.html。「記録」ボタンは帯に入りきらないときは出さない
 * - 記録が消えやすい開き方（保存できない・アプリの中のブラウザ）のときだけ、帯の下に小さな案内を1回
 * - navigator.storage.persist() を静かに1回（使えるときだけ）
 * 外部ライブラリなし。読めなくてもゲームは壊れない（ゲーム側は KyuppoBrand が無くても動くように書く）。 */
(function () {
  'use strict';
  var W = window, D = document;
  var K = W.KyuppoBrand = W.KyuppoBrand || {};
  if (K.ready) return; // 2回読まれても1回だけ
  K.version = '1.2.0';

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
  function onBackupPage() { return /\/backup\.html$/.test(location.pathname); }
  K.backupUrl = function () {
    var id = gameId();
    return PORTAL + 'backup.html' + (id && !onBackupPage() ? '?from=' + encodeURIComponent(id) : '');
  };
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
    if (!K.noRecordsLink && !onBackupPage()) {
      var r = el('a', 'kyb-rec', '記録');
      r.href = K.backupUrl();
      r.setAttribute('role', 'button');
      r.addEventListener('click', function (e) { if (K.openRecords) { e.preventDefault(); K.openRecords(); } });
      r.setAttribute('aria-label', '記録のひきつぎ（コードを出す・入れる）');
      bar.appendChild(r);
    }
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
    fitBar();
    try { W.addEventListener('resize', fitBar); } catch (e) {}
    refresh();
    setInterval(refresh, 400);
    watchStamp();
    try { showRiskHint(); } catch (e) {}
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
  /* 帯に「記録」が入りきらないときは「記録」だけ隠す（「ほかのゲーム」は必ず出す） */
  function fitBar() {
    var bar = ui.bar, r = bar && bar.querySelector('.kyb-rec');
    if (!r) return;
    r.style.display = '';
    if (bar.scrollWidth > bar.clientWidth + 1) r.style.display = 'none';
  }
  function refresh() {
    var p = isPlaying();
    D.documentElement.classList.toggle('kyb-playing', p);
    if (ui.stamp) ui.stamp.classList.toggle('kyb-hide', p);
    if (!p) dodge();
  }

  /* ---------- 刻印が ボタンに重ならないように（よける） ----------
   * 刻印のまわり（6px 足した四角）の 4×4 の点で、いちばん上にある要素を調べ（elementFromPoint）、
   * 押せるもの（button・a・[role=button]・input・select・[onclick]・cursor:pointer など）があれば
   * 左下が空いていれば左下へ（kyb-left）、空いていなければ消す（kyb-dodge：opacity 0）。刻印はいつも pointer-events:none。
   * 調べるのは：画面の大きさ・向きの変化、スクロール（中の箱のスクロールも）、DOM の変化のあと（まとめて 1 回・rAF）と 400ms ごとの見回り。
   * 遊んでいる間（kyb-hide）は調べない。 */
  var TAP_SEL = 'button,a[href],[role=button],[role=link],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=option],[role=menuitem],' +
    'input:not([type=hidden]),select,textarea,label,summary,[onclick],[tabindex]:not([tabindex="-1"])';
  var STAMP_PAD = 6, dodgeState = '';
  function tappable(e) {
    if (!e || e === D.body || e === D.documentElement) return false;
    var t = e.closest ? e.closest(TAP_SEL) : null;
    if (!t) {
      // cursor:pointer（親から受けついだものも）。いちばん外の箱（body など）のものは数えない
      var s = W.getComputedStyle(e);
      if (!s || s.cursor !== 'pointer') return false;
      t = e;
      while (t.parentElement && t.parentElement !== D.body && W.getComputedStyle(t.parentElement).cursor === 'pointer') t = t.parentElement;
    }
    if (t === D.body || t === D.documentElement) return false;
    // 画面の半分より大きいもの（全体をおおう箱・背景の canvas など）は ボタンとして数えない
    var r = t.getBoundingClientRect(), vw = W.innerWidth || 1, vh = W.innerHeight || 1;
    return r.width * r.height < vw * vh * 0.5;
  }
  /* 四角（left, top, 幅, 高さ）＋まわり 6px の中に 押せるものがあるか。点は 24px より細かく（少なくとも 4×4） */
  function blockedAt(left, top, w, h) {
    var vw = D.documentElement.clientWidth || W.innerWidth, vh = W.innerHeight;
    var x0 = Math.max(0.5, left - STAMP_PAD), x1 = Math.min(vw - 0.5, left + w + STAMP_PAD);
    var y0 = Math.max(0.5, top - STAMP_PAD), y1 = Math.min(vh - 0.5, top + h + STAMP_PAD);
    if (x1 <= x0 || y1 <= y0) return false;
    var nx = Math.min(14, Math.max(4, Math.ceil((x1 - x0) / 24) + 1)), ny = Math.min(14, Math.max(4, Math.ceil((y1 - y0) / 24) + 1));
    var seen = [];
    for (var i = 0; i < nx; i++) for (var j = 0; j < ny; j++) {
      var e = D.elementFromPoint(x0 + (x1 - x0) * i / (nx - 1), y0 + (y1 - y0) * j / (ny - 1));
      if (!e || seen.indexOf(e) >= 0) continue;
      seen.push(e);
      if (tappable(e)) return true;
    }
    return false;
  }
  function setDodge(st) {
    if (st === dodgeState || !ui.stamp) return;
    dodgeState = st;
    ui.stamp.classList.toggle('kyb-left', st === 'left');
    ui.stamp.classList.toggle('kyb-dodge', st === 'hide');
  }
  function dodge() {
    var s = ui.stamp;
    if (!s || !D.elementFromPoint || s.classList.contains('kyb-hide')) return;
    try {
      var r = s.getBoundingClientRect(), vw = D.documentElement.clientWidth || W.innerWidth;
      if (!r.width) return;
      // 今どちらにいても、右下と左下（左右反対の位置）を計算で出す
      var gap = dodgeState === 'left' ? r.left : vw - r.right;
      var right = vw - gap - r.width, left = gap;
      if (!blockedAt(right, r.top, r.width, r.height)) setDodge('');
      else if (!blockedAt(left, r.top, r.width, r.height)) setDodge('left');
      else setDodge('hide');
    } catch (e) {}
  }
  K.dodgeStamp = dodge;
  var dodgeTimer = 0;
  function dodgeSoon() {
    if (dodgeTimer || !ui.stamp) return;
    dodgeTimer = setTimeout(function () {
      var raf = W.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
      raf(function () { dodgeTimer = 0; dodge(); });
    }, 80);
  }
  function watchStamp() {
    if (!ui.stamp) return;
    try {
      W.addEventListener('resize', dodgeSoon, { passive: true });
      W.addEventListener('orientationchange', dodgeSoon, { passive: true });
      D.addEventListener('scroll', dodgeSoon, { passive: true, capture: true });
      if (W.visualViewport) W.visualViewport.addEventListener('resize', dodgeSoon);
    } catch (e) {}
    try {
      if (typeof W.MutationObserver !== 'function') return;
      var mine = function (n) { return n && (ui.stamp.contains(n) || (ui.bubble && ui.bubble.contains(n))); };
      new MutationObserver(function (list) {
        if (dodgeTimer) return;
        for (var i = 0; i < list.length; i++) if (!mine(list[i].target)) { dodgeSoon(); return; }
      }).observe(D.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style', 'open', 'disabled'] });
    } catch (e) {}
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
    // 吹き出しも ボタンに かぶるなら 上下の もう片方へ。どちらも かぶるなら 短く（1.6 秒）
    try {
      var top = opts.pos === 'top', hit = function () { var r = b.getBoundingClientRect(); return blockedAt(r.left, r.top, r.width, r.height); };
      if (hit()) {
        b.classList.toggle('kyb-top-pos', !top);
        if (hit()) { b.classList.toggle('kyb-top-pos', top); ms = Math.min(ms, 1600); }
      }
    } catch (e) {}
    sayTimer = setTimeout(function () { b.classList.remove('kyb-show'); }, ms);
  };
  K.hush = function () { clearTimeout(sayTimer); if (ui.bubble) ui.bubble.classList.remove('kyb-show'); };

  /* ---------- 記録の引き継ぎ（KyuppoBrand.records） ----------
   * KYUPPO_KEYS：キュッポ工房のゲームが localStorage に置くキーの許可リスト（ここに無いキーは出さない・入れない）。
   *  - 勉強アプリ（otsu4-rpg など）のキーは入れない（別に作っているアプリ）。
   *  - キュッポケのカレンダーの予定（ichinyan-bowl-cal）は個人の予定なので、出さない・入れない・消さない（オーナーの決まり）。 */
  var KEYS = [
    { id: 'kyuppoke', name: 'キュッポのころりんポケット', prefix: ['ichinyan-bowl-'], skip: ['ichinyan-bowl-ghost'] },
    { id: 'tenohira-meiro', name: '手のひら迷路', keys: ['meiro.save', 'meiro.settings', 'meiro.tut', 'meiro.balls'], prefix: ['meiro.'] },
    { id: 'iro-kasane', name: 'いろかさね', keys: ['irokasane_state', 'irokasane_daily'], prefix: ['irokasane_'] },
    { id: 'atama', name: 'あたまの たいそう・記憶の部屋・計算ドミノ・一筆書きパズル（4本で共通）', games: ['nou-tore', 'kioku-no-heya', 'keisan-domino', 'hitofude'], keys: ['atama.v1'], prefix: ['atama.'] },
    { id: 'tsumiage-tower', name: 'タワースタック', prefix: ['tsumiage-tower.'] },
    { id: 'ippun-shop', name: '1分酒場', prefix: ['ippun-shop.'] },
    { id: 'kotoba-tsunagi', name: '縛りしりとり', prefix: ['kotoba-tsunagi.'] },
    { id: 'puchi-ikusei', name: '竜の巣', prefix: ['puchi-ikusei.'] },
    { id: 'hima', name: 'むかしの共通の記録（タワースタック・1分酒場・縛りしりとり・竜の巣）', games: ['tsumiage-tower', 'ippun-shop', 'kotoba-tsunagi', 'puchi-ikusei'], keys: ['hima.v1'] },
    { id: 'kyuppo-ofuro', name: 'キュッポのおふろ', prefix: ['ofuro.'] },
    { id: 'tsumitsumi-kyuppo', name: 'つみつみキュッポ', prefix: ['tsumitsumi.'] },
    { id: 'korokoro-gattai', name: 'ころころ合体', prefix: ['korokoro.'] },
    { id: 'hippari-kyuppo', name: 'ひっぱりキュッポ', prefix: ['hippari.'] },
    { id: 'sentaku-biyori', name: 'キュッポのせんたく日和', prefix: ['sentaku-biyori.'] },
    { id: 'sangaku-meguri', name: 'キュッポの算額めぐり', prefix: ['sangaku-meguri.'] },
    { id: 'hirameki-lab', name: 'キュッポのひらめきラボ', prefix: ['hirameki.'] },
    { id: 'matchbou', name: 'マッチ棒パズル', prefix: ['matchbou.'] },
    { id: 'tashite-ten', name: 'テンスクエア', prefix: ['tashite-ten.'] },
    { id: 'suuji-tsunagi', name: 'ナンバーパス', prefix: ['suuji-tsunagi.'] },
    { id: 'ten-puzzle', name: 'メイクテン', prefix: ['ten-puzzle.'] },
    { id: 'machiawase-kyuppo', name: 'まちあわせキュッポ', prefix: ['machiawase.'] }
  ];
  W.KYUPPO_KEYS = KEYS;
  /* 決して出さないキー：カレンダー（個人の予定）・勉強アプリ・キット自身の控え */
  var NEVER = [/^ichinyan-bowl-cal(?:$|[-_.:])/, /calendar/i, /^(?:otsu4|eisei|unkan|takken|fp3|denko|seibi)/i, /^kyuppo[.:]/];
  var KEY_OK = /^[\x21-\x7e]{1,80}$/;
  function gameOfKey(k) {
    if (typeof k !== 'string' || !KEY_OK.test(k)) return null;
    for (var i = 0; i < NEVER.length; i++) if (NEVER[i].test(k)) return null;
    for (var j = 0; j < KEYS.length; j++) {
      var g = KEYS[j];
      if (g.skip && g.skip.indexOf(k) >= 0) return null;
      if (g.keys && g.keys.indexOf(k) >= 0) return g;
      if (g.prefix) for (var n = 0; n < g.prefix.length; n++) if (k.length > g.prefix[n].length && k.indexOf(g.prefix[n]) === 0) return g;
    }
    return null;
  }
  function store() { try { var s = W.localStorage; return s || null; } catch (e) { return null; } }
  var BACKUP_KEY = 'kyuppo.backup.prev', FMT = 'KW1:';
  function err(code, msg) { var e = new Error(msg); e.code = code; return e; }
  function b64u(bytes) {
    var s = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(t) {
    t = t.replace(/-/g, '+').replace(/_/g, '/');
    while (t.length % 4) t += '=';
    var s = atob(t), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function pipe(bytes, Stream, kind) {
    var cs = new Stream(kind);
    var w = cs.writable.getWriter(), no = function () {};
    w.write(bytes).catch(no); w.close().catch(no);
    return new Response(cs.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function canZip() { return typeof W.CompressionStream === 'function' && typeof W.Response === 'function'; }
  function canUnzip() { return typeof W.DecompressionStream === 'function' && typeof W.Response === 'function'; }

  var R = K.records = {
    games: KEYS,
    backupKey: BACKUP_KEY,
    gameOf: gameOfKey,
    isGameKey: function (k) { return !!gameOfKey(k); },
    /* この端末にある、許可リストのキーをぜんぶ { key: 文字列 } で */
    collect: function () {
      var s = store(), out = {};
      if (!s) return out;
      var ks = [];
      for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k != null) ks.push(k); }
      ks.sort().forEach(function (k) {
        if (!gameOfKey(k)) return;
        var v = s.getItem(k);
        if (typeof v === 'string') out[k] = v;
      });
      return out;
    },
    /* キーをゲームごとにまとめる → [{ game, keys:[…] }] */
    group: function (obj) {
      var by = {}, list = [];
      Object.keys(obj).sort().forEach(function (k) {
        var g = gameOfKey(k); if (!g) return;
        if (!by[g.id]) { by[g.id] = { game: g, keys: [], bytes: 0 }; list.push(by[g.id]); }
        by[g.id].keys.push(k); by[g.id].bytes += String(obj[k]).length;
      });
      list.sort(function (a, b) { return KEYS.indexOf(a.game) - KEYS.indexOf(b.game); });
      return list;
    },
    /* { key: 文字列 } → 'KW1:z…'（圧縮）／'KW1:p…'（圧縮なし） */
    /* { key: 文字列 } → 'KW1:z…'（圧縮）／'KW1:p…'（圧縮なし）。中身はゲーム id ごと：{ v:1, at, n, g:{ <id>:{ key: 文字列 } } }
     * opt.only = [ゲーム id …] でそのゲームの分だけ（形は docs/kw1-format.md） */
    encode: function (obj, opt) {
      var g = {}, n = 0, only = opt && opt.only;
      Object.keys(obj || {}).sort().forEach(function (x) {
        var gm = gameOfKey(x);
        if (!gm || typeof obj[x] !== 'string' || (only && only.indexOf(gm.id) < 0)) return;
        (g[gm.id] = g[gm.id] || {})[x] = obj[x]; n++;
      });
      var json = JSON.stringify({ v: 1, at: new Date().toISOString(), n: n, g: g });
      var bytes = new TextEncoder().encode(json);
      var plain = function () { return FMT + 'p' + b64u(bytes); };
      if (!(opt && opt.plain) && canZip()) {
        return pipe(bytes, W.CompressionStream, 'deflate').then(function (z) { return FMT + 'z' + b64u(z); }, plain);
      }
      return Promise.resolve(plain());
    },
    /* コード（前後の文やすき間・改行が入っていてもよい）→ { at, keys:{…}, dropped:[…] }。だめなら e.code つきの Error */
    decode: function (text) {
      return Promise.resolve().then(function () {
        text = String(text == null ? '' : text);
        var m = /KW(\d+):\s*([zp])\s*([A-Za-z0-9_\-\s]+)/.exec(text);
        if (!m) {
          if (/KQ\d-/.test(text)) throw err('kq', 'キュッポケの中の「引き継ぎコード」です。キュッポケの中の引き継ぎから入れてください。');
          if (/KW\d+:/.test(text)) throw err('broken', 'コードがとちゅうで切れているようです。もう一度、さいごまでコピーしてください。');
          throw err('format', 'キュッポ工房の記録のコード（KW1: で始まる文字）が見つかりません。');
        }
        if (m[1] !== '1') throw err('version', 'このコードは新しい形です。このページを開きなおしてから、もう一度ためしてください。');
        var body = m[3].replace(/\s+/g, ''), bytes;
        try { bytes = unb64u(body); } catch (e) { throw err('broken', 'コードがとちゅうで切れているか、こわれています。もう一度、さいごまでコピーしてください。'); }
        var next = m[2] === 'z'
          ? (canUnzip() ? pipe(bytes, W.DecompressionStream, 'deflate').catch(function () { throw err('broken', 'コードがとちゅうで切れているか、こわれています。もう一度、さいごまでコピーしてください。'); })
                        : Promise.reject(err('nounzip', 'このブラウザではこのコードを読めません。新しい Safari か Chrome で開いてください。')))
          : Promise.resolve(bytes);
        return next.then(function (raw) {
          var o;
          try { o = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)); } catch (e) { throw err('broken', 'コードがとちゅうで切れているか、こわれています。もう一度、さいごまでコピーしてください。'); }
          var isObj = function (x) { return !!x && typeof x === 'object' && !Array.isArray(x); };
          if (!isObj(o) || o.v !== 1 || !isObj(o.g)) throw err('broken', 'コードの中身がキュッポ工房の記録の形ではありません。');
          var keys = {}, dropped = [], total = 0;
          Object.keys(o.g).forEach(function (id) {
            var part = o.g[id];
            if (!isObj(part)) { dropped.push(id); return; }
            Object.keys(part).forEach(function (x) {
              total++;
              var gm = gameOfKey(x);
              if (gm && gm.id === id && typeof part[x] === 'string' && part[x].length <= 4000000) keys[x] = part[x]; else dropped.push(x);
            });
          });
          if (typeof o.n === 'number' && o.n !== total) throw err('broken', 'コードの中身が足りません。もう一度、さいごまでコピーしてください。');
          if (!Object.keys(keys).length) throw err('empty', 'このコードには、入れられるゲームの記録がありません。');
          return { at: typeof o.at === 'string' ? o.at : '', keys: keys, dropped: dropped };
        });
      });
    },
    /* 入れる：キーごとに置きかえ。前の値を kyuppo.backup.prev に1回分だけ控える（元に戻す用） */
    apply: function (keys) {
      var s = store();
      if (!s || !storageWorks()) throw err('nostorage', 'この開き方では記録を保存できません（プライベートモードなど）。Safari のふつうのタブで開いてください。');
      var prev = {}, list = Object.keys(keys).filter(function (k) { return gameOfKey(k) && typeof keys[k] === 'string'; });
      list.forEach(function (k) { var v = s.getItem(k); prev[k] = typeof v === 'string' ? v : null; });
      try { s.setItem(BACKUP_KEY, JSON.stringify({ v: 1, at: new Date().toISOString(), k: prev })); }
      catch (e) { throw err('full', '保存する場所が足りないため、入れられませんでした。'); }
      var done = 0;
      try { list.forEach(function (k) { s.setItem(k, keys[k]); done++; }); }
      catch (e) { R.undo(); throw err('full', '保存する場所が足りないため、入れられませんでした（元のままです）。'); }
      return done;
    },
    hasUndo: function () { var s = store(); try { return !!(s && s.getItem(BACKUP_KEY)); } catch (e) { return false; } },
    undoInfo: function () { var s = store(); try { var o = JSON.parse(s.getItem(BACKUP_KEY)); return o && o.k ? o : null; } catch (e) { return null; } },
    /* 元に戻す：控えの値にもどす（無かったキーは消す）。控えは消す */
    undo: function () {
      var s = store(), o = R.undoInfo();
      if (!s || !o) return 0;
      var n = 0;
      Object.keys(o.k).forEach(function (k) {
        if (!gameOfKey(k)) return;
        if (o.k[k] === null) s.removeItem(k); else s.setItem(k, String(o.k[k]));
        n++;
      });
      s.removeItem(BACKUP_KEY);
      return n;
    }
  };

  /* ---------- 記録が消えやすい開き方の見分け（あやしいときは出さない） ---------- */
  function storageWorks() {
    var s = store();
    if (!s) return false;
    try { var t = 'kyuppo.t'; s.setItem(t, '1'); var ok = s.getItem(t) === '1'; s.removeItem(t); return ok; } catch (e) { return false; }
  }
  function inAppBrowser() {
    var ua = (W.navigator && navigator.userAgent) || '';
    // アプリの名前が UA に入るもの（LINE・Instagram・Facebook・X・TikTok・WeChat・KakaoTalk・Yahoo!・Google アプリ〔iPhone〕など）
    if (/\bLine\/\d|Instagram|FBAN\/|FBAV\/|FB_IAB|MicroMessenger|KAKAOTALK|Twitter for|TwitterAndroid|musical_ly|BytedanceWebview|TikTok|Snapchat|Pinterest|YJApp-|\bGSA\/\d.*Mobile\//i.test(ua)) return true;
    // iPhone・iPad の アプリの中の画面（WKWebView）は UA に「Safari/」が無い。ホーム画面のアイコンから開いたとき（standalone）は除く
    var ios = /iPhone|iPad|iPod/.test(ua);
    if (ios && /AppleWebKit/.test(ua) && !/Safari\//.test(ua) && navigator.standalone !== true) return true;
    return false;
  }
  K.storageRisk = function () {
    if (!storageWorks()) return 'nostorage';
    if (inAppBrowser()) return 'inapp';
    return '';
  };
  var HINT_TEXT = {
    nostorage: '記録が保存されない開き方です。Safariで開いてホーム画面に追加すると記録が残ります',
    inapp: 'アプリの中のブラウザでは記録が消えることがあります。Safariで開いてホーム画面に追加すると記録が残ります'
  };
  var memSeen = {};
  function hintSeen(kind) {
    if (memSeen[kind]) return true;
    try { if (W.localStorage.getItem('kyuppo.hint') === kind) return true; } catch (e) {}
    try { if (W.sessionStorage.getItem('kyuppo.hint') === kind) return true; } catch (e) {}
    return false;
  }
  function markHint(kind) {
    memSeen[kind] = true;
    try { W.localStorage.setItem('kyuppo.hint', kind); } catch (e) {}
    try { W.sessionStorage.setItem('kyuppo.hint', kind); } catch (e) {}
  }
  function showRiskHint() {
    if (K.noHint || ui.hint) return;
    var kind = K.storageRisk();
    if (!kind || hintSeen(kind)) return;
    markHint(kind);
    var h = ui.hint = el('div', 'kyb-hint kyb-hint-' + kind);
    h.setAttribute('role', 'note');
    h.appendChild(el('span', 'kyb-hint-text', HINT_TEXT[kind]));
    if (!onBackupPage()) {
      var a = el('a', 'kyb-hint-link', 'くわしく');
      a.href = K.backupUrl();
      a.addEventListener('click', function (e) { if (K.openRecords) { e.preventDefault(); if (h.parentNode) h.parentNode.removeChild(h); K.openRecords(); } });
      h.appendChild(a);
    }
    var x = el('button', 'kyb-hint-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', '案内をとじる');
    x.onclick = function () { if (h.parentNode) h.parentNode.removeChild(h); };
    h.appendChild(x);
    try { if (ui.bar) { var bt = Math.round(ui.bar.getBoundingClientRect().bottom + 6); if (bt > 8 && bt < 200) h.style.top = bt + 'px'; } } catch (e) {}
    D.body.appendChild(h);
  }

  /* ---------- ゲームの中の「記録のひきつぎ」パネル（ページを はなれない） ----------
   * iPhone のホーム画面のアイコンは、アイコンごとに記録の置き場所が別。アイコンの外（一覧・backup.html）へ行くと
   * また別の置き場所になるので、ゲームのページの中で 出す・入れる ができるようにする。KyuppoBrand.openRecords() */
  var ICON_NOTE = 'ホーム画面のアイコンごとに記録は別々に保存されます。同じゲームはいつも同じアイコンから開いてください。アイコンを変えるときは、ここでコードを出して、新しい方で入れてください';
  K.iconNote = ICON_NOTE;
  function myGroups() {
    var id = gameId(), out = [];
    KEYS.forEach(function (g) { if (g.id === id || (g.games && g.games.indexOf(id) >= 0)) out.push(g.id); });
    return out;
  }
  function gameTitle() {
    var gs = myGroups(); if (!gs.length) return '';
    var id = gameId();
    for (var i = 0; i < KEYS.length; i++) if (KEYS[i].id === id) return KEYS[i].name;
    return D.title ? String(D.title).split(/[—|｜\-–]/)[0].trim() : 'このゲーム';
  }
  function when(iso) {
    var d = new Date(iso); if (!iso || isNaN(d)) return '';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function btn(text, cls) { var b = el('button', 'kyb-pbtn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; return b; }
  function closePanel() {
    var p = ui.panel; if (!p) return;
    ui.panel = null;
    if (p.parentNode) p.parentNode.removeChild(p);
    D.documentElement.classList.remove('kyb-panel-open');
    if (ui.panelBack && ui.panelBack.focus) try { ui.panelBack.focus(); } catch (e) {}
  }
  K.closeRecords = closePanel;
  K.openRecords = function () {
    if (ui.panel || !D.body) return;
    ui.panelBack = D.activeElement;
    var mine = myGroups(), title = gameTitle();
    var bg = ui.panel = el('div', 'kyb-panel-bg');
    var p = el('div', 'kyb-panel');
    p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); p.setAttribute('aria-label', '記録のひきつぎ');
    bg.appendChild(p);
    bg.addEventListener('click', function (e) { if (e.target === bg) closePanel(); });
    var head = el('div', 'kyb-phead');
    head.appendChild(el('b', null, '記録のひきつぎ'));
    var x = btn('×', 'kyb-px'); x.setAttribute('aria-label', 'とじる'); x.onclick = closePanel;
    head.appendChild(x);
    p.appendChild(head);
    var body = el('div', 'kyb-pbody'); p.appendChild(body);
    var risk = K.storageRisk();
    if (risk) body.appendChild(el('p', 'kyb-pwarn', HINT_TEXT[risk]));
    body.appendChild(el('p', 'kyb-pnote', ICON_NOTE));

    /* 出す */
    body.appendChild(el('h3', null, 'コードを出す'));
    var outRow = el('div', 'kyb-prow'), outMsg = el('p', 'kyb-pmsg'), outBox = el('div', 'kyb-pout');
    var bMine = btn((title ? title : 'このゲーム') + 'のコード'), bAll = btn('ぜんぶのゲームのコード', 'kyb-sub');
    if (!mine.length) bMine.style.display = 'none';
    outRow.appendChild(bMine); outRow.appendChild(bAll);
    body.appendChild(outRow);
    var outTa = el('textarea', 'kyb-pta'); outTa.readOnly = true; outTa.setAttribute('aria-label', '記録のコード');
    var outBtns = el('div', 'kyb-prow'), bCopy = btn('コピー'), bFile = btn('ファイルで保存', 'kyb-sub');
    outBtns.appendChild(bCopy); outBtns.appendChild(bFile);
    outBox.appendChild(outTa); outBox.appendChild(outBtns);
    outBox.hidden = true; outMsg.hidden = true;
    body.appendChild(outMsg); body.appendChild(outBox);
    function say(m, text, bad) { m.textContent = text || ''; m.hidden = !text; m.className = 'kyb-pmsg' + (bad ? ' kyb-bad' : ''); }
    function makeCode(only) {
      outBox.hidden = true; outTa.value = '';
      var data = R.collect(), gs = R.group(data).filter(function (g) { return !only || only.indexOf(g.game.id) >= 0; });
      if (!gs.length) { say(outMsg, only ? 'このゲームの記録は、まだ ありません。' : 'まだ 記録が ありません。', true); return; }
      say(outMsg, gs.map(function (g) { return g.game.name; }).join('・') + '（記録 ' + gs.reduce(function (a, g) { return a + g.keys.length; }, 0) + ' こ）');
      R.encode(data, { only: only }).then(function (code) { outTa.value = code; outBox.hidden = false; outTa.setAttribute('data-only', only ? only.join(',') : ''); },
        function () { say(outMsg, 'コードを作れませんでした。', true); });
    }
    bMine.onclick = function () { makeCode(mine); };
    bAll.onclick = function () { makeCode(null); };
    bCopy.onclick = function () {
      var v = outTa.value;
      function done(ok) { say(outMsg, ok ? 'コピーしました（' + v.length + ' 文字）。' : 'コピーできませんでした。上の文字を長押しして コピーしてください。', !ok); }
      function legacy() { try { outTa.focus(); outTa.select(); outTa.setSelectionRange(0, v.length); done(D.execCommand('copy')); } catch (e) { done(false); } }
      if (W.navigator && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(function () { done(true); }, legacy); else legacy();
    };
    bFile.onclick = function () {
      var d = new Date(), ymd = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
      var name = 'kyuppo-kiroku-' + (outTa.getAttribute('data-only') ? gameId() + '-' : '') + ymd + '.txt';
      try {
        var url = URL.createObjectURL(new Blob(['キュッポ工房 記録のひきつぎコード（' + when(d.toISOString()) + '）\n「記録」→「コードを入れる」に はりつけるか、このファイルを えらんでください。\n\n' + outTa.value + '\n'], { type: 'text/plain;charset=utf-8' }));
        var a = el('a'); a.href = url; a.download = name; D.body.appendChild(a); a.click(); a.parentNode.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        say(outMsg, 'ファイル（' + name + '）を保存しました。');
      } catch (e) { say(outMsg, 'ファイルにできませんでした。「コピー」を使ってください。', true); }
    };

    /* 入れる */
    body.appendChild(el('h3', null, 'コードを入れる'));
    var inTa = el('textarea', 'kyb-pta kyb-pin'); inTa.placeholder = 'KW1: で始まるコードを ここに はりつけ'; inTa.setAttribute('aria-label', '入れるコード');
    inTa.setAttribute('autocapitalize', 'off'); inTa.setAttribute('autocomplete', 'off'); inTa.spellcheck = false;
    body.appendChild(inTa);
    var inRow = el('div', 'kyb-prow'), bCheck = btn('中身を見る');
    var fileLbl = el('label', 'kyb-pbtn kyb-sub kyb-pfile', 'ファイルから読む'), fileIn = el('input');
    fileIn.type = 'file'; fileIn.accept = '.txt,.json,text/plain,application/json'; fileLbl.appendChild(fileIn);
    inRow.appendChild(bCheck); inRow.appendChild(fileLbl); body.appendChild(inRow);
    var inMsg = el('p', 'kyb-pmsg'); inMsg.hidden = true; body.appendChild(inMsg);
    var pv = el('div', 'kyb-pprev'); pv.hidden = true; body.appendChild(pv);
    var after = el('div', 'kyb-prow'); after.hidden = true;
    var bReload = btn('ゲームを開きなおす'); bReload.onclick = function () { try { location.reload(); } catch (e) {} };
    after.appendChild(bReload); body.appendChild(after);
    var undoBox = el('div', 'kyb-pundo'); body.appendChild(undoBox);
    var pending = null;
    function paintUndo() {
      undoBox.innerHTML = '';
      var o = R.undoInfo(); if (!o) return;
      undoBox.appendChild(el('span', null, (when(o.at) ? when(o.at) + ' に' : '前に') + 'コードを入れる前の記録に もどせます（1回分）。'));
      var b = btn('元に戻す', 'kyb-sub');
      b.onclick = function () {
        var n = R.undo(); paintUndo();
        say(inMsg, n ? '元に戻しました。「ゲームを開きなおす」で 反映されます。' : 'もどす記録が ありませんでした。', !n);
        after.hidden = !n;
      };
      undoBox.appendChild(b);
    }
    function check() {
      pending = null; pv.hidden = true; pv.innerHTML = ''; after.hidden = true;
      if (!inTa.value.trim()) { say(inMsg, 'コードを はりつけてください。', true); return; }
      say(inMsg, '');
      R.decode(inTa.value).then(function (r) {
        pending = r;
        var cur = R.collect(), ul = el('ul', 'kyb-plist');
        R.group(r.keys).forEach(function (g) {
          var has = g.keys.some(function (k) { return k in cur; }), same = g.keys.every(function (k) { return cur[k] === r.keys[k]; });
          var li = el('li', has && !same ? 'kyb-chg' : ''); li.setAttribute('data-game', g.game.id);
          li.appendChild(el('b', null, g.game.name));
          li.appendChild(el('span', null, '記録 ' + g.keys.length + ' こ ・ ' + (same ? '今と同じ' : has ? '今の記録は 置きかわります' : 'ここには まだ記録なし')));
          ul.appendChild(li);
        });
        pv.appendChild(el('p', 'kyb-psmall', (r.at ? when(r.at) + ' に出したコード。' : '') + 'ゲームごとに 今の記録が コードの記録に 置きかわります。入れる前の記録は 1回分 とっておきます。'));
        pv.appendChild(ul);
        var row = el('div', 'kyb-prow'), bApply = btn('この記録を入れる', 'kyb-red'), bCancel = btn('やめる', 'kyb-sub');
        bApply.onclick = function () {
          try {
            var n = R.apply(pending.keys);
            pending = null; pv.hidden = true; pv.innerHTML = '';
            say(inMsg, '記録を入れました（' + n + ' こ）。「ゲームを開きなおす」で 反映されます。');
            after.hidden = false;
          } catch (e) { say(inMsg, (e && e.message) || '入れられませんでした。', true); }
          paintUndo();
        };
        bCancel.onclick = function () { pending = null; pv.hidden = true; pv.innerHTML = ''; };
        row.appendChild(bApply); row.appendChild(bCancel); pv.appendChild(row);
        pv.hidden = false;
      }, function (e) { say(inMsg, (e && e.code && e.message) || 'コードを読めませんでした。', true); });
    }
    bCheck.onclick = check;
    fileIn.onchange = function () {
      var f = fileIn.files && fileIn.files[0]; if (!f) return;
      if (f.size > 8000000) { say(inMsg, 'ファイルが大きすぎます。', true); return; }
      var rd = new FileReader();
      rd.onload = function () { inTa.value = String(rd.result || ''); check(); };
      rd.onerror = function () { say(inMsg, 'ファイルを読めませんでした。', true); };
      rd.readAsText(f); fileIn.value = '';
    };
    paintUndo();
    body.appendChild(el('p', 'kyb-psmall', 'キュッポケのカレンダーの予定は うつしません（端末の中だけ）。コードは この端末の中だけで作り、どこにも送りません。'));
    D.body.appendChild(bg);
    D.documentElement.classList.add('kyb-panel-open');
    try { x.focus(); } catch (e) {}
  };
  D.addEventListener('keydown', function (e) { if (ui.panel && (e.key === 'Escape' || e.key === 'Esc')) closePanel(); });

  /* ---------- 記録を消されにくくする（使えるときだけ・静かに1回） ---------- */
  (function persistOnce() {
    try {
      var st = W.navigator && navigator.storage;
      if (!st || typeof st.persist !== 'function' || typeof st.persisted !== 'function') return;
      if (/Firefox\//.test(navigator.userAgent || '')) return; // Firefox は確認の画面が出るので呼ばない
      st.persisted().then(function (p) { if (!p) return st.persist(); }).then(function (r) { K.persisted = r; }, function () {});
    } catch (e) {}
  })();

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
