"""Build Crownless's painted traveller (Blender 5.2+).

blender -b --factory-startup -P tools/blender/build_painted_hero.py

All colours, cloth folds and trim are authored in the mesh. Feet at z=0,
looking along -Y. glTF: Y up, +Z forward. No external textures or add-ons.
"""
from math import cos, sin, pi, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

DEST = Path(__file__).resolve().parents[2] / "assets" / "models" / "painted_hero.glb"
verts, faces, colours = [], [], []
rng = Random(27)
umber, tan = 0x42232a, 0x975231
gold, bronze = 0xe9ab57, 0x98613b
wine, red = 0x701628, 0xb22e31
blue, steel, skin = 0x2b3d51, 0x8b99a4, 0xd88a63


def point(pos, color, value=1):
    verts.append(tuple(pos))
    colours.extend([min(1, (max(0, value) * ((color >> s) & 255))/255)
                    for s in (16, 8, 0)] + [1])
    return len(verts)-1


def stitch(a, b, closed=True):
    for i in range(len(a) if closed else len(a)-1):
        j = (i+1) % len(a)
        faces.append((a[i], a[j], b[j], b[i]))


def loft(rings, color, n=14):
    """Each cross-section: centre XYZ, X and Y radii, optional paint value."""
    prev = None
    for x, y, z, w, d, *shade in rings:
        row = []
        for i in range(n):
            a = tau*i/n
            v = (shade or [1])[0] * (0.97 + 0.045*cos(a*3 + 0.4))
            row.append(point((x+w*cos(a), y+d*sin(a), z), color, v))
        if prev is None:
            faces.append(tuple(reversed(row)))
        else:
            stitch(prev, row)
        prev = row
    faces.append(tuple(prev))


def oval(p, scale, color, n=12):
    x, y, z = p
    w, d, h = scale
    loft([(x, y, z+h*sin(a), w*cos(a), d*cos(a), 0.94+0.09*sin(a))
          for a in (-1.47, -0.94, -0.45, 0, 0.46, 0.96, 1.47)], color, n)


def band(x, y, z, w, d, h, color, n=12):
    loft([(x, y, z-h, w*.97, d*.97, .69), (x, y, z-h*.72, w, d),
          (x, y, z+h*.72, w, d), (x, y, z+h, w*.96, d*.96, 1.1)], color, n)


def strand(path, widths, color, n=6, flat=1, guide=(0, 1, 0)):
    """Tapered sweeps for hair locks, straps and embossed embroidery."""
    pts = [Vector(a) for a in path]
    g = Vector(guide)
    prev = None
    for i, p in enumerate(pts):
        axis = (pts[min(i+1, len(pts)-1)]-pts[max(i-1, 0)]).normalized()
        side = axis.cross(g)
        if side.length < .0001:
            side = axis.cross(Vector((1, 0, 0)))
        side.normalize()
        other = axis.cross(side)
        w = widths[i] if isinstance(widths, list) else widths
        row = [point(p + w*(cos(tau*j/n)*side + flat*sin(tau*j/n)*other),
                     color, .96+.065*sin(tau*j/n)) for j in range(n)]
        if prev:
            stitch(prev, row)
        else:
            faces.append(tuple(reversed(row)))
        prev = row
    faces.append(tuple(prev))


def body():
    # Riding boots, cuffs, knee gathers. Slight contrapposto in the stride.
    for s in (-1, 1):
        x, y = .151*s, .078*s
        loft([(x, y-.055, 0, .099, .177, .72), (x, y-.06, .04, .106, .181),
              (x, y-.064, .054, .1, .174)], 0x281d25)
        loft([(x, y-.06, .046, .101, .173), (x, y-.064, .087, .103, .169),
              (x, y-.047, .126, .1, .137), (x, y, .177, .076, .081),
              (x, y, .21, .084, .091), (x, y, .246, .077, .087),
              (x, y, .36, .097, .111), (x, y*.9, .445, .099, .106)], 0x61362a)
        band(x, y, .179, .087, .093, .019, umber)
        band(x, y*.9, .42, .107, .115, .042, tan)
        band(x, y*.9, .45, .109, .117, .008, gold)
        strand([(x, y-.084, .21), (x, y-.115, .355), (x, y-.124, .377)],
               [.024, .064, .067], 0x935334, flat=.21)
        oval((x, y-.119, .358), (.016, .009, .013), gold, 8)
        loft([(x, y*.9, .441, .087, .097, .62), (x, y*.7, .5, .102, .119),
              (x, y*.6, .526, .086, .102), (x, y*.55-.022, .551, .095, .119),
              (x, y*.5, .577, .099, .113), (x, y*.6, .611, .092, .11),
              (.132*s, y*.4, .733, .117, .143), (.113*s, 0, .912, .105, .129),
              (.103*s, 0, 1.051, .094, .107)], 0x39303a)
    loft([(0,0,.871,.275,.19), (0,0,.897,.272,.19), (0,0,1.12,.216,.15),
          (0,0,1.24,.196,.143), (0,-.01,1.4,.237,.166),
          (0,-.017,1.52,.274,.175), (0,0,1.653,.245,.146),
          (0,0,1.707,.123,.115)], blue, 20)
    band(0, 0, .883, .276, .195, .011, bronze, 20)
    # The diagonal baldric follows the chest.
    strand([(-.184,-.098,1.184),(-.11,-.145,1.29),(-.026,-.184,1.4),
            (.053,-.194,1.5),(.132,-.162,1.584),(.217,-.107,1.66)],
           .048, tan, 8, .21)
    for i in range(3):
        oval((-.05+i*.031,-.19-i*.006,1.38+i*.039),(.011,.009,.011),gold,8)
    band(0, 0, 1.144, .225, .17, .052, umber, 20)
    band(0, 0, 1.102, .226, .172, .006, tan, 20)
    oval((0,-.174,1.147), (.069,.019,.051), gold)
    oval((0,-.19,1.147), (.042,.011,.032), umber)
    for s in (-1,1):
        oval((s*.21,-.06,1.046),(.08,.102,.112), 0x724131)
        oval((s*.223,-.071,1.084),(.083,.107,.064), tan)
        oval((s*.237,-.177,1.069),(.015,.009,.018), gold, 8)
    oval((0,0,1.755), (.095,.092,.166), skin)


def sleeves():
    for s in (-1,1):
        # Gloves and exposed elbow; the near hand stays open for equipment.
        hand_y = -.15 if s > 0 else -.065
        oval((.424*s,hand_y,.941),(.067,.074,.098), umber)
        oval((.379*s,hand_y-.037,.968),(.039,.051,.064), 0x633829)
        for k in range(3):
            oval(((.399+.025*k)*s,hand_y-.052,.922),(.019,.026,.043), 0x58332a, 8)
        loft([(.418*s,hand_y,1.0,.06,.068),(.414*s,hand_y*.8,1.078,.066,.071),
              (.39*s,hand_y*.45,1.195,.085,.093),(.382*s,hand_y*.35,1.219,.09,.101)],
             0x6e3928)
        band(.415*s,hand_y*.94,1.029,.073,.076,.015,bronze)
        band(.386*s,hand_y*.402,1.197,.093,.107,.019,0xb67b45)
        loft([(.38*s,hand_y*.35,1.19,.074,.081),(.36*s,-.018,1.271,.083,.089),
              (.323*s,0,1.411,.094,.1)], skin)
        loft([(.333*s,0,1.349,.11,.12),(.33*s,0,1.381,.105,.117),
              (.313*s,0,1.407,.116,.121),(.302*s,0,1.534,.114,.144),
              (.266*s,0,1.622,.099,.138)], 0x302a36)
        band(.33*s,0,1.36,.113,.124,.011,bronze)
        # Domed chased metal, rolled bronze rim and small paired rivets.
        loft([(.31*s,0,1.481,.137,.163,.55),(.311*s,0,1.515,.14,.17,.82),
              (.30*s,0,1.59,.134,.164),(.276*s,0,1.662,.116,.147,1.08),
              (.254*s,0,1.709,.064,.084,1.2),(.25*s,0,1.718,.033,.053)],steel,16)
        band(.31*s,0,1.498,.146,.177,.013,0xd7a960,16)
        for a in (-.89,0,.89):
            oval((s*(.307+.133*cos(a)),.164*sin(a),1.534),(.013,.013,.013),gold,8)


def portrait():
    loft([(0,-.066,1.797,.046,.067), (0,-.046,1.826,.102,.108),
          (0,-.031,1.876,.124,.134), (0,-.018,1.939,.144,.155),
          (0,-.005,2.018,.149,.159), (0,0,2.107,.139,.148),
          (0,0,2.161,.095,.112)],0xf1ad80,20)
    for s in (-1,1):
        oval((s*.142,-.004,1.924),(.027,.031,.048),skin)
        oval((s*.065,-.158,1.937),(.033,.01,.016),0xffdeb1)
        oval((s*.061,-.168,1.938),(.014,.009,.019),0x21354a)
        oval((s*.061,-.176,1.944),(.005,.004,.005),0xfff0cb,8)
        strand([(.032*s,-.173,1.968),(.075*s,-.156,1.974),(.105*s,-.13,1.971)],
               [.006,.009,.002],0x824124)
    strand([(0,-.168,1.942),(0,-.182,1.896),(0,-.163,1.891)],
           [.006,.014,.01],0xf5b084)
    strand([(-.029,-.161,1.865),(0,-.166,1.862),(.03,-.159,1.866)],
           [.001,.004,.001],0x8a413c)
    # From crown to nape. Sculpt individual tapered, swept locks with
    # warm/cool colour families in place of a repeated block texture.
    oval((0,.028,2.055),(.178,.164,.18),0xca6f28,20)
    oval((0,.086,1.975),(.16,.112,.143),0xb65a21,18)
    for row, count in enumerate((17, 16, 13)):
        for i in range(count):
            a = tau*(i+.38*row)/count
            c, s = cos(a), sin(a)
            sway = .04*sin(a*3+row)+.026
            front = max(0,-s)
            h = ((1.825,1.936,2.025)[row] + (.147,.085,.054)[row]*front
                 + rng.uniform(-.028,.026))
            tip = (.167,.2,.223)[row]+rng.uniform(-.022,.016)
            along = Vector((c,s,0))
            cross = Vector((-s,c,0))
            def pos(rad,z,sweep=0):
                return along*rad + cross*sweep + Vector((0,.011,z))
            root = (.136,.084,.012)[row]
            path = [pos(root, (2.081,2.169,2.224)[row],-.025),
                    pos((.162,.139,.095)[row],(2.028,2.135,2.206)[row]),
                    pos((.168,.18,.159)[row],(h+(2.027,2.126,2.186)[row])*.5,sway*.37),
                    pos(tip,h,sway)]
            hue = rng.choice(((0xb86526,0xd7842b,0xd89a3c),
                              (0xe49830,0xf0ac42,0xd6832e),
                              (0xffca58,0xf5b441,0xffd874))[row])
            strand(path,[.034,.056,.042,.0018],hue,7,.63,(c,s,0))
    for x, y, z in ((-.138,.056,2.289),(.129,.026,2.271),(-.081,-.1,2.265)):
        strand([(0,.013,2.188),(x*.28,y*.28,2.23),(x*.67,y*.69,2.278),(x,y,z)],
               [.049,.046,.023,.0018],0xffc957,7,.7)


def cape():
    # Surface coords: u across the back, t down the cloth. All embroidery
    # follows the same wind field so it never floats in front of the cape.
    def cloth(u,t):
        width = .242 + .188*t + .06*sin(pi*t)
        sweep = .43*t**1.75
        fold = sin(3.55*pi*u + 1.52*t + .46) + .22*sin(7*pi*u - 2*t)
        x = width*u+sweep
        y = (.129 + .535*t**1.35 + (.034+.032*t)*fold
             - (.065+.074*t)*u*u + .044*sin(5.6*t))
        z = 1.703 - 1.108*t + (.129*u+.054*sin(6*u+2.3))*t**2 - .068*(1-u*u)*(1-t)**6
        return x, y, z

    cols = 36
    rows = 34
    for j in range(rows+1):
        t = j/rows
        row = []
        for i in range(cols+1):
            u = -1 + 2*i/cols
            val = (.89 + .14*sin(3.55*pi*u+1.52*t+1.2)
                   + .095*t - .3*max(0,1-4*t) + .02*sin(11*u+4*t))
            row.append(point(cloth(u,t), red, val))
        if j:
            stitch(prev,row,False)
        prev = row

    def embroider(uv, w, col):
        path = []
        for (a,b), (c,d) in zip(uv, uv[1:]):
            count = max(1, round(max(abs(c-a), abs(d-b)*2) * 20))
            for i in range(count):
                x, y, z = cloth(a+(c-a)*i/count,b+(d-b)*i/count)
                path.append((x,y+.003,z))
        x,y,z = cloth(*uv[-1])
        path.append((x,y+.003,z))
        strand(path, w, col, 5)
    for s in (-1,1):
        embroider([(s,.01),(s,1)],.011,wine)
        embroider([(.965*s,.02),(.965*s,.925)],.005,bronze)
        for pattern in (
            [(0,.488),(.39,.29),(.19,.336),(.08,.265)],
            [(.035,.428),(.31,.394),(.19,.383)],
            [(0,.243),(.112,.309),(0,.373)],
        ):
            embroider([(s*u,t) for u,t in pattern],.0075,0xf5bf66)
        embroider([(.94*s,.806),(.795*s,.9),(.57*s,.894),(.678*s,.856),
                   (.821*s,.87),(.871*s,.916)],.0065,0xe4a257)
        embroider([(.39*s,.915),(.134*s,.891),(0,.83)], .0065,0xe4a257)
    embroider([(0,.321),(0,.542)],.008,0xf5bf66)
    embroider([(-1,.94),(1,.94)],.0085,gold)
    embroider([(-1,.916),(1,.916)],.004,bronze)
    embroider([(-1,1),(1,1)],.009,wine)
    for k in range(38):
        x,y,z=cloth(-.983+1.966*k/37,1)
        strand([(x,y,z),(x+.009,y+.013,z-.02),(x+.016,y+.022,z-rng.uniform(.032,.062))],
               [.008,.008,.003],0x78302b,4)
    # Cowl rolls cross the shoulder line and curve down the back.
    band(0,0,1.697,.196,.152,.056,0x79162a,20)
    for j in range(3):
        p = []
        for i in range(19):
            a = pi*i/18
            p.append(((.24-j*.024)*cos(a), .228*sin(a)+.025,
                      1.697+.033*j-(.162-.022*j)*sin(a)**2))
        strand(p,.052-j*.004, (wine,red,0x942133)[j],8,1,(0,0,1))
    for j in range(2):
        strand([(-.252,-.035,1.673),(-.166,-.145,1.69+j*.032),
                (-.037,-.184,1.638+j*.063),(.14,-.151,1.677+j*.053),
                (.243,-.033,1.685)],.049, (wine,red)[j],10,.9,(0,0,1))
    oval((-.163,-.191,1.677),(.044,.017,.048),gold)
    oval((-.163,-.208,1.677),(.024,.012,.027),0x387690)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body()
    sleeves()
    portrait()
    cape()
    mesh = bpy.data.meshes.new("Wayfarer")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    mesh.polygons.foreach_set("use_smooth", [True]*len(faces))
    attr = mesh.color_attributes.new(name="Paint", type='BYTE_COLOR', domain='POINT')
    attr.data.foreach_set('color_srgb', colours)
    material = bpy.data.materials.new("Pigment")
    material.use_nodes = True
    material.use_backface_culling = False
    tree = material.node_tree
    shader = tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .74
    color = tree.nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Paint'
    tree.links.new(color.outputs['Color'], shader.inputs['Base Color'])
    mesh.materials.append(material)
    obj = bpy.data.objects.new("Wayfarer", mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(DEST), export_format='GLB', use_selection=True)
    print("Painted traveller:", len(verts), "vertices,", DEST.stat().st_size, "bytes")


if __name__ == '__main__':
    main()
