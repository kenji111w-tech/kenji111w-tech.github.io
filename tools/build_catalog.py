#!/usr/bin/env python3
"""catalog.json から catalog.js を作る（中身は同じ）。
新しいゲームは catalog.json の games に足して、これを実行するだけ:
    python3 tools/build_catalog.py
"""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
data = json.loads((root / 'catalog.json').read_text(encoding='utf-8'))
need = ['id', 'name', 'genres', 'desc', 'howto', 'url', 'image']
ids = set()
for g in data['games']:
    miss = [k for k in need if not g.get(k)]
    assert not miss, (g.get('id'), miss)
    assert g['id'] not in ids, g['id']; ids.add(g['id'])
    for x in g['genres']:
        assert x in data['genres'], (g['id'], x)
    assert (root / g['image']).exists(), g['image']
js = ('// 自動生成：tools/build_catalog.py（catalog.json と同じ内容）。直接は書きかえない\n'
      'window.KYUPPO_CATALOG = ' + json.dumps(data, ensure_ascii=False, indent=1) + ';\n')
(root / 'catalog.js').write_text(js, encoding='utf-8')
print('catalog.js:', len(data['games']), 'games')
