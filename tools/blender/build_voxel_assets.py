"""
Headless Blender 5.2.5 LTS script that builds high-density, face-culled
voxel models with baked vertex Ambient Occlusion and exports them as GLB
into assets/models/.

Usage:
  blender --background --python tools/blender/build_voxel_assets.py
  blender --background --python tools/blender/build_voxel_assets.py -- --hero-only
"""

import os
import sys
import random
import math
import bpy
import bmesh


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "models")


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(hex_val):
    r = ((hex_val >> 16) & 0xFF) / 255.0
    g = ((hex_val >> 8) & 0xFF) / 255.0
    b = (hex_val & 0xFF) / 255.0
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b))


def jitter_color(rgb, rng, amount=0.06):
    return (
        max(0.0, min(1.0, rgb[0] + rng.uniform(-amount, amount))),
        max(0.0, min(1.0, rgb[1] + rng.uniform(-amount, amount))),
        max(0.0, min(1.0, rgb[2] + rng.uniform(-amount, amount))),
    )


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_materials():
    # Opaque baked-AO voxel material
    mat_opaque = bpy.data.materials.new(name="VoxelOpaque")
    mat_opaque.use_nodes = True
    nt = mat_opaque.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.84
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Emissive glowing voxel material (rune cores, eyes, windows)
    mat_emit = bpy.data.materials.new(name="VoxelEmissive")
    mat_emit.use_nodes = True
    nt2 = mat_emit.node_tree
    nt2.nodes.clear()
    out2 = nt2.nodes.new("ShaderNodeOutputMaterial")
    bsdf2 = nt2.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf2.inputs["Roughness"].default_value = 0.25
    if "Emission Strength" in bsdf2.inputs:
        bsdf2.inputs["Emission Strength"].default_value = 2.4
    vc2 = nt2.nodes.new("ShaderNodeVertexColor")
    vc2.layer_name = "Col"
    nt2.links.new(vc2.outputs["Color"], bsdf2.inputs["Base Color"])
    if "Emission Color" in bsdf2.inputs:
        nt2.links.new(vc2.outputs["Color"], bsdf2.inputs["Emission Color"])
    nt2.links.new(bsdf2.outputs["BSDF"], out2.inputs["Surface"])

    return mat_opaque, mat_emit


# 6 neighbor directions + quad vertex offsets + tangent basis (u_axis, v_axis) for AO sampling
FACES = [
    # normal, corners (in voxel unit space [0,1]^3), u_axis, v_axis
    ((1, 0, 0), ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)), (0, 1, 0), (0, 0, 1)),
    ((-1, 0, 0), ((0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)), (0, -1, 0), (0, 0, 1)),
    ((0, 1, 0), ((1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1)), (-1, 0, 0), (0, 0, 1)),
    ((0, -1, 0), ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)), (1, 0, 0), (0, 0, 1)),
    ((0, 0, 1), ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)), (1, 0, 0), (0, 1, 0)),
    ((0, 0, -1), ((0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0)), (1, 0, 0), (0, -1, 0)),
]


class VoxelGrid:
    def __init__(self, voxel_size=0.1, seed=42):
        self.voxel_size = voxel_size
        self.rng = random.Random(seed)
        self.cells = {}  # (x, y, z) -> (rgb_tuple, is_emissive)

    def set(self, x, y, z, hex_or_rgb, emissive=False, jitter=0.0):
        rgb = hex_rgb(hex_or_rgb) if isinstance(hex_or_rgb, int) else hex_or_rgb
        if jitter > 0.0:
            rgb = jitter_color(rgb, self.rng, jitter)
        self.cells[(int(x), int(y), int(z))] = (rgb, bool(emissive))

    def erase(self, x, y, z):
        self.cells.pop((int(x), int(y), int(z)), None)

    def box(self, x0, y0, z0, x1, y1, z1, color, emissive=False, jitter=0.0):
        rgb = hex_rgb(color) if isinstance(color, int) else color
        for x in range(int(x0), int(x1) + 1):
            for y in range(int(y0), int(y1) + 1):
                for z in range(int(z0), int(z1) + 1):
                    c = jitter_color(rgb, self.rng, jitter) if jitter > 0.0 else rgb
                    self.cells[(x, y, z)] = (c, bool(emissive))

    def carve_box(self, x0, y0, z0, x1, y1, z1):
        for x in range(int(x0), int(x1) + 1):
            for y in range(int(y0), int(y1) + 1):
                for z in range(int(z0), int(z1) + 1):
                    self.cells.pop((x, y, z), None)

    def _vertex_ao(self, x, y, z, n, corner):
        nx, ny, nz = n
        # Determine tangent signs (-1 or +1) relative to voxel center along non-normal axes
        sx = -1 if corner[0] == 0 else 1
        sy = -1 if corner[1] == 0 else 1
        sz = -1 if corner[2] == 0 else 1

        if nx != 0:
            s1 = (x + nx, y + sy, z) in self.cells
            s2 = (x + nx, y, z + sz) in self.cells
            cr = (x + nx, y + sy, z + sz) in self.cells
        elif ny != 0:
            s1 = (x + sx, y + ny, z) in self.cells
            s2 = (x, y + ny, z + sz) in self.cells
            cr = (x + sx, y + ny, z + sz) in self.cells
        else:
            s1 = (x + sx, y, z + nz) in self.cells
            s2 = (x, y + sy, z + nz) in self.cells
            cr = (x + sx, y + sy, z + nz) in self.cells

        occ = 3 if (s1 and s2) else (int(s1) + int(s2) + int(cr))
        return 1.0 - occ * 0.17

    def build_object(self, name, mat_opaque, mat_emit, origin_offset=(0.0, 0.0, 0.0)):
        bm = bmesh.new()
        s = self.voxel_size
        ox, oy, oz = origin_offset
        vert_cache = {}

        def get_vert(gx, gy, gz):
            key = (gx, gy, gz)
            v = vert_cache.get(key)
            if v is None:
                v = bm.verts.new((gx * s + ox, gy * s + oy, gz * s + oz))
                vert_cache[key] = v
            return v

        face_colors = []  # parallel list of 4-corner colors per face

        for (x, y, z), (rgb, is_emit) in self.cells.items():
            for n, corners, _, _ in FACES:
                nx, ny, nz = n
                neighbor = self.cells.get((x + nx, y + ny, z + nz))
                if neighbor is not None:
                    # Cull internal faces (opaque-opaque or emissive-same)
                    if not neighbor[1] or is_emit:
                        continue

                vs = [get_vert(x + cx, y + cy, z + cz) for (cx, cy, cz) in corners]
                try:
                    f = bm.faces.new(vs)
                except ValueError:
                    continue
                f.material_index = 1 if is_emit else 0
                f.smooth = False

                cols = []
                for cx, cy, cz in corners:
                    ao = 1.0 if is_emit else self._vertex_ao(x, y, z, n, (cx, cy, cz))
                    cols.append((rgb[0] * ao, rgb[1] * ao, rgb[2] * ao, 1.0))
                face_colors.append((f, cols))

        bm.verts.ensure_lookup_table()
        bm.faces.ensure_lookup_table()

        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()

        mesh.materials.append(mat_opaque)
        mesh.materials.append(mat_emit)

        col_attr = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
        # Map face loop colors cleanly in order
        for idx, poly in enumerate(mesh.polygons):
            _, cols = face_colors[idx]
            for li, loop_idx in enumerate(poly.loop_indices):
                col_attr.data[loop_idx].color = cols[li]

        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def export_glb(obj, filename):
    os.makedirs(OUT_DIR, exist_ok=True)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_attributes=True,
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported {filename}: {size_kb:.1f} KB ({len(obj.data.polygons)} tris/quads)")


def build_hero():
    """The wayfarer. Double resolution, same height, sole origin and +Z glTF gaze.

    The viewport mostly shows the back. Keep the pale split-wing mark, the
    asymmetric hem and the cowlick readable when the model is only 80 px high.
    """
    size = 0.0425
    g = VoxelGrid(voxel_size=size, seed=11)

    def oval(x, y, z, rx, ry, color, power=2.45):
        # Build stepped contours, rather than subdividing the old cuboids.
        for i in range(math.ceil(x - rx), math.floor(x + rx) + 1):
            for j in range(math.ceil(y - ry), math.floor(y + ry) + 1):
                if abs((i - x) / rx)**power + abs((j - y) / ry)**power <= 1:
                    g.set(i, j, z, color)

    # Short boots with leather cuffs, brass tabs and a staggered stance.
    for side in (-1, 1):
        x, y = 5 * side, side
        for z in range(16):
            if z < 4:
                oval(x, y - 2, z, 3.6, 5.2 - max(0, z - 2),
                     (0x241b23, 0x49302b, 0x663e30, 0x835336)[z], 3)
            elif z <= 8:
                r = 3.55 if z >= 7 else 2.9
                oval(x, y, z, r, r, 0x79472c if z >= 7 else 0x42292b)
            else:
                oval(x - side * (z >= 13), y, z, 3.3, 3.2,
                     0x222333 if z <= 11 else 0x343548)
        g.box(x + 3 * side, y - 1, 7, x + 3 * side, y, 8, 0xd4974d)
    # Blue-black doublet; fingers meet the existing (0.54, 0.72, 0.16) socket.
    for z in range(12, 32):
        radius = 8 - min(2, abs(z - 14)) if z <= 18 else min(8, 6 + (z-18)//4)
        oval(0, 0, z, radius, 4.5, 0x24334a if z > 12 else 0xbb793a)
        if 20 <= z <= 28:
            x = z - 24
            g.box(x - 1, -5, z, x, -5, z, 0x77442e)
    for z in range(16, 19):
        oval(0, 0, z, 7.6, 5.6, 0x472b27, 3)
    g.box(-2, -6, 16, 2, -6, 18, 0xe6ad54)
    g.box(-1, -6, 17, 1, -6, 17, 0x613d30)
    g.box(-8, -4, 14, -5, 0, 18, 0x935239)
    g.box(-8, -5, 17, -5, -5, 18, 0xbf8047)
    g.set(-6, -5, 16, 0xffce77)
    for s in (-1, 1):
        for z in range(15, 30):
            reach = max(0, (26-z)//3)
            x = s * (9 + reach)
            y = -reach if s > 0 else 1
            if z >= 23:
                oval(x, y, z, 3.3, 3.6, 0xd9c8b0 if z > 23 else 0x928279)
            elif z >= 18:
                oval(x, y, z, 2.85, 3.25, 0xd79546 if z in (18, 22) else 0x623828)
            else:
                oval(x, y, z, 2.3, 2.65, 0x42282a if z < 17 else 0x884b30)
    # Wind pushes the lower half to one side. The cream crest is woven into
    # the same surface as the folds, not a decal floating over the back.
    crest = (
        '#.........#',
        '##...#...##',
        '###.###.###',
        '.##..#..##.',
        '..##...##..',
        '...##.##...',
        '....###....',
        '.....#.....',
    )
    for z in range(5, 31):
        fall = (30-z)/25
        drift = round(5 * fall**2)
        width = round(8 + 3 * fall)
        for u in range(-width, width + 1):
            hem = 7 - round(1.8*u/width) + (abs(u) == width) + (u in (-6, 4))
            if z < hem:
                continue
            fold = math.cos(3*math.pi*u/width + 0.55)
            y = round(5.6 + 5.8*fall**1.65 + fold*(0.33+fall*0.7) - 1.5*(u/width)**2)
            col = 0xac2833 if fold > 0.22 else 0x942032 if fold > -0.65 else 0x72172e
            if abs(u) == width or z == hem:
                col = 0x651832
            if z == hem + 1:
                col = 0xcb5742
            row = 23-z
            if 0 <= row < len(crest) and abs(u) <= 5 and crest[row][5+u] == '#':
                col = 0xffdf99
            g.box(u+drift, y-2, z, u+drift, y, z, col)
    # Rolled hood with darker under-fold and a sun pin.
    for z, r, col in [(26, 9, 0x67192e), (27, 11, 0x9c2031),
                      (28, 11, 0xc13c34), (29, 11, 0x912132),
                      (30, 9, 0xa62935), (31, 8, 0x711528)]:
        oval(0, 1, z, r, 6.4, col)
        oval(0, 5, z-abs(z-29)//2, r*0.73, 3.7, col)
    g.box(-6, -5, 27, -4, -5, 29, 0xecac4b)
    g.set(-5, -6, 28, 0xffed9e)

    # Rounded jaw, ears, compact dark eyes with amber accents.
    for i, radius in enumerate([5, 7, 8, 8.5, 9, 9, 9, 9, 9, 9, 8, 7, 6]):
        oval(0, -1, 31+i, radius, min(7.5, radius), 0xffbb85 if i > 0 else 0xe99468)
    for s in (-1, 1):
        for z in range(34, 38):
            oval(9*s, -1, z, 1.6, 1.5, 0xe78d5c)
        for z in range(35, 39):
            for x in (3*s, 4*s):
                y = min(j for i, j, k in g.cells if k == z and x == i)
                g.set(x, y, z, 0x342336 if z > 35 else 0x85412b)
        g.set(5*s, -7, 34, 0xf29468)
    # Layered hair. The crown, side locks and nape use bands of warm ochre
    # rather than per-cell noise, to stay legible at gameplay distance.
    for z, rx, ry in [(39, 10, 8), (40, 11, 9), (41, 11, 9), (42, 11, 9),
                      (43, 11, 9), (44, 11, 9), (45, 10, 8), (46, 10, 8),
                      (47, 9, 7), (48, 8, 6), (49, 6, 5), (50, 4, 3)]:
        oval(0, 0, z, rx, ry, 0xf6b44d if z < 47 else 0xffd676)
    for z in range(31, 42):
        oval(0, 4, z, min(9, 5 + z-31), 4.8, 0xbd642e if z < 34 else 0xe39137)

    def lock(start, end, r, tone):
        x, y, z = start
        dx, dy, dz = (a-b for a, b in zip(end, start))
        steps = max(abs(dx), abs(dy), abs(dz))
        for k in range(steps+1):
            t = k / steps
            w = max(0.65, r*(1-t**2))
            px, py, pz = round(x+dx*t), round(y+dy*t), round(z+dz*t)
            if k:
                # A sloping hair tip must not be a floating diagonal pixel.
                g.set(last_x, last_y, pz, tone)
                g.set(px, last_y, pz, tone)
            oval(px, py, pz, w, w, tone)
            last_x, last_y = px, py
    for s in (-1, 1):
        lock((8*s, 1, 45), (11*s, 2, 34), 3, 0xde8830)
        lock((8*s, -3, 44), (8*s, -5, 35 if s < 0 else 37), 2.8, 0xf6b449)
        lock((8*s, 1, 47), (13*s, -1, 42), 2.3, 0xffce60)
        lock((7*s, 3, 46), (12*s, 6, 39), 2.8, 0xe99a37)
        lock((8*s, 4, 43), (9*s, 6, 33), 2.3, 0xf4aa48)
    for i, tip in enumerate([35, 32, 34, 31, 33, 32, 36]):
        x = (i-3)*3
        lock((round(x*.74), 6, 46+i%3), (x, 8 if abs(x)<8 else 6, tip),
             2.6, (0xe89638, 0xf7b84b, 0xe9a13f, 0xf8b545)[i%4])
        lock((round(x*.64), 5, 48), (x-1, 10 if abs(x)<7 else 7, tip+6),
             2.2, (0xffcc63, 0xf4ac46, 0xffda7c)[i%3])
    for i, tip in enumerate([38, 40, 37, 39, 40]):
        x = (i-2)*4
        lock((x+1, -6, 46), (x-1, -9 if abs(x)<8 else -6, tip), 2.6,
             (0xf8bc49, 0xffd369, 0xffc051)[i%3])
    lock((0, 0, 48), (-5, 0, 53), 2.7, 0xffdc7d)
    lock((-1, -2, 48), (-7, -5, 49), 2.1, 0xffcc56)
    lock((2, 0, 48), (7, 2, 51), 2.5, 0xffcf60)
    return g, (-size / 2, -size / 2, 0.0)


def build_weapon(tier):
    g = VoxelGrid(voxel_size=0.06, seed=31)
    # Grip around origin extending +Z
    g.box(0, 0, 0, 0, 0, 5, 0x4d3322)
    g.box(-1, -1, -1, 1, 1, 0, 0xf2c249 if tier == "dragon" else 0x7c828a)

    if tier == "rusty":
        g.box(-2, -1, 5, 2, 1, 6, 0x6b5a4d)
        g.box(-1, 0, 7, 1, 0, 16, 0x8f7a6e, jitter=0.03)
        g.box(0, 0, 17, 0, 0, 19, 0x9b8679)
    elif tier == "iron":
        g.box(-3, -1, 5, 3, 1, 6, 0xb8c2cc)
        g.box(-1, 0, 7, 1, 0, 22, 0xd8e2ec, jitter=0.015)
        g.box(0, 0, 23, 0, 0, 26, 0xeef6ff)
    elif tier == "rune":
        g.box(-2, -1, 5, 2, 1, 6, 0x637282)
        g.box(0, 0, 6, 0, 0, 24, 0x495664)
        g.box(1, 0, 17, 5, 0, 23, 0x9ab0c4, jitter=0.02)
        g.box(5, 0, 16, 6, 0, 24, 0xd8ebff)
        g.box(2, 0, 19, 3, 0, 21, 0x3ae8ff, emissive=True)
    else:
        # Ancient Dragon Greatsword (古竜の大剣)
        g.box(-5, -1, 5, 5, 1, 6, 0xf2c249)
        g.box(-6, -1, 7, -5, 1, 8, 0xffe07d)
        g.box(5, -1, 7, 6, 1, 8, 0xffe07d)
        g.box(-2, 0, 7, 2, 0, 27, 0xe8eff8, jitter=0.01)
        g.box(0, -1, 8, 0, 1, 24, 0xffcc4d, emissive=True)
        g.box(-1, 0, 28, 1, 0, 30, 0xf5f9ff)
        g.box(0, 0, 31, 0, 0, 32, 0xffffff)

    return g, (0.0, 0.0, 0.0)


def build_ruin_guardian():
    # High-density stone golem: 0.11m voxels, ~26x18x32 -> ~3.5m tall, centered at feet (0,0,0), facing -Y
    g = VoxelGrid(voxel_size=0.11, seed=55)
    # Heavy legs + mossy knee armor
    for sx in (-1, 1):
        x0 = -7 if sx < 0 else 2
        x1 = -2 if sx < 0 else 7
        g.box(x0, -3, 0, x1, 3, 3, 0x575048, jitter=0.03)
        g.box(x0 + 1, -2, 4, x1 - 1, 2, 10, 0x7c7469, jitter=0.04)
        g.box(x0, -3, 6, x1, -2, 8, 0x4b7a48, jitter=0.03)  # mossy knee plate

    # Torso + carved breastplate + glowing rune core
    g.box(-8, -4, 11, 8, 4, 23, 0x7d756b, jitter=0.045)
    g.box(-5, -5, 13, 5, -4, 21, 0x5a534b, jitter=0.03)
    # Rune cracks & glowing chest core on -Y face
    g.box(-2, -5, 16, 2, -5, 18, 0x4ee8ff, emissive=True)
    g.set(-3, -5, 17, 0x38c8e8, emissive=True)
    g.set(3, -5, 17, 0x38c8e8, emissive=True)
    # Moss patches on shoulders & back
    g.box(-8, -2, 22, -4, 3, 24, 0x4b7a48, jitter=0.04)
    g.box(4, -2, 22, 8, 3, 24, 0x4b7a48, jitter=0.04)

    # Massive boulder arms & segmented fists
    for sx in (-1, 1):
        ax0 = -13 if sx < 0 else 9
        ax1 = -9 if sx < 0 else 13
        g.box(ax0 - 1, -4, 18, ax1 + 1, 4, 23, 0x6c655c, jitter=0.04)  # shoulder pauldron
        g.box(ax0, -3, 10, ax1, 3, 17, 0x7d756b, jitter=0.04)          # upper arm
        g.box(ax0 - 1, -4, 3, ax1 + 1, 4, 9, 0x625b52, jitter=0.04)    # heavy fist
        g.box(ax0, -5, 4, ax1, -4, 6, 0x4d4740)                        # knuckle ridge

    # Head + heavy brow ridge + glowing recessed eyes
    g.box(-4, -3, 24, 4, 3, 30, 0x857c71, jitter=0.035)
    g.box(-5, -4, 29, 5, 4, 31, 0x5c554d, jitter=0.03)
    g.box(-3, -4, 26, -1, -4, 27, 0x52ebff, emissive=True)
    g.box(1, -4, 26, 3, -4, 27, 0x52ebff, emissive=True)

    return g, (0.0, 0.0, 0.0)


def build_rune_portal():
    # High-density mossy stone portal: 0.14m voxels, ~26x10x32 -> ~3.6m wide x 4.5m tall
    g = VoxelGrid(voxel_size=0.14, seed=77)
    # Stepped stone plinth
    g.box(-13, -5, 0, 13, 5, 2, 0x737673, jitter=0.03)
    g.box(-11, -4, 3, 11, 4, 4, 0x828682, jitter=0.03)
    g.carve_box(-6, -5, 3, 6, 5, 4)

    # Pillars & arch curve (semi-circular voxel arch)
    for x in range(-10, 11):
        for y in range(-3, 4):
            for z in range(5, 30):
                dx = abs(x)
                if z < 19:
                    if 6 <= dx <= 10:
                        col = 0x548549 if (z % 5 == 0 and abs(y) == 3 and dx == 9) else 0x848884
                        g.set(x, y, z, col, jitter=0.035)
                else:
                    dist = math.hypot(x, z - 19)
                    if 6.2 <= dist <= 10.6:
                        col = 0x4c8044 if (dist > 9.4 and z > 25) else 0x8b8f8b
                        g.set(x, y, z, col, jitter=0.035)

    # Glowing cyan pixel-rune sigil suspended inside arch
    sigil_pts = []
    for k in range(-6, 7):
        sigil_pts.append((0, 0, 16 + k))
        sigil_pts.append((k, 0, 16))
    for k in range(-4, 5):
        sigil_pts.append((k, 0, 16 + (4 - abs(k))))
        sigil_pts.append((k, 0, 16 - (4 - abs(k))))
    for sx, sy, sz in sigil_pts:
        g.set(sx, sy, sz, 0x62f2ff, emissive=True)

    return g, (0.0, 0.0, 0.0)


def build_castle():
    # High-density cliffside castle: 0.46m voxels
    g = VoxelGrid(voxel_size=0.46, seed=99)
    # Curtain walls & battlements
    g.box(-10, -6, 0, 10, 6, 9, 0xd8cfc0, jitter=0.03)
    for bx in range(-10, 11, 2):
        g.box(bx, -6, 10, bx, -5, 11, 0xc9c0b2)
        g.box(bx, 5, 10, bx, 6, 11, 0xc9c0b2)
    # Lit castle windows
    for wx in (-5, 5):
        g.box(wx - 1, -7, 4, wx + 1, -6, 6, 0xffd166, emissive=True)

    # Central tall keep + stepped terracotta red roof spire + golden banner
    g.box(-4, -4, 9, 4, 4, 19, 0xe2dacb, jitter=0.025)
    g.box(-1, -5, 13, 1, -4, 16, 0xffd166, emissive=True)
    for step in range(6):
        r = 5 - step
        g.box(-r, -r, 20 + step, r, r, 20 + step, 0xc94b36, jitter=0.03)
    g.box(0, 0, 26, 0, 0, 29, 0xead17c)
    g.box(1, 0, 27, 4, 0, 29, 0xe8b938)

    # 4 Corner flanking towers with red roofs
    for sx in (-9, 9):
        for sy in (-5, 5):
            g.box(sx - 2, sy - 2, 0, sx + 2, sy + 2, 15, 0xd4cab8, jitter=0.025)
            for step in range(4):
                r = 3 - step
                g.box(sx - r, sy - r, 16 + step, sx + r, sy + r, 16 + step, 0xb83c28, jitter=0.03)

    return g, (0.0, 0.0, 0.0)


def build_stone_bridge():
    # High-density 3-arch stone bridge: 0.54m voxels, span X in [-22..22], width Y in [-3..3], deck at z=0
    g = VoxelGrid(voxel_size=0.54, seed=123)
    g.box(-22, -3, -12, 22, 3, 0, 0x98948b, jitter=0.035)
    # Parapets & crenellations
    g.box(-22, -3, 1, 22, -3, 1, 0x848078, jitter=0.025)
    g.box(-22, 3, 1, 22, 3, 1, 0x848078, jitter=0.025)
    for bx in range(-21, 22, 3):
        g.box(bx, -3, 2, bx, -3, 2, 0x9b978e)
        g.box(bx, 3, 2, bx, 3, 2, 0x9b978e)

    # Carve 3 semicircular arches + add mossy pier bases
    for ac in (-13, 0, 13):
        for x in range(ac - 5, ac + 6):
            for z in range(-12, -2):
                dx = x - ac
                dz = max(0, z + 7)
                if math.hypot(dx, dz) < 4.7 or (z < -7 and abs(dx) <= 4):
                    for y in range(-3, 4):
                        g.erase(x, y, z)
    for px in (-20, -6, 6, 20):
        g.box(px - 1, -4, -12, px + 1, 4, -10, 0x4b7a48, jitter=0.03)

    return g, (0.0, 0.0, 0.0)


def main():
    clear_scene()
    mat_opaque, mat_emit = make_materials()

    builders = [
        ("hero.glb", "Hero", build_hero),
        ("weapon_rusty.glb", "WeaponRusty", lambda: build_weapon("rusty")),
        ("weapon_iron.glb", "WeaponIron", lambda: build_weapon("iron")),
        ("weapon_rune.glb", "WeaponRune", lambda: build_weapon("rune")),
        ("weapon_dragon.glb", "WeaponDragon", lambda: build_weapon("dragon")),
        ("ruin_guardian.glb", "RuinGuardian", build_ruin_guardian),
        ("rune_portal.glb", "RunePortal", build_rune_portal),
        ("castle.glb", "Castle", build_castle),
        ("stone_bridge.glb", "StoneBridge", build_stone_bridge),
    ]

    if '--' in sys.argv and '--hero-only' in sys.argv[sys.argv.index('--') + 1:]:
        builders = [entry for entry in builders if entry[0] == 'hero.glb']

    for filename, obj_name, fn in builders:
        grid, offset = fn()
        obj = grid.build_object(obj_name, mat_opaque, mat_emit, origin_offset=offset)
        export_glb(obj, filename)
        bpy.data.objects.remove(obj, do_unlink=True)


if __name__ == "__main__":
    main()
