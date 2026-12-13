# キュッポ工房 KYUPPO WORKS — ゲーム一覧（入口）

公開ページ：https://kenji111w-tech.github.io/

- ゲームのデータは `catalog.json` にまとめています（`catalog.js` は同じ内容を `window.KYUPPO_CATALOG` として読みこむためのもの）。
- 新しいゲームは `catalog.json` の `games` に1つ足して、`python3 tools/build_catalog.py` を実行するだけで一覧に出ます。
  - 項目：`id`・`name`・`genres`（`genres` の中から）・`desc`・`howto`（遊び方の要点1行）・`url`・`image`（縦長 2:3、webp、100KB以下）、任意で `badge`・`label`
- 「▶ チュートリアル」ボタンは `url` に `?tutorial=1` を付けて開きます。
- `?genre=パズル` のように開くと、そのジャンルで絞りこんだ状態になります。
- 確かめ：1つ上のフォルダで `python3 -m http.server 8765` → `python3 tests/test_portal.py`
