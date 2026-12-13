from PIL import Image
import os
H='/home/claude/'
src={
 'kyuppoke':(H+'team/r_fiftyfour/store/images/play-phone/ja/01-title.png',0.0),
 'tenohira-meiro':(H+'brand/img/meiro.png',0.0),
 'iro-kasane':(H+'brand/img/iro.png',0.0),
 'nou-tore':(H+'nou-tore/shots/play-iro.png',0.0),
 'kioku-no-heya':(H+'nou-tore/shots/memory-look.png',0.0),
 'keisan-domino':(H+'nou-tore/shots/domino-play.png',0.0),
 'hitofude':(H+'nou-tore/shots/hitofude-play.png',0.0),
 'tsumiage-tower':('/tmp/cand/tsumiage-tower-home.png',0.0),
 'ippun-shop':('/tmp/cand/ippun-shop-play.png',0.0),
 'kotoba-tsunagi':('/tmp/cand/kotoba-tsunagi-home.png',0.0),
 'puchi-ikusei':('/tmp/cand/puchi-ikusei-play.png',0.0),
 'matchbou':(H+'kazu/shots/matchbou-play.png',0.0),
 'tashite-ten':(H+'kazu/shots/tashite-ten-play.png',0.0),
 'suuji-tsunagi':(H+'kazu/shots/suuji-tsunagi-play.png',0.0),
 'ten-puzzle':(H+'kazu/shots/ten-puzzle-play.png',0.0),
}
for r in ['otsu4-rpg','eisei-rpg','unkan-rpg','takken-rpg','fp3-rpg','denko-lab','seibi-lab']:
    src[r]=('/tmp/cand/%s.png'%r,0.0)
import sys
off=dict(a.split('=') for a in sys.argv[1:])
out='/home/claude/kenji111w-tech.github.io/img/games/'
for k,(p,t) in src.items():
    im=Image.open(p).convert('RGB'); w,h=im.size
    t=float(off.get(k,t))
    ch=int(w*1.5); y=int(min(max(0,(h-ch)*t),h-ch))
    im=im.crop((0,y,w,y+ch)).resize((360,540),Image.LANCZOS)
    im.save(out+k+'.webp','WEBP',quality=80,method=6)
    print(k,os.path.getsize(out+k+'.webp'))
