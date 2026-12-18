"""Crownless HD-2D pilgrim. Run with Python 3 + Pillow; no resampling at runtime.
Rows: front, left, right, rear. Cols: idle, stride A, passing, stride B.
All coordinates are pixels within a 48x64 cell. Pivot: (24, 58).
"""
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageChops, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/action-forest/crownless-hd2d-traveller.png'
# Sepia line art, pewter, amber edge light, weathered scarlet wool.
ink, deep, mid, rim, shine = '#211424','#393045','#74626a','#b7a693','#fff0cb'
oak, clay, buff, brass = '#4e2730','#8d4532','#c16b39','#f6b758'
blood, wine, red, fire, rose = '#421528','#721b35','#a52a3b','#d6413e','#ef7460'
skin, peach, shade = '#ed9964','#ffd192','#a9523c'


def paint(view, frame):
    im = Image.new('RGBA', (48,64))
    pen = ImageDraw.Draw(im)
    side, back = view == 'side', view == 'back'
    phase = (0, 1, 0, -1)[frame]
    lift = (0, 1, 0, 1)[frame]
    wind = (0, 1, 2, -1)[frame]
    def p(c,*xy): pen.polygon(xy, fill=c)
    def l(c,*xy): pen.line(xy, fill=c)
    def b(c,x,y,w,h): pen.rectangle((x,y,x+w-1,y+h-1), fill=c)
    def px(c,x,y): pen.point((x,y),fill=c)

    # Under-layer of fabric, legs, high folded boots.
    if not side:
        p(blood,16,24,30,23,34,43,33,46,29,44,26,47,16,45,11,47,12,43,4,45,11,37)
    for sign in (-1,1):
        x = 24 + (sign*(2 if frame==0 else (7*phase if phase else 1)) if side else sign*4)
        at = 57 - (3 if sign*phase<0 else (2 if frame==2 and sign==-1 else 0))
        knee = 24+4*sign
        if side:
            knee = 24+(sign*phase*4 if phase else sign)
            if frame == 2 and sign == -1:
                knee += 3
        elif at < 57:
            knee += sign
        p(ink,20,36,27,36,knee+3,46,x+2,at,x-2,at,knee-3,46)
        p(mid if sign>0 else deep,21,38,26,38,knee+2,45,x+1,at-6,x-1,at-6,knee-2,45)
        l(rim if sign>0 else mid,knee+1,42,knee+2,45,x+1,at-7)
        b(ink,x-3,at-8,7,4)
        b(clay,x-2,at-8,5,3)
        l(buff,x-2,at-8,x+2,at-8)
        px(brass,x+1,at-7)
        b(oak,x-2,at-4,5,4)
        b(clay,x,at-4,2,3)
        toe = x+3*(1 if side else sign)
        b(ink,min(toe,x)-2,at-1,8,2)
        px(rim,x+1,at-2)
        l(clay,x-1,at-1,toe+1,at-1)
        px(buff,toe,at-1)
    # Billowing cloak in profile, split and notched at the hem.
    def cloak():
        y=wind
        p(ink,19,20,29,20,26,31,22,39,18,48+y,17,45+y,13,48+y,13,44+y,
          7,46+y,8,42+y,4,43+y,5,39+y,12,33+y,16,26)
        p(wine,19,21,28,21,25,31,22,38,18,46+y,17,43+y,14,46+y,14,42+y,
          8,45+y,10,40+y,5,42+y,6,39+y,13,33+y)
        p(red,19,24,25,23,21,32,15,38+y,10,41+y,12,37+y,6,40+y,14,33+y)
        p(red,25,28,24,34,18,44+y,18,40+y,14,43+y,21,34)
        l(fire,17,29,13,35+y,9,37+y)
        l(blood,23,29,18,37+y,14,41+y)
        l(fire,24,32,21,38,19,42+y)
        l(blood,12,38+y,9,41+y)
        px(rose,16,32)
        # gold thread folded along the back
        l(buff,16,31,18,33,22,29,20,34,17,35,15,38+y)
        l(brass,16,37,19,33,18,29)
        l(brass,15,32,17,34,21,31)
        px(rose,10,38+y)
        px(shine,19,32)
    if not back:
        cloak()
    # Torso.
    p(ink,18,20,29,20,30,28,29,32,32,42,29,43,24,42,23,44,16,43,18,33)
    p(deep,19,21,29,21,28,32,30,41,24,40,23,42,18,41,20,33)
    p(mid,21,23,28,23,28,31,25,33,21,30)
    p(wine,19,35,29,35,30,41,26,41,25,38,24,42,18,42)
    l(red,21,36,20,41)
    l(red,28,36,29,40)
    l(ink,28,22,20,32)
    l(clay,29,22,21,32)
    l(buff,29,23,22,32)
    b(ink,18,32,12,4)
    b(oak,19,33,11,2)
    b(brass,23,33,3,2)
    px(oak,24,34)
    b(clay,18,34,4,4)
    b(buff,18,34,4,1)
    px(brass,20,35)
    # Sleeves swing opposite the hips.
    for sign in ((-1,1) if not side else (1,)):
        x=24 + (0 if side else sign*8)
        a=x + (-phase*6 if side else sign*(1 if phase*sign>0 else 0))
        e=(x+a)//2
        y=35+lift - (2 if sign*phase>0 else 0)
        p(ink,x-2,23,x+2,23,e+2,30,a+2,y+3,a-2,y+3,e-2,30)
        l(shade,x-1,25,e-1,30,a-1,y)
        l(skin,x,25,e,30,a,y)
        l(peach,x+1,25,e+1,30,a+1,y)
        p(oak,e-2,31,e+2,31,a+1,y+1,a-1,y+1)
        l(buff,e-2,31,e+2,31)
        l(clay,e+1,32,a+1,y)
        l(mid,a-1,y+2,a+1,y+2)
        p(ink,x-4,25,x-3,21,x,19,x+3,21,x+4,25,x+2,27,x-3,27)
        p(mid,x-3,25,x-2,22,x,20,x+2,22,x+3,25)
        p(rim,x,21,x+2,22,x+3,25,x,25)
        l(shine,x+1,21,x+2,23)
        l(brass,x-2,26,x+2,26)
    if back:
        cloak()
        # Diagonal enamel-edged scabbard crossing the cape.
        for dx in (-1,0,1):
            l(ink,17+dx,46+wind,30+dx,19)
        l(mid,17,45+wind,29,21)
        l(rim,18,45+wind,29,22)
        l(ink,29,21,32,15)
        l(brass,27,20,31,22)
        px(shine,31,22)
        b(brass,31,15,2,2)
    # Soft scarf roll.
    p(ink,17,18,29,18,30,21,26,24,22,25,17,22)
    p(wine,18,18,28,18,29,21,25,23,22,24,18,21)
    l(fire,18,20,23,22,28,20)
    l(red,19,19,27,19)
    if not back:
        b(brass,19,21,2,2)
        px(shine,20,21)
    # Hair and face are authored at 1:1, using different profiles per view.
    # Keys: outline, chestnut shadows, ash gold, light gold, warm rim and skin.
    palette=dict(k=ink,o='#61332e',a='#a26137',b='#d89044',c='#efb45b',
                 d='#ffda84',e='#fff0ab',f=shade,g=skin,h=peach,w=shine)
    hair=[
        '......kkk...kk....',
        '....kkdddkkkck....',
        '..kkcdddedddcbkk..',
        '...kcddeedccbcckk.',
        '..kdcbdccbddcbbbk.',
        '.kcbcbdbbcbbdcack.',
        '..kbabcaabacbbaakk',
        '.kaacbaaobbaaaook.',
        '..koaooaaaooaoak..',
        '...kaooaooaoook...',
        '....kkookookkk....',
    ]
    if back:
        hair += ['......kk.kk.......']
    elif side:
        hair[4:]=[
            '..kccbddddcbdccbk.',
            '.kbcabcdbcbacbabkk',
            '..kabacaabbbacafk.',
            '.kaoaaobaaagffghk.',
            '..koaooafgagghkhk.',
            '...kookofgggghkhhk',
            '....kkokofggghhhk.',
            '......kkofgggghhk.',
            '........kffggggk..',
            '.........kkkkkk...',
        ]
    else:
        hair[4:]=[
            '..kccbbddccbdccbk.',
            '.kbcabbcbccacbabkk',
            '..kbaacabaagcbgak.',
            '..kaoabfgafggfggk.',
            '..kagfgkggghgkhgk.',
            '..koffgkggghgkhfk.',
            '...kkffggghhhggk..',
            '.....kffggggghk...',
            '......kffggggk....',
            '.......kkkkkk.....',
        ]
    for j,row in enumerate(hair):
        for i,key in enumerate(row):
            if key!='.':
                px(palette[key],i+15,j+6+lift+(1 if back else 0))
    if not back:
        eyes = (29,) if side else (22,28)
        for x in eyes:
            b(ink,x,14+lift,1,2)
            px(shine,x-1,14+lift)
            l(oak,x-1,13+lift,x,13+lift)
        if not side:
            px(shade,25,17+lift)
    else:
        l('#6d382a',20,13+lift,22,17+lift)
        l('#c37b36',24,12+lift,23,15+lift)
        px('#ffdc91',26,11+lift)
    return im


def build():
    atlas=Image.new('RGBA',(192,256))
    for row,view in enumerate(('front','left','right','back')):
        for col in range(4):
            tile=paint('side' if row in (1,2) else view,col)
            if row==1:
                tile=ImageOps.mirror(tile)
            mask=tile.getchannel('A')
            border=mask
            for dx,dy in ((1,0),(0,1),(-1,0),(0,-1)):
                border=ImageChops.lighter(border,ImageChops.offset(mask,dx,dy))
            edge=ImageChops.subtract(border,mask)
            tile.paste(ink,(0,0,48,64),edge)
            assert tile.getbbox()[3]==59
            atlas.paste(tile,(col*48,row*64))
    atlas.save(OUT,optimize=True)
    if len(sys.argv)>1:
        atlas.resize((1152,1536),Image.Resampling.NEAREST).save(sys.argv[1])


if __name__=='__main__':
    build()
