"""Crownless A: seeded hand-coloured scenic geometry; Blender -> four independent GLBs.
Run: blender --background --factory-startup --python tools/blender/build_painted_valley.py
"""
from pathlib import Path
import bpy
import bmesh
from math import sin, cos, pi, sqrt, exp, atan2
from random import Random

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/models'
RNG = Random(73)
PACK = {}
PAL = {
    'grass': (0.30,0.35,0.125), 'dust': (0.55,0.425,0.29), 'stone': (0.37,0.32,0.266),
    'lightstone': (0.63,0.56,0.43), 'rock': (0.265,0.253,0.22), 'darkrock': (0.16,0.177,0.155),
    'bark': (0.17,0.093,0.046), 'goldleaf': (0.57,0.265,0.050), 'redleaf': (0.45,0.14,0.034),
    'shrub': (0.235,0.29,0.102), 'leaf': (0.305,0.38,0.145), 'deepgreen': (0.12,0.193,0.068),
    'water': (0.072,0.264,0.316), 'ripple': (0.47,0.715,0.73), 'blueglow': (0.03,0.67,0.89),
    'lamplight': (0.99,0.49,0.12), 'slate': (0.20,0.175,0.16), 'steel': (0.44,0.54,0.57),
    'roof': (0.28,0.11,0.058), 'linen': (0.62,0.51,0.31), 'mortared': (0.26,0.218,0.175),
    'flowers': (0.67,0.60,0.40), 'purple': (0.35,0.24,0.56), 'ash': (0.18,0.16,0.14),
    'moss': (0.29,0.31,0.114), 'far': (0.34,0.33,0.36), 'gold': (0.59,0.38,0.12)
}
EMIT = {'blueglow': 1.5, 'lamplight': 1.35}
BLUE = (0.345,0.65,0.77)

def paint(key, shade=1.0):
    return tuple(max(0,min(1,c*shade)) for c in PAL[key]) + (1,)

def packet(key, vs, fs, shade=1, smooth=False, perface=None):
    group = EMIT.get(key, 0)
    a,b,c,d = PACK.setdefault(group, ([],[],[],[]))
    n = len(a)
    a.extend((x,-z,y) for x,y,z in vs)
    b.extend(tuple(n+i for i in f) for f in fs)
    c.extend(perface or [paint(key,shade)]*len(fs))
    d.extend([smooth]*len(fs))

def box(key,x,y,z,w,h,d,a=0):
    c,s=cos(a),sin(a)
    pts=[(x+u*c-v*s,y+t,z+u*s+v*c) for t in (-h/2,h/2) for u,v in ((-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2))]
    packet(key,pts,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],RNG.uniform(.81,1.13))

def stone(key,x,y,z,sx,sy,sz,n=8,detail=.14,smooth=False):
    pts=[]; faces=[]; turn=RNG.random()*pi
    for layer,r in ((-.80,.52),(-.40,.97),(.44,.90),(.86,.49)):
        for i in range(n):
            a=2*pi*i/n+turn; j=r*RNG.uniform(1-detail,1+detail)
            pts.append((x+sx*cos(a)*j,y+sy*(layer+RNG.uniform(-detail,detail)),z+sz*sin(a)*j))
    faces.append(tuple(reversed(range(n))))
    for k in range(3):
        for i in range(n):
            j=(i+1)%n; a=k*n; b=(k+1)*n
            faces.append((a+i,a+j,b+j,b+i))
    faces.append(tuple(range(3*n,4*n)))
    tone=RNG.uniform(.83,1.16)
    packet(key,pts,faces,smooth=smooth,perface=[paint(key,tone*RNG.uniform(.95,1.05)) for _ in faces])

def tube(key,a,b,r1,r2,n=8):
    ax,ay,az=a; bx,by,bz=b
    v=(bx-ax,by-ay,bz-az)
    mag=sqrt(sum(q*q for q in v)) or 1
    ux,uy,uz=(q/mag for q in v)
    if abs(uy)<.9:
        z=sqrt(ux*ux+uz*uz) or 1
        e=(uz/z,0,-ux/z)
    else:
        z=sqrt(uy*uy+ux*ux) or 1
        e=(uy/z,-ux/z,0)
    f=(uy*e[2]-uz*e[1],uz*e[0]-ux*e[2],ux*e[1]-uy*e[0])
    pts=[]
    for p,r in ((a,r1),(b,r2)):
        for i in range(n):
            t=2*pi*i/n; pts.append(tuple(p[k]+r*(cos(t)*e[k]+sin(t)*f[k]) for k in range(3)))
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    for i in range(n):
        j=(i+1)%n; faces.append((i,j,n+j,n+i))
    packet(key,pts,faces,RNG.uniform(.85,1.14),smooth=True)

def tree(x,y,z,s,warm=False):
    base=(x,y,z); center=(x+.22*s,y+2.45*s,z+.07*s)
    tube('bark',base,center,.22*s,.09*s,9)
    for k in range(5):
        a=k*2.4; tip=(x+cos(a)*s*RNG.uniform(.7,1.7),y+RNG.uniform(2.4,3.7)*s,z+sin(a)*s)
        tube('bark',(x+.10*s,y+1.36*s,z),tip,.10*s,.027*s,6)
        for j in range(7):
            dx,dz=RNG.uniform(-.8,.8)*s,RNG.uniform(-.8,.8)*s
            dy=RNG.uniform(-.16,.58)*s
            mat=RNG.choice(('goldleaf','goldleaf','redleaf')) if warm else RNG.choice(('leaf','shrub','deepgreen'))
            stone(mat,tip[0]+dx,tip[1]+dy,tip[2]+dz,.62*s,.42*s,.57*s,7,.20,True)

def ground(w,d,cx,cz,y,seed,plaza=False):
    n=38 if w>15 else 30
    verts=[]; faces=[]; colors=[]
    for j in range(n+1):
        for i in range(n+1):
            x=cx-w/2+w*i/n; z=cz-d/2+d*j/n
            # A continuous, mostly flat playable surface with short ripples outside the trails.
            path=min(abs(x-(.30+.04*(6-z))),abs(x-(-.65+(.40*(z-3)))),abs(x-(1.1-.48*(z-3))))
            dh=.04*sin(x*2.3+z)+.025*cos(2*z-x)
            if not plaza: dh+=(1-exp(-path*path*.4))*(.12+.18*sin(x*.69)*cos(z*.71))
            verts.append((x,y+dh,z))
    pigment=[]
    for x,_,z in verts:
        path=min(abs(x-(.30+.04*(6-z))),abs(x-(-.65+(.49*(z-3)))),abs(x-(1.1-.52*(z-3))))
        patch=(sin(2.3*x+cos(3.1*z))+.7*cos(2.8*z+sin(x*3.4)))*.082
        mix=max(0,min(1,(1.00+patch-path)*3.6))
        if plaza: mix=.68+.21*cos(x*5)*sin(z*6)
        if z<-2 and abs(x)<.85 and not plaza: mix*=.44
        base=paint('grass',.85+patch+RNG.random()*.23)
        pathcolor=paint('dust',.86+patch+RNG.random()*.23)
        pigment.append(tuple(base[k]*(1-mix)+pathcolor[k]*mix for k in range(4)))
    for j in range(n):
        for i in range(n):
            a=j*(n+1)+i
            loop=(a,a+1,a+n+2,a+n+1)
            faces.append(loop); colors.append([pigment[v] for v in loop])
    packet('grass',verts,faces,smooth=True,perface=colors)

def arch(x,y,z,r,wall=.35,d=.65,key='lightstone',scale=1):
    # Individually tapered voussoirs; the opening is not filled by a rectangle.
    for i in range(17):
        a=i*pi/17+.014; b=(i+1)*pi/17-.014
        rr=r+wall*RNG.uniform(.88,1.1)
        vs=[]
        for zz in (z-d/2,z+d/2):
            for aa,rad in ((a,r),(b,r),(b,rr),(a,rr)):
                vs.append((x+cos(aa)*rad,y+sin(aa)*rad*scale,zz))
        packet(key,vs,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(2,3,7,6),(1,2,6,5),(0,4,7,3)],RNG.uniform(.78,1.17))
    for side in (-1,1):
        for i in range(5):
            box(key,x+side*(r+wall*.43),y-(i+.5)*.39,z,wall*1.32,.36,d*1.13,RNG.uniform(-.05,.05))

def rune(x,y,z,s):
    pts=[(x,y+s,z),(x+s*.57,y+s*.25,z),(x,y-s*.55,z),(x-s*.57,y+s*.25,z),(x,y+s,z),(x,y-s*.81,z)]
    for a,b in zip(pts,pts[1:]): tube('blueglow',a,b,.024*s,.024*s,5)

def scattering(w,d,cx,cz,density,wall=False):
    for i in range(density):
        x,z=RNG.uniform(cx-w/2,cx+w/2),RNG.uniform(cz-d/2,cz+d/2)
        dist=min(abs(x-(.30+.04*(6-z))),abs(x-(-.65+(.40*(z-3)))),abs(x-(1.1-.48*(z-3))))
        if dist < .88:
            if i%6==0: stone('lightstone',x,.015,z,.12,.05,.085,6)
            continue
        y=.10
        k=RNG.uniform(.05,.52)
        stone(RNG.choice(['grass','moss','shrub','rock','darkrock']),x,y,z,k,k*.52,k*.7,7,.21,True)
        if i%8==0:
            for j in range(3):
                h=RNG.uniform(.16,.37); q=x+j*.075
                tube('shrub',(q,y,z),(q+.045,y+h,z-.046),.016,.005,4)
                stone(RNG.choice(('flowers','flowers','purple')),q+.045,y+h,z-.046,.055,.028,.052,6)

def valley():
    ground(13.6,16.5,-1.2,3.6,0,20)
    # Ravine floor and layered erosion; front rocks remain traversable only on the plateau.
    box('water',6.0,-4.2,-5,31,.16,60)
    for i in range(64):
        z=RNG.uniform(-29,17); bank=RNG.choice((-1,1))
        x=(5.3 if bank<0 else 14)+RNG.uniform(-.55,.9)
        h=RNG.uniform(2.3,4.05)
        stone(RNG.choice(('darkrock','rock','stone')),x,-1.07-h/2,z,RNG.uniform(.9,1.68),h,RNG.uniform(.75,1.65),9,.22,True)
        if bank==1: stone('shrub',x,-.18,z,2.3,.32,1.35,8,.16,True)
    for i in range(120):
        x,z=RNG.uniform(5.8,13.65),RNG.uniform(-29,14); off=RNG.uniform(.05,.65)
        packet('ripple',[(x,-4.111,z),(x+.04,-4.11,z+off),(x+.075,-4.11,z+off*.7),(x+.035,-4.11,z-.12)],[(0,1,2,3)],RNG.uniform(.5,.82))
    # Broad deck follows the right-hand path; stacked masonry uses shaped arches.
    bridge_z=-3.20
    for ix in range(24):
        x=3.95+ix*.38
        for j in range(6):
            pz=bridge_z+(j-2.5)*.34
            box(RNG.choice(('stone','lightstone','lightstone')),x,.047,pz,.361,.12,.325,RNG.uniform(-.042,.042))
        for side in (-1,1):
            box('stone',x,.28,bridge_z+side*1.19,.36,.33,.23)
            if ix%4==0: box('lightstone',x,.55,bridge_z+side*1.19,.34,.40,.31)
    for x in (5.60,8.45,11.30):
        arch(x,-1.48,bridge_z+1.03,1.13,.27,.51,'stone',1.05)
    # Masonry ruin above the split. The blue rune marks the original route into battle.
    arch(2.35,1.94,-5.85,1.28,.41,.83,'lightstone',1.27)
    arch(-.68,1.42,-5.27,.77,.29,.62,'stone',1.28)
    rune(2.35,2.05,-6.34,.72)
    for i in range(31):
        x=RNG.uniform(-1.8,4.8); z=RNG.uniform(-7.3,-5.25)
        if 1.28<x<3.46: continue
        k=RNG.uniform(.17,.51)
        stone(RNG.choice(('stone','lightstone','moss')),x,.20,z,k,k*.59,k*.73,7)
    # Left quarry: distinct pale stone terraces and a small timber hoist.
    for row in range(4):
        for i in range(14):
            x=-4.7-i%5*.55; z=-2.65-(i//5)*.86-row*.91
            stone(RNG.choice(('stone','stone','lightstone')),x,row*.63-.25,z,.56,.77,.63,8,.23)
    for x in (-3.72,-2.35):
        tube('bark',(x,0,-2.25),(x,2.2,-2.25),.10,.083,6)
    tube('bark',(-4,2.23,-2.25),(-2.02,2.23,-2.25),.11,.09,6)
    tube('gold',(-3.32,.22,-2.25),(-3.32,2.25,-2.25),.018,.018,6)
    stone('lightstone',-3.32,.23,-2.25,.33,.29,.25)
    # Colour guides and surrounding trees frame the route without hiding the player.
    for x,y,z,s,w in [(-5.8,.08,5.4,1.02,1),(4.8,.10,1.2,.79,1),(-4.8,.25,-4.8,.72,1),
        (-3.0,.1,-7.1,.8,0),(3.9,.1,-8.5,.65,0),(12.0,.12,-8,.8,0),(14,-.06,-6,1.05,1)]:
        tree(x,y,z,s,w)
    scattering(12,14,-.8,3,275)
    # Hand-coloured brushstroke-like grass blades, batched into the same material mesh.
    for i in range(410):
        x,z=RNG.uniform(-6.6,4.65),RNG.uniform(-3.35,10)
        d=min(abs(x-(.30+.04*(6-z))),abs(x-(-.65+(.49*(z-3)))),abs(x-(1.1-.52*(z-3))))
        if d<.95: continue
        pigment=RNG.choice(('shrub','moss','deepgreen','grass','grass','gold'))
        for j in range(3):
            xx=x+j*.037; hh=RNG.uniform(.075,.25); c=RNG.uniform(-.09,.1)
            packet(pigment,[(xx-.015,.11,z),(xx+.014,.11,z),(xx+c,.11+hh,z-.04),
                (xx+.005,.11,z-.026),(xx+c,.11+hh,z-.041)],[(0,1,2),(0,3,4)],RNG.uniform(.72,1.06))
    # Distant castle and ridges, desaturated by the game camera's fog.
    for i in range(38):
        x=RNG.uniform(-33,34); z=RNG.uniform(-42,-27)
        sy=RNG.uniform(3.1,6.3); stone('far',x,-3.6,z,RNG.uniform(2.1,4.7),sy,RNG.uniform(1.6,3.2),11,.24,True)
    cx,cz=6.0,-24.0
    box('stone',cx,1.74,cz,5.4,2.8,4.2)
    for i in range(8):
        x=cx+(i-3.5)*.68
        box('lightstone',x,3.3,cz+2.0,.38,.43,.55)
        if i%2==0: box('darkrock',x,2.39,cz+2.12,.17,.54,.04)
        for j in range(4):
            box('stone',x+(j%2)*.13,.82+j*.45,cz+2.115,.64,.40,.06)
    for i,(dx,dz,h) in enumerate(((-2.4,-.2,4.5),(0,-1.2,6.8),(2.3,.21,4.6),(1.3,.6,3.7))):
        x=cx+dx; z=cz+dz
        tube('lightstone',(x,2.6,z),(x,h+2.4,z),.82,.71,11)
        tube('roof',(x,h+2.36,z),(x,h+4.32,z),.89,.057,11)
        for oy in (1.05,1.85): box('lamplight',x,h+oy*.07,z+.70,.14,.27,.03)
    return

def arena():
    ground(16,20,0,-2,-.11,1,True)
    # Battered flagstones, circular fighting space, open sunset through a broken screen of arches.
    for i in range(190):
        x,z=RNG.uniform(-7.7,7.7),RNG.uniform(-9.4,6.0)
        if abs(x)<6.3 and -6.2<z<3.1:
            stone(RNG.choice(('stone','lightstone','ash')),x,-.07,z,RNG.uniform(.25,.53),.095,RNG.uniform(.18,.43),7)
    for x,r in ((-5,1.24),(-1.7,1.45),(1.7,1.45),(5,1.24)):
        arch(x,2.2,-6.9,r,.52,1.06,'stone',1.2)
        rune(x,1.9,-7.47,.50)
    for x in (-7.2,7.25):
        for i in range(12):
            z=-8.9+i*1.19
            for j in range(3):
                stone('stone',x,j*.51+.1,z,.63,.45,.69,8,.21)
        tree(x,.1,-8,.75,True)
    for side in (-1,1):
        for i in range(20):
            x=side*RNG.uniform(4.9,7.5); z=RNG.uniform(-6.4,3.5)
            stone(RNG.choice(('moss','stone','ash')),x,.09,z,.34,.29,.33,8)
    for x in (-3.55,3.55):
        tube('bark',(x,0,-5.95),(x,1.32,-5.95),.13,.08)
        stone('blueglow',x,1.48,-5.95,.16,.26,.16,7,.15,True)

def sentinel():
    # Round boulders and sculpted seams, no unit-cube grid.
    for a in (-1,1):
        stone('darkrock',a*.53,.25,.03,.48,.33,.55,9)
        stone('rock',a*.53,.90,-.05,.40,.64,.36,9)
        stone('stone',a*.47,1.51,-.13,.43,.43,.43,8)
        stone('stone',a*1.02,2.44,.11,.59,.58,.52,9)
        stone('darkrock',a*1.40,1.92,.15,.34,.52,.33,8)
        stone('lightstone',a*1.60,1.29,.26,.40,.47,.39,9)
        stone('moss',a*1.15,2.80,.10,.28,.18,.38,8,.22)
    stone('rock',0,1.65,-.04,.80,.48,.48,10)
    stone('stone',0,2.29,-.02,1.03,.74,.64,10,.16)
    stone('lightstone',0,2.95,.09,.53,.50,.41,9)
    for x in (-.21,.21): stone('blueglow',x,3.005,.456,.12,.062,.04,8,.03,True)
    rune(0,2.28,.59,.29)
    for x in (-.55,.54): stone('moss',x,2.55,.46,.31,.20,.13,8,.17,True)

def forge():
    ground(18,18,.7,-.6,-.1,4,True)
    for i in range(150):
        x,z=RNG.uniform(-8,9),RNG.uniform(-6.4,7)
        stone(RNG.choice(('stone','dust','lightstone')),x,-.083,z,.29,.14,.28,7)
    for k,x in enumerate((-6.2,-2.65,2.0,6.6)):
        z=-4.9+sin(k)*.4; y=1.5
        box('linen',x,y,z,3.72,3,2.6)
        box('stone',x,.21,z,3.8,.42,2.66)
        for wx in (-1.65,0,1.65):
            tube('bark',(x+wx,.25,z+1.34),(x+wx,3.05,z+1.34),.08,.08,6)
        for wy in (.52,1.62,2.84): box('bark',x,wy,z+1.34,3.8,.14,.1)
        for i in range(4):
            for j in range(5):
                a=(i-1.5)*.47
                box('lamplight',x+a*.22+1.06,2.1+j*.083,z+1.36,.075,.07,.025)
        vs=[(x+u,yv,z+v) for u in (-2,2) for yv,v in ((2.95,-1.55),(4.35,0),(2.95,1.55))]
        packet('roof',vs,[(0,1,4,3),(1,2,5,4),(0,2,1),(3,4,5)])
    # Hearth, chimney and readable work surface beside the route.
    for j in range(5):
        for i in range(6):
            box('stone',2.75+(i-2.5)*.35,.19+j*.35,-2.29,.33,.32,.78)
    arch(2.75,.94,-1.83,.64,.25,.46,'lightstone',.92)
    stone('ash',2.75,.31,-1.5,.71,.23,.54,8)
    for i in range(9):
        a=i*2.4; s=.21+(i%3)*.09
        stone('lamplight',2.75+.37*cos(a),.39+s,-1.45+.26*sin(a),s*.57,s,s*.56,6,.25,True)
    box('bark',.8,.39,.0,1.48,.78,.65)
    box('steel',.8,.87,.0,1.53,.22,.71)
    stone('steel',.83,1.02,.01,.44,.14,.28,8)
    tree(-6.1,.05,-1.2,.78,True)
    tree(7.1,.03,-.9,.72,True)
    for x in (-4.15,4.25):
        tube('bark',(x,0,-1.4),(x,2.15,-1.4),.10,.07)
        stone('lamplight',x,1.83,-1.24,.14,.23,.13,8,.03,True)

def export(name, builder):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    PACK.clear()
    builder()
    for emission, (verts,faces,col,smooth) in PACK.items():
        mesh=bpy.data.meshes.new(name+' painted surfaces')
        mesh.from_pydata(verts,[],faces); mesh.update()
        attr=mesh.color_attributes.new(name='Paint',type='FLOAT_COLOR',domain='CORNER')
        for p,c,s in zip(mesh.polygons,col,smooth):
            p.use_smooth=s
            for j,li in enumerate(p.loop_indices): attr.data[li].color=c[j] if isinstance(c,list) else c
        mesh.color_attributes.active_color=attr
        obj=bpy.data.objects.new(name+(' lights' if emission else ' surfaces'),mesh)
        bpy.context.collection.objects.link(obj)
        m=bpy.data.materials.new(name+(' Glow' if emission else ' Pigment')); m.use_nodes=True
        nodes=m.node_tree.nodes; bs=nodes.get('Principled BSDF')
        bs.inputs['Base Color'].default_value=(1,1,1,1)
        bs.inputs['Roughness'].default_value=.88 if not emission else .55
        vertex=nodes.new('ShaderNodeVertexColor'); vertex.layer_name='Paint'
        m.node_tree.links.new(vertex.outputs['Color'],bs.inputs['Base Color'])
        if emission:
            bs.inputs['Emission Color'].default_value=(.045,.34,.48,1) if emission>1.4 else (1,.285,.025,1)
            bs.inputs['Emission Strength'].default_value=emission
        obj.data.materials.append(m)
        # Face normals are recalculated after vertex colors are in place.
        bm=bmesh.new(); bm.from_mesh(mesh); bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces)); bm.to_mesh(mesh); bm.free()
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',export_yup=True,export_vertex_color='MATERIAL',export_cameras=False,export_lights=False)

for name,fn in [('painted_valley',valley),('painted_arena',arena),('painted_sentinel',sentinel),('painted_forge',forge)]:
    export(name,fn)
    print(name,(OUT/(name+'.glb')).stat().st_size)
