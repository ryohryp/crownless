"""
Headless Blender 5.2.5 LTS script that builds high-density, face-culled
voxel models with baked vertex Ambient Occlusion and exports them as GLB
into assets/models/.

Usage:
  blender --background --python tools/blender/build_voxel_assets.py
"""

import os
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
    # High-density 0.085m voxel hero: ~12x10x26 voxels -> ~2.2m tall, centered at feet (0,0,0), facing -Y (glTF +Z)
    g = VoxelGrid(voxel_size=0.085, seed=11)
    # Boots & legs
    for sx in (-1, 1):
        bx0 = -4 if sx < 0 else 1
        bx1 = -1 if sx < 0 else 4
        g.box(bx0, -2, 0, bx1, 1, 2, 0x261810, jitter=0.015)  # boot foot
        g.box(bx0, -1, 3, bx1, 1, 6, 0x3b271c, jitter=0.02)   # greave/trouser
        g.box(bx0, -2, 3, bx1, -2, 3, 0x5d412d)               # boot cuff

    # Leather tunic + belt + gold buckle
    g.box(-4, -2, 7, 4, 2, 14, 0x5c3e2b, jitter=0.02)
    g.box(-3, -2, 9, 3, -2, 13, 0x76543d, jitter=0.015)       # front jerkin panel
    g.box(-5, -2, 7, 5, 2, 8, 0x2a1c13)                       # belt
    g.box(-1, -3, 7, 1, -2, 8, 0xe8b848)                      # gold buckle

    # Arms + gauntlets (resting at sides so 3D weapon mounts on right hand)
    g.box(-6, -1, 8, -5, 1, 14, 0x6e4a34, jitter=0.015)
    g.box(-6, -1, 6, -5, 1, 7, 0xf4c7a1)
    g.box(5, -1, 8, 6, 1, 14, 0x6e4a34, jitter=0.015)
    g.box(5, -1, 6, 6, 1, 7, 0xf4c7a1)

    # Crimson shoulder mantle & flowing pleated cloak (+Y side) with crisp pixel V-crest
    g.box(-6, 0, 13, 6, 3, 15, 0x8d271e, jitter=0.015)
    g.box(-5, 2, 3, 5, 3, 13, 0xa83226, jitter=0.02)
    g.box(-5, 3, 2, -4, 3, 12, 0x83231a)
    g.box(4, 3, 2, 5, 3, 12, 0x83231a)
    # White V-crest on back of cape (y=4 layer embossed 1 voxel)
    crest = [
        (-2, 11), (-2, 10), (-2, 9), (2, 11), (2, 10), (2, 9),
        (-1, 8), (-1, 7), (1, 8), (1, 7),
        (0, 6), (0, 5),
    ]
    for cx, cz in crest:
        g.set(cx, 4, cz, 0xf6ebd2)

    # Head + eyes (-Y face)
    g.box(-4, -3, 15, 4, 2, 22, 0xf4c7a1)
    g.set(-2, -3, 18, 0x1e2230)
    g.set(-2, -3, 19, 0x1e2230)
    g.set(2, -3, 18, 0x1e2230)
    g.set(2, -3, 19, 0x1e2230)

    # Dense sculpted spiky blonde hair
    g.box(-5, -3, 21, 5, 3, 23, 0xf2c14e, jitter=0.025)
    g.box(-5, 1, 16, 5, 3, 22, 0xdfa732, jitter=0.025)
    g.box(-5, -2, 18, -5, 1, 21, 0xe5b13a, jitter=0.02)
    g.box(5, -2, 18, 5, 1, 21, 0xe5b13a, jitter=0.02)
    # Bangs & layered crown spikes
    spikes = [
        (-4, -3, 20, -3, -3, 21, 0xf7cf66),
        (-1, -4, 20, 0, -3, 22, 0xf2c14e),
        (2, -4, 19, 3, -3, 21, 0xf7cf66),
        (-3, -1, 24, -2, 1, 25, 0xf8d774),
        (0, -1, 24, 1, 1, 26, 0xf2c14e),
        (2, 0, 24, 4, 2, 25, 0xf8d774),
        (-2, 2, 23, 0, 3, 25, 0xdfa732),
        (1, 2, 23, 3, 4, 24, 0xe5b13a),
    ]
    for x0, y0, z0, x1, y1, z1, col in spikes:
        g.box(x0, y0, z0, x1, y1, z1, col, jitter=0.02)

    return g, (0.0, 0.04, 0.0)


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

    for filename, obj_name, fn in builders:
        grid, offset = fn()
        obj = grid.build_object(obj_name, mat_opaque, mat_emit, origin_offset=offset)
        export_glb(obj, filename)
        bpy.data.objects.remove(obj, do_unlink=True)


if __name__ == "__main__":
    main()
