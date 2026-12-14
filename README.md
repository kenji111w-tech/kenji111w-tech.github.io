# キュッポ工房 KYUPPO WORKS — ゲーム一覧（入口）

公開ページ：https://kenji111w-tech.github.io/

- ゲームのデータは `catalog.json` にまとめています（`catalog.js` は同じ内容を `window.KYUPPO_CATALOG` として読みこむためのもの）。
- 新しいゲームは `catalog.json` の `games` に1つ足して、`python3 tools/build_catalog.py` を実行するだけで一覧に出ます。
  - 項目：`id`・`name`・`genres`（`genres` の中から）・`desc`・`howto`（遊び方の要点1行）・`url`・`image`（縦長 2:3、webp、100KB以下）、任意で `badge`・`label`
- 「▶ チュートリアル」ボタンは `url` に `?tutorial=1` を付けて開きます。
- `?genre=パズル` のように開くと、そのジャンルで絞りこんだ状態になります。
- 確かめ：`python3 tests/test_portal.py`（空いているポートで自分でサーバーを立てる。前のように URL を渡してもよい）

## 記録のひきつぎ（backup.html）

- 全ゲーム同じ場所（kenji111w-tech.github.io）なので、`localStorage` も共通。`kit/kyuppo-brand.js` の許可リスト `KYUPPO_KEYS`（`KyuppoBrand.records`）にあるキーだけを `KW1:` コード（JSON → deflate → base64url。圧縮できないブラウザは `KW1:p`）にして出し入れする。
- 入れるときはキーごとに置きかえ。前の値は `kyuppo.backup.prev` に1回分とっておき「元に戻す」で戻せる。
- キュッポケのカレンダーの予定（`ichinyan-bowl-cal`）は個人の予定なので出さない・入れない・消さない。勉強アプリのキーも入れない。
- 中身はゲーム id ごと（`{v:1, at, n, g:{<id>:{key:値}}}`）。1つのゲームだけのコードも出せる。形とアプリでの読み方は `docs/kw1-format.md`。
- iPhone のホーム画面のアイコンはアイコンごとに記録が別なので、ゲームの帯の「記録」でゲームの中にパネルを開いて出し入れする（ページを はなれない）。
- **新しいゲームを足したら** `KYUPPO_KEYS` にそのゲームのキー（またはキーの頭 `prefix`）を足す。

## ブランドキット（各ゲームに 帯・刻印・キュッポの一言）

各ゲームの HTML に次の1行を入れるだけ（`</body>` の前でも `<head>` でも可）：

```html
<script src="https://kenji111w-tech.github.io/kit/kyuppo-brand.js" defer></script>
```

- **上の帯**：円形マーク＋「キュッポ工房」＋黄色い「ほかのゲーム」（→ `https://kenji111w-tech.github.io/?from=<ゲームのid>`。一覧ではそのカードに「いま遊んでいるゲーム」と出る）。
  - ゲームの中に空き場所 `<div id="other-games-slot"></div>` があれば、その中に入る（おすすめ。スタート画面の一番上などに置く）。
  - 無ければ画面の上に固定の帯（高さ 42px、`body` に同じだけ上の余白を足す。ゲーム中は消える）。
- **右下の刻印**：小さな円形（30px・さわれない）。`data-kyuppo-play` を付けた要素（ゲーム画面）が見えている間と、`KyuppoBrand.setPlaying(true)` の間は隠れる。
- **?tutorial=1**：一覧の「▶ チュートリアル」から開いたとき、ゲームが登録した `KyuppoBrand.onTutorial` を1回だけ呼ぶ（登録が無ければ何もしない。キットより前・後どちらで登録しても可）。
- **記録**：帯に小さな「記録」ボタン（ゲームの中に「記録のひきつぎ」パネル＝`KyuppoBrand.openRecords()`。リンク先は `backup.html?from=<id>`。帯に入りきらないときは出さない。`KyuppoBrand.noRecordsLink = true` で消せる）。
- **記録が消えやすい開き方の案内**：保存できない（プライベートモードなど）／アプリの中のブラウザ（LINE・Instagram など、iPhone の WKWebView）のときだけ、帯の下に小さな案内を1回（× でとじる・ゲーム中は出さない。`KyuppoBrand.noHint = true` で消せる）。`navigator.storage.persist()` も静かに1回よぶ（Firefox は確認が出るので よばない）。
- **キュッポの一言**：`KyuppoBrand.say("…")` で右下に数秒、吹き出し（さわれないので操作の邪魔にならない）。`say(text, { ms: 4000, pos: 'top' })` も可。
- **ゲームの id**：`<meta name="kyuppo-game" content="…">` か `KyuppoBrand.id`、無ければ URL のフォルダ名（`/iro-kasane/` → `iro-kasane`）。

ゲーム側は、キットが読めなくても（オフライン・読みこみ失敗）動くように書く：

```js
// キットより先に動いてよい。KyuppoBrand が無いときは何もしない
var K = window.KyuppoBrand = window.KyuppoBrand || {};
K.onTutorial = openHowto;                       // ?tutorial=1 のとき呼ばれる
if (/[?&]tutorial=1(&|$)/.test(location.search))  // キットが読めなかったときの予備
  addEventListener('load', function () { if (!K.ready) openHowto(); });
function kyuSay(t) { try { var k = window.KyuppoBrand; if (k && k.say) k.say(t); } catch (e) {} }
```

- 中身：`kit/kyuppo-brand.js`・`kit/kyuppo-brand.css`・`kit/kyuppo-mark.svg`（小さな円形マーク）・`kit/kyuppo-emblem.svg`（文字の一周するB）・`kit/kyuppo.svg`（キュッポ）。見本：`kit/demo.html`
- キットを直せば全部のゲームに反映（CSS は `?v=` でキットの版を付けて読む）。
- 確かめ：`python3 tests/test_kit.py`
- ゲームのテストでは `tools/kyuppo_kit_pw.py` を `tests/` に置き、`install()` すると、キットの URL を手元のファイルで返す（`KYUPPO_KIT=off` で「読めない」状態にする）。
- 組み込みの確かめ（帯・刻印・?tutorial=1・一言・キットなし）は `tools/kit_game_test_template.py` の `__CFG__` にゲームごとの設定を入れて、各ゲームの `tests/test_kyuppo_kit.py` にする（例：iro-kasane・tenohira-meiro）。
