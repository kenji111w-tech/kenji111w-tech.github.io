import asyncio
from playwright.async_api import async_playwright
R='http://127.0.0.1:8765/kenji111w-tech.github.io/'
def page(body,w,h,bg='transparent'):
    return f'<!doctype html><html><head><meta charset=utf-8><base href="{R}"><style>*{{margin:0;padding:0;box-sizing:border-box}}html,body{{width:{w}px;height:{h}px;background:{bg};overflow:hidden;font-family:"Noto Sans CJK JP",sans-serif}}</style></head><body>{body}</body></html>'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page()
        emb=open('/home/claude/kenji111w-tech.github.io/img/emblem.svg').read()
        for s,name in [(512,'icon-512'),(192,'icon-192'),(180,'apple-touch-icon')]:
            bg='transparent' if name!='apple-touch-icon' else '#17151F'
            await pg.set_viewport_size({'width':s,'height':s})
            await pg.set_content(page(f'<div style="width:{s}px;height:{s}px">{emb.replace("<svg ","<svg width=%d height=%d "%(s,s),1)}</div>',s,s,bg))
            await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'/home/claude/kenji111w-tech.github.io/icons/{name}.png',omit_background=(bg=='transparent'))
        s=512; inner=int(s*0.78)
        await pg.set_viewport_size({'width':s,'height':s})
        await pg.set_content(page(f'<div style="width:{s}px;height:{s}px;display:flex;align-items:center;justify-content:center;background:#17151F">{emb.replace("<svg ","<svg width=%d height=%d "%(inner,inner),1)}</div>',s,s,'#17151F'))
        await pg.wait_for_timeout(300)
        await pg.screenshot(path='/home/claude/kenji111w-tech.github.io/icons/icon-maskable-512.png')
        # OGP
        thumbs=['kyuppoke','tenohira-meiro','nou-tore','tsumiage-tower','ten-puzzle','otsu4-rpg']
        th=''.join(f'<img src="img/games/{t}.webp" style="width:120px;height:180px;object-fit:cover;border-radius:12px;border:2px solid #3A3548">' for t in thumbs)
        og=f'''<div style="width:1200px;height:630px;background:#0E0D13;display:flex;flex-direction:column;align-items:center;padding:40px 48px;gap:26px">
<div style="background:#F6F1E7;border-radius:28px;width:1104px;height:300px;display:flex;align-items:center;justify-content:center;gap:44px;position:relative">
 <div style="width:200px;height:200px;background:#C8322B;border-radius:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#F6F1E7;font-weight:900;font-family:'Noto Serif CJK JP',serif;line-height:1.04;box-shadow:inset 0 0 0 7px #C8322B,inset 0 0 0 10px #F6F1E7"><span style="font-size:44px">キュッポ</span><span style="font-size:78px">工房</span></div>
 <div style="display:flex;flex-direction:column;align-items:center"><img src="img/kyuppo.svg" style="width:150px"><div style="font-weight:900;font-size:24px;letter-spacing:8px;color:#17151F;margin-top:6px">KYUPPO WORKS</div></div>
 <div style="font-size:30px;font-weight:900;color:#17151F;line-height:1.5;margin-left:10px">ダウンロード不要<br><span style="color:#C8322B">すぐ遊べる</span><br>ゲームの工房</div>
</div>
<div style="display:flex;gap:18px;align-items:center">{th}<img src="img/emblem.svg" style="width:170px;height:170px;margin-left:16px"></div>
</div>'''
        await pg.set_viewport_size({'width':1200,'height':630})
        await pg.set_content(page(og,1200,630,'#0E0D13'))
        await pg.wait_for_timeout(800)
        await pg.screenshot(path='/tmp/og.png')
        await b.close()
asyncio.run(main())
