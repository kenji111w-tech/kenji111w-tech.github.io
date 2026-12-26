# KW1 記録コードの形（キュッポ工房 Web 版 → 各ゲームのアプリへ）

Web 版（`https://kenji111w-tech.github.io/<repo>/`）の記録を、ほかの開き方・ほかの端末・**これから作る各ゲームのアプリ**へうつすためのコード。
作るのも読むのも `kit/kyuppo-brand.js` の `KyuppoBrand.records`（`encode` / `decode` / `apply` / `undo`）。
出し入れの画面は 2つ：ゲームの帯の「記録」（ゲームの中のパネル。ホーム画面のアイコンの記録のまま）と、`/backup.html`。

## 1. 全体

```
KW1:<方式><本体>
```

| 部分 | 中身 |
|---|---|
| `KW1:` | 形の名前と版（1）。ちがう版（`KW2:` など）は「新しい形です」で断る |
| `<方式>` | `z`＝deflate（zlib 形式、RFC 1950。`CompressionStream('deflate')`）／`p`＝圧縮なし（`CompressionStream` が無いブラウザ） |
| `<本体>` | 下の JSON を UTF-8 にして（`z` は deflate して）**base64url**（`+`→`-`、`/`→`_`、`=` なし） |

- 読むときは、前後の文・空白・改行が入っていてもよい（`/KW(\d+):\s*([zp])\s*([A-Za-z0-9_\-\s]+)/` で探して、空白を消す）。ファイル（`kyuppo-kiroku-YYYYMMDD.txt`）は説明の文＋コード。
- キュッポケの中の `KQ2-…`（キュッポケだけの引き継ぎコード）は別物。KW1 の画面では「キュッポケの中の引き継ぎから入れてください」と案内する。

## 2. JSON（ゲーム id ごと）

```json
{
  "v": 1,
  "at": "2026-12-14T11:27:00.000Z",
  "n": 4,
  "g": {
    "hippari-kyuppo": { "hippari.clear": "[1,2,3]", "hippari.best": "{\"s\":12}" },
    "kyuppo-ofuro":   { "ofuro.best": "31" },
    "atama":          { "atama.v1": "{\"v\":1,\"games\":{…}}" }
  }
}
```

- `v`：1。`at`：出した時刻（ISO 8601）。`n`：`g` の中のキーの数の合計（足りなければ「切れている」で断る）。
- `g`：**ゲーム id → { localStorage のキー → 値（文字列そのまま） }**。値は Web 版が `localStorage` に入れていた文字列をそのまま（多くは JSON 文字列。中身の形は各ゲームのもの）。
- 読むときは、キーが許可リストにあって、しかも **そのキーのゲーム id と `g` の id が合うもの**だけ使う（合わないものは捨てる）。

## 3. ゲーム id とキー（許可リスト `KYUPPO_KEYS`）

| ゲーム id（`g` の名前） | ゲーム | キー（完全一致 / `頭…`＝その頭で始まるキー） |
|---|---|---|
| `kyuppoke` | キュッポのころりんポケット | `ichinyan-bowl-…`（**`ichinyan-bowl-cal` は入れない**、`ichinyan-bowl-ghost` も入れない。第3.74版の れんぞくチャレンジのいちばん良い回 `ichinyan-bowl-endless-v1` = `{"v":1,"best":{"s":点,"n":面の数,"hio":回数,"d":"YYYY-MM-DD"},"runs":遊んだ回数,"t":1}` も頭で入る） |
| `tenohira-meiro` | 手のひら迷路 | `meiro.save` `meiro.settings` `meiro.tut` `meiro.balls`（`meiro.…`） |
| `iro-kasane` | いろかさね | `irokasane_state` `irokasane_daily`（`irokasane_…`。`irokasane_daily`＝きょうの1問の 今日の1回の記録） |
| `atama` | あたまの たいそう・記憶の部屋・計算ドミノ・一筆書きパズル（**4本で1つのキー**） | `atama.v1`（`atama.…`）。中の `games.<id>` などに 4本の記録 |
| `tsumiage-tower` | タワースタック | `tsumiage-tower.…`（今は `tsumiage-tower.v2`） |
| `ippun-shop` | 1分酒場 | `ippun-shop.…`（`ippun-shop.v2`） |
| `kotoba-tsunagi` | 縛りしりとり | `kotoba-tsunagi.…`（`kotoba-tsunagi.v2`） |
| `puchi-ikusei` | 竜の巣 | `puchi-ikusei.…`（`puchi-ikusei.v2`） |
| `hima` | むかしの共通の記録（上の 4本） | `hima.v1`（古い形。4本は最初に読むとき ここから自分の分を取り出す） |
| `kyuppo-ofuro` | キュッポのおふろ | `ofuro.…` |
| `tsumitsumi-kyuppo` | つみつみキュッポ | `tsumitsumi.…` |
| `korokoro-gattai` | ころころ合体 | `korokoro.…` |
| `hippari-kyuppo` | ひっぱりキュッポ | `hippari.…` |
| `sentaku-biyori` | キュッポのせんたく日和 | `sentaku-biyori.…` |
| `sangaku-meguri` | キュッポの算額めぐり | `sangaku-meguri.…` |
| `hirameki-lab` | キュッポのひらめきラボ | `hirameki.…`（`hirameki.v1`） |
| `matchbou` | マッチ棒パズル | `matchbou.…`（`matchbou.v1`） |
| `tashite-ten` | テンスクエア | `tashite-ten.…`（`tashite-ten.v1`・今日の盤面の今日の1回 `tashite-ten.daily`） |
| `suuji-tsunagi` | ナンバーパス | `suuji-tsunagi.…`（`suuji-tsunagi.v1`） |
| `ten-puzzle` | メイクテン | `ten-puzzle.…`（`ten-puzzle.v1`） |
| `machiawase-kyuppo` | まちあわせキュッポ | `machiawase.…`（`machiawase.v1`） |

**決して入れないキー**（出さない・入れない・消さない）：

- キュッポケのカレンダーの予定 `ichinyan-bowl-cal`（と `ichinyan-bowl-cal-…`、名前に `calendar` を含むもの）。オーナーの決まり「個人のカレンダーは端末の中だけ（コードにもクラウドにも出さない）」。入れるときも、今の端末のカレンダーにはさわらない。
- 勉強アプリ（`otsu4…` `eisei…` `unkan…` `takken…` `fp3…` `denko…` `seibi…`）のキー。
- キット自身のキー（`kyuppo.…` `kyuppo:…`。例：`kyuppo.backup.prev`＝元に戻す用の控え、`kyuppo:xfer-id`＝キュッポケの端末 id）。

## 4. アプリが自分の分を取り出す方法

1. 文字から `KW1:` を探す → 方式 `z` なら base64url を戻して inflate（zlib）、`p` ならそのまま → UTF-8 の JSON。
2. `v === 1`、`g` がオブジェクト、`n` がキーの数と合うかを確かめる。
3. **自分のゲーム id** の `g[<id>]` だけ使う：
   - ふつうのゲーム：`g["hippari-kyuppo"]` など。
   - あたまの たいそう／記憶の部屋／計算ドミノ／一筆書きパズル：`g["atama"]["atama.v1"]` を JSON として読み、その中の自分の分（`games` の自分のゲームの id など）だけを取り出す。
   - タワースタック／1分酒場／縛りしりとり／竜の巣：まず `g["<repo>"]`（`…​.v2`）。無いときだけ `g["hima"]["hima.v1"]` から自分の分（Web 版の `fromLegacy` と同じ）。
   - キュッポケ：`g["kyuppoke"]` の `ichinyan-bowl-…`。`ichinyan-bowl-cal` があっても読まない（Web 版は入れない）。
4. 値は Web 版の `localStorage` の文字列。アプリの保存の形にうつすのはアプリ側（同じキー名でアプリの保存に入れると楽）。
5. 1つのゲームだけのコードは、ゲームの帯の「記録」→「<ゲーム名>のコード」か、`backup.html` の「出す記録」で選ぶ（`encode(data, { only: ['<id>'] })`）。ぜんぶ入りのコードでも、アプリは自分の id だけ読めばよい。

## 5. Web 版で入れるとき

- キーごとに置きかえ（コードに無いキー・ゲームは そのまま）。
- 置きかえる前の値を `kyuppo.backup.prev`（`{ v:1, at, k:{ key: 前の値 | null } }`）に 1回分とっておき、「元に戻す」で戻す（`null` のキーは消す）。
- 入れたあとは ゲームを開きなおすと反映される（パネルに「ゲームを開きなおす」）。

## 6. 例（JavaScript）

```js
async function readKW1(text, myId) {
  const m = /KW(\d+):\s*([zp])\s*([A-Za-z0-9_\-\s]+)/.exec(text);
  if (!m || m[1] !== '1') throw new Error('format');
  let b64 = m[3].replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  let bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  if (m[2] === 'z') bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const o = JSON.parse(new TextDecoder().decode(bytes));
  if (o.v !== 1 || !o.g) throw new Error('broken');
  return o.g[myId] || {};          // { localStorage のキー: 値 }
}
```

Swift なら `Data(base64Encoded:)`（base64url を戻してから）＋ zlib の inflate（`NSData.decompressed(using: .zlib)` は raw deflate なので、先頭 2 バイトと末尾 4 バイトを取って渡す）、Kotlin なら `java.util.zip.Inflater()`（zlib のまま読める）。
