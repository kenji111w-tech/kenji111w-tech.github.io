/* キュッポ工房 ブランドキット（KYUPPO WORKS brand kit）
 * 各ゲームは次の1行を読むだけ：
 *   <script src="https://kenji111w-tech.github.io/kit/kyuppo-brand.js" defer></script>
 * - 上の帯（#other-games-slot があればその中）に 円形マーク＋「キュッポ工房」＋「ほかのゲーム」
 * - 右下に小さな円形の刻印（[data-kyuppo-play] の画面が出ている間・KyuppoBrand.setPlaying(true) の間は隠す）
 * - ?tutorial=1 で開かれたら KyuppoBrand.onTutorial() を1回呼ぶ（登録が無ければ何もしない）
 * - KyuppoBrand.say("…") でキュッポの小さな吹き出し
 * - 記録の引き継ぎ：KyuppoBrand.records（ゲームごとの保存キーの許可リスト KYUPPO_KEYS と、KW1: コードの出し入れ）。
 *   ページは PORTAL/backup.html「記録のひきつぎ」。帯に「記録」ボタン（入りきらないときは出さない）
 * - 記録が消えやすい開き方（保存できない・アプリの中のブラウザ）のときだけ、帯の下に小さな案内を1回
 * - navigator.storage.persist() を静かに1回（使えるときだけ）
 * 外部ライブラリなし。読めなくてもゲームは壊れない（ゲーム側は KyuppoBrand が無くても動くように書く）。 */
(function () {
  'use strict';
  var W = window, D = document;
  var K = W.KyuppoBrand = W.KyuppoBrand || {};
  if (K.ready) return; // 2回読まれても1回だけ
  K.version = '1.1.0';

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
      r.setAttribute('aria-label', '記録のひきつぎ（ほかの開き方・端末へ うつす）');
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

  /* ---------- 記録の引き継ぎ（KyuppoBrand.records） ----------
   * KYUPPO_KEYS：キュッポ工房のゲームが localStorage に置くキーの許可リスト（ここに無いキーは出さない・入れない）。
   *  - 勉強アプリ（otsu4-rpg など）のキーは入れない（別に作っているアプリ）。
   *  - キュッポケのカレンダーの予定（ichinyan-bowl-cal）は個人の予定なので、出さない・入れない・消さない（オーナーの決まり）。 */
  var KEYS = [
    { id: 'kyuppoke', name: 'キュッポのころりんポケット', prefix: ['ichinyan-bowl-'], skip: ['ichinyan-bowl-ghost'] },
    { id: 'tenohira-meiro', name: '手のひら迷路', keys: ['meiro.save', 'meiro.settings', 'meiro.tut', 'meiro.balls'], prefix: ['meiro.'] },
    { id: 'iro-kasane', name: 'いろかさね', keys: ['irokasane_state'] },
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
    { id: 'matchbou', name: 'マッチ棒パズル', prefix: ['matchbou.'] },
    { id: 'tashite-ten', name: 'テンスクエア', prefix: ['tashite-ten.'] },
    { id: 'suuji-tsunagi', name: 'ナンバーパス', prefix: ['suuji-tsunagi.'] },
    { id: 'ten-puzzle', name: 'メイクテン', prefix: ['ten-puzzle.'] }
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
    encode: function (obj, opt) {
      var k = {};
      Object.keys(obj || {}).forEach(function (x) { if (gameOfKey(x) && typeof obj[x] === 'string') k[x] = obj[x]; });
      var json = JSON.stringify({ v: 1, at: new Date().toISOString(), n: Object.keys(k).length, k: k });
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
          if (!o || typeof o !== 'object' || o.v !== 1 || !o.k || typeof o.k !== 'object' || Array.isArray(o.k)) throw err('broken', 'コードの中身がキュッポ工房の記録の形ではありません。');
          var keys = {}, dropped = [];
          Object.keys(o.k).forEach(function (x) {
            if (gameOfKey(x) && typeof o.k[x] === 'string' && o.k[x].length <= 4000000) keys[x] = o.k[x]; else dropped.push(x);
          });
          if (typeof o.n === 'number' && o.n !== Object.keys(o.k).length) throw err('broken', 'コードの中身が足りません。もう一度、さいごまでコピーしてください。');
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
    inapp: 'アプリの中のブラウザでは、記録が消えたり別になったりします。Safariで開いてホーム画面に追加すると記録が残ります'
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
