import math
import os
import random
import bpy
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector, noise

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND_PATH = os.path.join(PROJECT_ROOT, "assets", "memory-bonsai.blend")
GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "memory-bonsai.glb")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_collection(name, parent=None):
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def make_packed_image(name, rgba_float, colorspace="sRGB"):
    h, w, _ = rgba_float.shape
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.clip(rgba_float, 0.0, 1.0).astype(np.float32).ravel())
    img.pack()
    return img


def fbm_2d(size, base_freq=4, octaves=4, seed=1):
    """Tileable multi-octave 2D value noise (zero grid/sine artifacts)."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    total_amp = 0.0
    for o in range(octaves):
        freq = base_freq * (2 ** o)
        grid = rng.random((freq, freq)).astype(np.float32)
        yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size * freq
        x0 = np.floor(xx).astype(np.int32) % freq
        y0 = np.floor(yy).astype(np.int32) % freq
        x1 = (x0 + 1) % freq
        y1 = (y0 + 1) % freq
        fx = xx - np.floor(xx)
        fy = yy - np.floor(yy)
        # Smoothstep interpolation
        sx = fx * fx * (3.0 - 2.0 * fx)
        sy = fy * fy * (3.0 - 2.0 * fy)
        c00 = grid[y0, x0]
        c10 = grid[y0, x1]
        c01 = grid[y1, x0]
        c11 = grid[y1, x1]
        interp = (c00 * (1 - sx) + c10 * sx) * (1 - sy) + (c01 * (1 - sx) + c11 * sx) * sy
        acc += interp * amp
        total_amp += amp
        amp *= 0.5
    return np.clip(acc / total_amp, 0.0, 1.0)


def generate_textures():
    size = 256
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    rng = np.random.default_rng(42)

    # 1. Bark Albedo + Bump (stretched vertical organic fBm furrows)
    n_bark_coarse = fbm_2d(size, base_freq=6, octaves=4, seed=11)
    n_bark_fine = fbm_2d(size, base_freq=24, octaves=3, seed=12)
    # Stretch along X (circumference) for vertical bark ridges
    ridge = np.sin(x * 2 * np.pi * 22 + n_bark_coarse * 5.5) * 0.5 + 0.5
    h_bark = np.clip(0.55 * ridge + 0.30 * n_bark_coarse + 0.15 * n_bark_fine, 0.0, 1.0)

    bark_rgba = np.zeros((size, size, 4), dtype=np.float32)
    bark_rgba[..., 0] = 0.14 + 0.14 * h_bark
    bark_rgba[..., 1] = 0.095 + 0.095 * h_bark
    bark_rgba[..., 2] = 0.065 + 0.065 * h_bark
    bark_rgba[..., 3] = 1.0
    tex_bark_albedo = make_packed_image("tex_bark_albedo", bark_rgba, "sRGB")

    bark_bump = np.stack([h_bark, h_bark, h_bark, np.ones_like(h_bark)], axis=-1)
    tex_bark_bump = make_packed_image("tex_bark_bump", bark_bump, "Non-Color")

    # 2. Rock Albedo + Bump (natural weathered granite fBm, subtle contrast)
    h_rock = fbm_2d(size, base_freq=5, octaves=5, seed=21)
    rock_detail = fbm_2d(size, base_freq=16, octaves=3, seed=22)
    h_rock_blend = np.clip(0.72 * h_rock + 0.28 * rock_detail, 0.0, 1.0)
    rock_rgba = np.zeros((size, size, 4), dtype=np.float32)
    rock_rgba[..., 0] = 0.26 + 0.14 * h_rock_blend
    rock_rgba[..., 1] = 0.25 + 0.13 * h_rock_blend
    rock_rgba[..., 2] = 0.23 + 0.12 * h_rock_blend
    rock_rgba[..., 3] = 1.0
    tex_rock_albedo = make_packed_image("tex_rock_albedo", rock_rgba, "sRGB")

    rock_bump = np.stack([h_rock_blend, h_rock_blend, h_rock_blend, np.ones_like(h_rock_blend)], axis=-1)
    tex_rock_bump = make_packed_image("tex_rock_bump", rock_bump, "Non-Color")

    # 3. Ceramic Pot Albedo + Roughness (subtle speckled stoneware glaze)
    pot_fbm = fbm_2d(size, base_freq=6, octaves=3, seed=31)
    speckle = (rng.random((size, size)) > 0.96).astype(np.float32) * 0.10
    pot_var = np.clip(0.45 + 0.22 * pot_fbm - speckle, 0.0, 1.0)
    pot_rgba = np.zeros((size, size, 4), dtype=np.float32)
    pot_rgba[..., 0] = 0.16 + 0.09 * pot_var
    pot_rgba[..., 1] = 0.20 + 0.10 * pot_var
    pot_rgba[..., 2] = 0.19 + 0.09 * pot_var
    pot_rgba[..., 3] = 1.0
    tex_pot_albedo = make_packed_image("tex_pot_albedo", pot_rgba, "sRGB")

    rough_val = np.clip(0.28 + 0.22 * (1.0 - pot_var) + speckle * 0.4, 0.18, 0.68)
    pot_rough = np.stack([rough_val, rough_val, rough_val, np.ones_like(rough_val)], axis=-1)
    tex_pot_rough = make_packed_image("tex_pot_roughness", pot_rough, "Non-Color")

    # 4. Moss Albedo (soft velvety fBm cushion moss, zero grid patterns)
    h_moss = fbm_2d(size, base_freq=8, octaves=4, seed=41)
    moss_rgba = np.zeros((size, size, 4), dtype=np.float32)
    moss_rgba[..., 0] = 0.17 + 0.13 * h_moss
    moss_rgba[..., 1] = 0.30 + 0.18 * h_moss
    moss_rgba[..., 2] = 0.12 + 0.08 * h_moss
    moss_rgba[..., 3] = 1.0
    tex_moss_albedo = make_packed_image("tex_moss_albedo", moss_rgba, "sRGB")

    # 5. Leaf Albedo (botanical gradient + subtle midrib vein)
    midrib = np.exp(-((x - 0.5) ** 2) / 0.0022) * 0.12
    side_veins = np.exp(-((np.abs(x - 0.5) - 0.18 * y) ** 2) / 0.002) * 0.04
    leaf_rgba = np.zeros((size, size, 4), dtype=np.float32)
    leaf_rgba[..., 0] = np.clip(0.11 + 0.13 * y + midrib + side_veins, 0.0, 1.0)
    leaf_rgba[..., 1] = np.clip(0.28 + 0.22 * y + midrib * 1.1 + side_veins, 0.0, 1.0)
    leaf_rgba[..., 2] = np.clip(0.10 + 0.07 * y + midrib * 0.4, 0.0, 1.0)
    leaf_rgba[..., 3] = 1.0
    tex_leaf_albedo = make_packed_image("tex_leaf_albedo", leaf_rgba, "sRGB")

    return {
        "bark_albedo": tex_bark_albedo,
        "bark_bump": tex_bark_bump,
        "rock_albedo": tex_rock_albedo,
        "rock_bump": tex_rock_bump,
        "pot_albedo": tex_pot_albedo,
        "pot_rough": tex_pot_rough,
        "moss_albedo": tex_moss_albedo,
        "leaf_albedo": tex_leaf_albedo,
    }


def make_material(
    name,
    base_color=(0.5, 0.5, 0.5, 1.0),
    roughness=0.6,
    metallic=0.0,
    albedo_img=None,
    bump_img=None,
    bump_strength=0.25,
    rough_img=None,
    emission_color=None,
    emission_strength=0.0,
    tint=None,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (420, 0)
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (120, 0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if albedo_img is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = albedo_img
        tex.location = (-360, 160)
        if tint is not None:
            mix = nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            mix.inputs["B"].default_value = tint
            mix.location = (-120, 160)
            links.new(tex.outputs["Color"], mix.inputs["A"])
            links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = base_color

    if rough_img is not None:
        rtex = nodes.new("ShaderNodeTexImage")
        rtex.image = rough_img
        rtex.location = (-360, -80)
        links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])

    if bump_img is not None:
        btex = nodes.new("ShaderNodeTexImage")
        btex.image = bump_img
        btex.location = (-360, -320)
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.04
        bump.location = (-120, -320)
        links.new(btex.outputs["Color"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    if emission_color is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = emission_color
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    return mat


def create_materials(textures):
    return {
        "bark": make_material(
            "Mat_Bark",
            roughness=0.86,
            albedo_img=textures["bark_albedo"],
            bump_img=textures["bark_bump"],
            bump_strength=0.45,
        ),
        "rock": make_material(
            "Mat_Rock",
            roughness=0.90,
            albedo_img=textures["rock_albedo"],
            bump_img=textures["rock_bump"],
            bump_strength=0.52,
        ),
        "moss": make_material(
            "Mat_Moss",
            roughness=0.92,
            albedo_img=textures["moss_albedo"],
        ),
        "pot": make_material(
            "Mat_Pot",
            roughness=0.36,
            metallic=0.05,
            albedo_img=textures["pot_albedo"],
            rough_img=textures["pot_rough"],
        ),
        "pot_rim": make_material(
            "Mat_Pot_Rim",
            base_color=(0.35, 0.30, 0.24, 1.0),
            roughness=0.48,
            metallic=0.10,
        ),
        "soil": make_material(
            "Mat_Soil",
            base_color=(0.11, 0.08, 0.06, 1.0),
            roughness=0.95,
            bump_img=textures["rock_bump"],
            bump_strength=0.35,
        ),
        "lantern_stone": make_material(
            "Mat_StoneLantern",
            base_color=(0.45, 0.43, 0.40, 1.0),
            roughness=0.88,
            bump_img=textures["rock_bump"],
            bump_strength=0.25,
        ),
        "lantern_glow": make_material(
            "Mat_LanternGlow",
            base_color=(1.0, 0.84, 0.56, 1.0),
            roughness=0.2,
            emission_color=(1.0, 0.78, 0.42, 1.0),
            emission_strength=3.2,
        ),
        "leaf_branches": [
            make_material(
                "Mat_Leaf_B1",
                roughness=0.52,
                albedo_img=textures["leaf_albedo"],
                tint=(0.94, 1.08, 0.90, 1.0),  # 审美偏好：鲜润春翠绿
            ),
            make_material(
                "Mat_Leaf_B2",
                roughness=0.56,
                albedo_img=textures["leaf_albedo"],
                tint=(0.74, 0.96, 0.92, 1.0),  # 在用工具：冷调青松绿
            ),
            make_material(
                "Mat_Leaf_B3",
                roughness=0.54,
                albedo_img=textures["leaf_albedo"],
                tint=(1.08, 1.04, 0.76, 1.0),  # 创意表达：暖调橄榄苔绿
            ),
            make_material(
                "Mat_Leaf_B4",
                roughness=0.50,
                albedo_img=textures["leaf_albedo"],
                tint=(0.82, 1.12, 0.86, 1.0),  # 活跃项目：清亮翡翠绿
            ),
        ],
        "blossom_petal": make_material(
            "Mat_BlossomPetal",
            base_color=(0.98, 0.86, 0.88, 1.0),
            roughness=0.40,
            emission_color=(0.95, 0.72, 0.78, 1.0),
            emission_strength=0.12,
        ),
        "blossom_core": make_material(
            "Mat_BlossomCore",
            base_color=(0.96, 0.76, 0.24, 1.0),
            roughness=0.35,
            emission_color=(0.96, 0.74, 0.22, 1.0),
            emission_strength=0.35,
        ),
    }


def eval_catmull_rom(pts, t):
    n = len(pts)
    if n < 2:
        return Vector(pts[0])
    scaled = max(0.0, min(1.0, t)) * (n - 1)
    idx = min(n - 2, int(scaled))
    local_t = scaled - idx

    p0 = Vector(pts[max(0, idx - 1)])
    p1 = Vector(pts[idx])
    p2 = Vector(pts[min(n - 1, idx + 1)])
    p3 = Vector(pts[min(n - 1, idx + 2)])

    t2 = local_t * local_t
    t3 = t2 * local_t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * local_t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def create_tapered_curve_mesh(
    name,
    points,
    r_start,
    r_end,
    rings=16,
    radial=12,
    t_min=0.0,
    t_max=1.0,
    wobble=0.07,
    seed=1,
    pivot_at_start=True,
    mat=None,
    col=None,
):
    rng = random.Random(seed)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    origin = eval_catmull_rom(points, t_min) if pivot_at_start else Vector((0, 0, 0))
    ring_verts = []
    up_ref = Vector((0, 0, 1))

    prev_tangent = None
    prev_normal = None

    for i in range(rings + 1):
        u_seg = i / rings
        t = t_min + (t_max - t_min) * u_seg
        center = eval_catmull_rom(points, t) - origin

        dt = 0.015
        p_a = eval_catmull_rom(points, max(0.0, t - dt))
        p_b = eval_catmull_rom(points, min(1.0, t + dt))
        tangent = (p_b - p_a).normalized()
        if tangent.length < 1e-5:
            tangent = Vector((0, 0, 1))

        if prev_normal is None:
            ref = Vector((1, 0, 0)) if abs(tangent.dot(up_ref)) > 0.92 else up_ref
            normal = tangent.cross(ref).normalized()
        else:
            rot = prev_tangent.rotation_difference(tangent)
            normal = (rot @ prev_normal).normalized()
        binormal = tangent.cross(normal).normalized()
        prev_tangent = tangent
        prev_normal = normal

        flare = 1.0 + (0.14 - t) * 1.1 if t < 0.14 else 1.0
        radius = (r_start * (1.0 - t) + r_end * t) * flare

        verts = []
        for j in range(radial):
            ang = (j / radial) * math.pi * 2.0
            rib = 1.0 + math.sin(ang * 3.0 + t * 5.0) * wobble * 0.5 + (rng.random() - 0.5) * wobble
            pos = center + (normal * math.cos(ang) + binormal * math.sin(ang)) * (radius * rib)
            verts.append(bm.verts.new(pos))
        ring_verts.append(verts)

    for i in range(rings):
        r0 = ring_verts[i]
        r1 = ring_verts[i + 1]
        v0 = i / rings
        v1 = (i + 1) / rings
        for j in range(radial):
            jn = (j + 1) % radial
            u0 = j / radial
            u1 = (j + 1) / radial
            face = bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
            face.smooth = True
            uvs = [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]
            for loop, uv in zip(face.loops, uvs):
                loop[uv_layer].uv = uv

    # End caps
    cap_start = bm.faces.new(list(reversed(ring_verts[0])))
    cap_start.smooth = True
    cap_end = bm.faces.new(ring_verts[-1])
    cap_end.smooth = True

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    if pivot_at_start:
        obj.location = origin
    if mat:
        obj.data.materials.append(mat)
    if col:
        link_obj(obj, col)
    return obj


def build_island_and_pot(mats, col):
    # 1. Sculpted Floating Island Rock Cliff
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=2.35)
    uv_layer = bm.loops.layers.uv.verify()

    for v in bm.verts:
        p = v.co
        # Flatten top above z=0.05 and taper bottom into craggy spire down to z=-2.15
        if p.z > 0.0:
            p.z *= 0.12
            p.x *= 1.06
            p.y *= 0.94
        else:
            depth = abs(p.z) / 2.35
            taper = max(0.14, 1.0 - depth * 0.84)
            p.x *= taper * 1.06
            p.y *= taper * 0.94
            p.z = -depth * 2.15

        n1 = noise.turbulence_vector(p * 0.85 + Vector((3.1, 1.7, 5.2)), 3, False)
        n2 = noise.fractal(p * 1.9 + Vector((7.4, 2.3, 0.9)), 0.8, 2.0, 3)
        if p.z < -0.08:
            p.x += n1.x * 0.24
            p.y += n1.y * 0.24
            p.z += n2 * 0.14
        else:
            p.z += n2 * 0.04

    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x * 0.22 + 0.5, co.z * 0.22 + co.y * 0.12 + 0.5)

    rock_mesh = bpy.data.meshes.new("Island_Rock")
    bm.to_mesh(rock_mesh)
    bm.free()
    rock_obj = bpy.data.objects.new("Island_Rock", rock_mesh)
    rock_obj.data.materials.append(mats["rock"])
    link_obj(rock_obj, col)

    # 2. Organic Velvet Moss Terrace Cap
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=2.25)
    uv_layer = bm.loops.layers.uv.verify()
    for v in bm.verts:
        p = v.co
        p.x *= 1.03
        p.y *= 0.91
        if p.z < 0:
            p.z *= 0.04
        else:
            p.z *= 0.11
        r = math.hypot(p.x, p.y)
        bump = noise.fractal(Vector((p.x * 1.1, p.y * 1.1, 4.2)), 0.85, 2.0, 3)
        edge_drop = max(0.0, (r - 1.75) * 0.18)
        p.z += bump * 0.065 - edge_drop + 0.04
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x * 0.35 + 0.5, co.y * 0.35 + 0.5)
    moss_mesh = bpy.data.meshes.new("Island_Moss")
    bm.to_mesh(moss_mesh)
    bm.free()
    moss_obj = bpy.data.objects.new("Island_Moss", moss_mesh)
    moss_obj.data.materials.append(mats["moss"])
    link_obj(moss_obj, col)

    # 3. Tokoname Ceramic Bonsai Vessel (lathe oval tray + lip + carved feet)
    profile = [
        (0.0, 0.06),
        (1.05, 0.06),
        (1.16, 0.10),
        (1.24, 0.22),
        (1.28, 0.36),
        (1.36, 0.40),
        (1.38, 0.45),
        (1.32, 0.47),
        (1.22, 0.45),
        (1.18, 0.20),
        (0.0, 0.20),
    ]
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    segs = 48
    rings_p = []
    for r_val, z_val in profile:
        ring = []
        for s in range(segs):
            ang = (s / segs) * math.pi * 2.0
            vx = math.cos(ang) * r_val * 1.06
            vy = math.sin(ang) * r_val * 0.84
            ring.append(bm.verts.new((vx, vy, z_val + 0.04)))
        rings_p.append(ring)

    for i in range(len(rings_p) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((rings_p[i][s], rings_p[i + 1][s], rings_p[i + 1][sn], rings_p[i][sn]))
            f.smooth = True
            u0, u1 = s / segs, (s + 1) / segs
            v0, v1 = i / len(profile), (i + 1) / len(profile)
            for loop, uv in zip(f.loops, [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]):
                loop[uv_layer].uv = uv

    # Add 4 beveled corner feet
    for k in range(4):
        ang = (k / 4) * math.pi * 2.0 + math.pi / 4.0
        cx, cy = math.cos(ang) * 0.98 * 1.06, math.sin(ang) * 0.98 * 0.84
        mat_foot = Matrix.Translation((cx, cy, 0.06)) @ Euler((0, 0, ang)).to_matrix().to_4x4()
        ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat_foot @ Matrix.Diagonal((0.24, 0.16, 0.10, 1.0)))
        for v in ret["verts"]:
            for f in v.link_faces:
                f.smooth = False

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    pot_mesh = bpy.data.meshes.new("Pot_Body")
    bm.to_mesh(pot_mesh)
    bm.free()
    pot_obj = bpy.data.objects.new("Pot_Body", pot_mesh)
    pot_obj.data.materials.append(mats["pot"])
    link_obj(pot_obj, col)

    # 4. Mounded Akadama Soil Bed
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.18)
    uv_layer = bm.loops.layers.uv.verify()
    for v in bm.verts:
        p = v.co
        p.x *= 1.04
        p.y *= 0.82
        p.z = 0.28 + (p.z * 0.12 if p.z > 0 else p.z * 0.04)
        p.z += noise.fractal(Vector((p.x * 2.2, p.y * 2.2, 1.3)), 0.7, 2.0, 3) * 0.035
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_layer].uv = (co.x * 0.4 + 0.5, co.y * 0.4 + 0.5)
    soil_mesh = bpy.data.meshes.new("Pot_Soil")
    bm.to_mesh(soil_mesh)
    bm.free()
    soil_obj = bpy.data.objects.new("Pot_Soil", soil_mesh)
    soil_obj.data.materials.append(mats["soil"])
    link_obj(soil_obj, col)

    # 5. Cushion Moss Mounds on Soil
    moss_spots = [
        (0.55, 0.35, 0.36, 0.34),
        (-0.58, 0.28, 0.36, 0.30),
        (-0.42, -0.44, 0.35, 0.28),
        (0.52, -0.38, 0.35, 0.32),
    ]
    for idx, (mx, my, mz, mr) in enumerate(moss_spots, 1):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=mr)
        uv_layer = bm.loops.layers.uv.verify()
        for v in bm.verts:
            p = v.co
            p.z = p.z * 0.32
            p.z += noise.fractal(Vector((p.x * 4 + idx, p.y * 4, 2.0)), 0.7, 2.0, 2) * 0.025
        for f in bm.faces:
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = (loop.vert.co.x + 0.5, loop.vert.co.y + 0.5)
        m_mesh = bpy.data.meshes.new(f"Pot_Moss_{idx:02d}")
        bm.to_mesh(m_mesh)
        bm.free()
        m_obj = bpy.data.objects.new(f"Pot_Moss_{idx:02d}", m_mesh)
        m_obj.location = (mx, my, mz)
        m_obj.data.materials.append(mats["moss"])
        link_obj(m_obj, col)

    # 6. Garden Accent Stones
    stone_spots = [
        (1.58, 0.48, 0.08, 0.16),
        (1.38, 0.74, 0.07, 0.11),
        (-1.62, -0.36, 0.08, 0.18),
        (-1.45, 0.65, 0.07, 0.12),
    ]
    for idx, (sx, sy, sz, sr) in enumerate(stone_spots, 1):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=sr)
        for v in bm.verts:
            n = noise.turbulence_vector(v.co * 5.0 + Vector((idx, idx * 2, 0)), 2, False)
            v.co.x *= 1.25
            v.co.z *= 0.68
            v.co += n * (sr * 0.25)
        for f in bm.faces:
            f.smooth = False
        s_mesh = bpy.data.meshes.new(f"Island_Stone_{idx:02d}")
        bm.to_mesh(s_mesh)
        bm.free()
        s_obj = bpy.data.objects.new(f"Island_Stone_{idx:02d}", s_mesh)
        s_obj.location = (sx, sy, sz)
        s_obj.data.materials.append(mats["rock"])
        link_obj(s_obj, col)

    # 7. Miniature Japanese Stone Lantern (Toro) on island right terrace
    lx, ly, lz = 1.62, -0.58, 0.06
    bm = bmesh.new()
    # Base, shaft, firebox frame, roof, finial
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.17, radius2=0.13, depth=0.08, matrix=Matrix.Translation((0, 0, 0.04)))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.065, radius2=0.055, depth=0.22, matrix=Matrix.Translation((0, 0, 0.19)))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.12, radius2=0.12, depth=0.04, matrix=Matrix.Translation((0, 0, 0.31)))
    # 4 corner pillars around firebox
    for p_idx in range(4):
        pa = (p_idx / 4) * math.pi * 2.0 + math.pi / 4.0
        pm = Matrix.Translation((math.cos(pa) * 0.075, math.sin(pa) * 0.075, 0.39)) @ Matrix.Diagonal((0.025, 0.025, 0.12, 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=pm)
    # Curved pagoda roof + finial
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=0.21, radius2=0.04, depth=0.12, matrix=Matrix.Translation((0, 0, 0.51)))
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.036, matrix=Matrix.Translation((0, 0, 0.59)))
    l_mesh = bpy.data.meshes.new("Island_Lantern")
    bm.to_mesh(l_mesh)
    bm.free()
    l_obj = bpy.data.objects.new("Island_Lantern", l_mesh)
    l_obj.location = (lx, ly, lz)
    l_obj.data.materials.append(mats["lantern_stone"])
    link_obj(l_obj, col)

    # Glowing lantern core
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.052)
    core_mesh = bpy.data.meshes.new("Island_Lantern_Core")
    bm.to_mesh(core_mesh)
    bm.free()
    core_obj = bpy.data.objects.new("Island_Lantern_Core", core_mesh)
    core_obj.location = (lx, ly, lz + 0.39)
    core_obj.data.materials.append(mats["lantern_glow"])
    link_obj(core_obj, col)

    # 8. Floating Satellite Rock Shards below island
    sat_specs = [
        (2.05, 0.75, -1.05, 0.24),
        (-2.10, 0.60, -1.25, 0.20),
        (-1.35, -1.65, -1.45, 0.22),
        (1.25, -1.70, -1.35, 0.18),
        (0.15, 2.05, -1.60, 0.19),
    ]
    for idx, (sx, sy, sz, sr) in enumerate(sat_specs, 1):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=sr)
        for v in bm.verts:
            v.co.z *= 1.45
            n = noise.turbulence_vector(v.co * 4.5 + Vector((idx * 3, 1, 2)), 2, False)
            v.co += n * (sr * 0.28)
        for f in bm.faces:
            f.smooth = False
        sh_mesh = bpy.data.meshes.new(f"Island_Satellite_{idx:02d}")
        bm.to_mesh(sh_mesh)
        bm.free()
        sh_obj = bpy.data.objects.new(f"Island_Satellite_{idx:02d}", sh_mesh)
        sh_obj.location = (sx, sy, sz)
        sh_obj.data.materials.append(mats["rock"])
        link_obj(sh_obj, col)


def add_leaf_blade_to_bmesh(bm, uv_layer, matrix, length, width, arch=0.025, cup=0.015):
    # 7-vertex cupped lanceolate botanical leaf blade
    pts_local = [
        Vector((0.0, 0.0, 0.0)),                    # 0 stem base
        Vector((-width * 0.48, length * 0.32, cup + arch * 0.55)),  # 1 left mid
        Vector((0.0, length * 0.34, arch * 0.75)),                  # 2 center mid
        Vector((width * 0.48, length * 0.32, cup + arch * 0.55)),   # 3 right mid
        Vector((-width * 0.36, length * 0.72, cup * 0.7 + arch * 0.85)),  # 4 left upper
        Vector((0.0, length * 0.74, arch)),                         # 5 center upper
        Vector((width * 0.36, length * 0.72, cup * 0.7 + arch * 0.85)),   # 6 right upper
        Vector((0.0, length, arch * 0.35)),                         # 7 leaf tip
    ]
    uvs_local = [
        (0.5, 0.0),
        (0.08, 0.34),
        (0.5, 0.34),
        (0.92, 0.34),
        (0.18, 0.74),
        (0.5, 0.74),
        (0.82, 0.74),
        (0.5, 1.0),
    ]
    verts = [bm.verts.new(matrix @ p) for p in pts_local]
    faces_idx = [
        (0, 2, 1),
        (0, 3, 2),
        (1, 2, 5, 4),
        (2, 3, 6, 5),
        (4, 5, 7),
        (5, 6, 7),
    ]
    for f_ids in faces_idx:
        f = bm.faces.new([verts[k] for k in f_ids])
        f.smooth = True
        for loop, k in zip(f.loops, f_ids):
            loop[uv_layer].uv = uvs_local[k]


def add_subtwig_to_bmesh(bm, uv_layer, p_start, p_end, r_start=0.021, r_end=0.008, rings=6, radial=6):
    """Build a short arched woody sub-twig connecting branch joint to foliage tuft."""
    mid = (p_start + p_end) * 0.5 + Vector((0.0, 0.0, 0.035))
    pts = [p_start, mid, p_end]
    ring_verts = []
    up_ref = Vector((0, 0, 1))
    prev_tangent = None
    prev_normal = None

    for i in range(rings + 1):
        t = i / rings
        center = eval_catmull_rom(pts, t)
        p_a = eval_catmull_rom(pts, max(0.0, t - 0.02))
        p_b = eval_catmull_rom(pts, min(1.0, t + 0.02))
        tangent = (p_b - p_a).normalized()
        if tangent.length < 1e-5:
            tangent = Vector((0, 0, 1))
        if prev_normal is None:
            ref = Vector((1, 0, 0)) if abs(tangent.dot(up_ref)) > 0.92 else up_ref
            normal = tangent.cross(ref).normalized()
        else:
            normal = (prev_tangent.rotation_difference(tangent) @ prev_normal).normalized()
        binormal = tangent.cross(normal).normalized()
        prev_tangent = tangent
        prev_normal = normal

        r = r_start * (1.0 - t) + r_end * t
        ring = []
        for j in range(radial):
            ang = (j / radial) * math.pi * 2.0
            pos = center + (normal * math.cos(ang) + binormal * math.sin(ang)) * r
            ring.append(bm.verts.new(pos))
        ring_verts.append(ring)

    twig_faces = []
    for i in range(rings):
        r0 = ring_verts[i]
        r1 = ring_verts[i + 1]
        for j in range(radial):
            jn = (j + 1) % radial
            f = bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = (j / radial, i / rings)
            twig_faces.append(f)
    return twig_faces


def create_foliage_pad(name, joint_pos, twig_vec, scale_factor, branch_idx, seed, mats, col):
    rng = random.Random(seed)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # 1. Woody sub-twig stalk from branch joint (0,0,0) to tuft center (twig_vec)
    twig_faces = add_subtwig_to_bmesh(
        bm,
        uv_layer,
        Vector((0.0, 0.0, 0.0)),
        twig_vec,
        r_start=0.021,
        r_end=0.008,
    )

    # 2. Compact, crisply separated rosette of 44 curved botanical leaf blades at twig_vec
    blade_count = 44
    leaf_faces = []
    for i in range(blade_count):
        frac = (i + 0.5) / blade_count
        r = math.sqrt(frac) * 0.175 * scale_factor
        theta = i * 2.39996323 + rng.uniform(-0.14, 0.14)

        lx = twig_vec.x + math.cos(theta) * r * 1.12
        ly = twig_vec.y + math.sin(theta) * r * 0.96
        lz = twig_vec.z + (1.0 - frac) * 0.085 * scale_factor + rng.uniform(-0.015, 0.02)

        yaw = theta + rng.uniform(-0.35, 0.35)
        pitch = rng.uniform(-0.12, 0.32) + (frac * 0.25)
        roll = rng.uniform(-0.18, 0.18)

        mat_xform = (
            Matrix.Translation((lx, ly, lz))
            @ Euler((pitch, roll, yaw), "XYZ").to_matrix().to_4x4()
        )
        length = rng.uniform(0.082, 0.118) * scale_factor
        width = length * rng.uniform(0.46, 0.60)
        before = len(bm.faces)
        add_leaf_blade_to_bmesh(
            bm,
            uv_layer,
            mat_xform,
            length,
            width,
            arch=0.018 * scale_factor,
            cup=0.010 * scale_factor,
        )
        bm.faces.ensure_lookup_table()
        for f_i in range(before, len(bm.faces)):
            leaf_faces.append(bm.faces[f_i])

    # Assign material indices: 0 = Mat_Bark (sub-twig), 1 = Mat_Leaf_B{branch_idx}
    for f in twig_faces:
        f.material_index = 0
    for f in leaf_faces:
        f.material_index = 1

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = joint_pos
    obj.data.materials.append(mats["bark"])
    obj.data.materials.append(mats["leaf_branches"][(branch_idx - 1) % 4])

    if col:
        link_obj(obj, col)
    return obj


def create_blossom_obj(name, world_pos, scale_factor, seed, mats, col):
    rng = random.Random(seed)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    # Delicate flower pedicel stem rising from twig tip (material_index 2 = bark)
    pedicel_top = Vector((0.0, 0.0, 0.13 * scale_factor))
    pedicel_faces = add_subtwig_to_bmesh(
        bm,
        uv_layer,
        Vector((0.0, 0.0, -0.02)),
        pedicel_top,
        r_start=0.008,
        r_end=0.005,
        rings=4,
        radial=5,
    )

    # 5 cupped radial sakura-style petals perched at pedicel_top (material_index 0)
    petal_faces = []
    for k in range(5):
        ang = (k / 5.0) * math.pi * 2.0 + rng.uniform(-0.08, 0.08)
        p_mat = Matrix.Translation(pedicel_top) @ Euler((0.28, 0.0, ang), "XYZ").to_matrix().to_4x4()
        before = len(bm.faces)
        add_leaf_blade_to_bmesh(
            bm,
            uv_layer,
            p_mat,
            length=0.105 * scale_factor,
            width=0.072 * scale_factor,
            arch=0.022 * scale_factor,
            cup=0.018 * scale_factor,
        )
        bm.faces.ensure_lookup_table()
        for f_i in range(before, len(bm.faces)):
            petal_faces.append(f_i)

    # Golden stamen dome center (material_index 1)
    core_before = len(bm.faces)
    bmesh.ops.create_icosphere(
        bm,
        subdivisions=2,
        radius=0.026 * scale_factor,
        matrix=Matrix.Translation(pedicel_top + Vector((0, 0, 0.022 * scale_factor))),
    )
    bm.faces.ensure_lookup_table()
    core_faces = list(range(core_before, len(bm.faces)))
    for f in pedicel_faces:
        f.material_index = 2

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = world_pos
    obj.rotation_euler = (
        rng.uniform(-0.18, 0.18),
        rng.uniform(-0.18, 0.18),
        rng.uniform(0, math.pi * 2),
    )
    obj.data.materials.append(mats["blossom_petal"])
    obj.data.materials.append(mats["blossom_core"])
    obj.data.materials.append(mats["bark"])

    for f_i in core_faces:
        obj.data.polygons[f_i].material_index = 1

    if col:
        link_obj(obj, col)
    return obj


def build_bonsai_tree(mats, col):
    soil_top_z = 0.36

    # 1. 4 Gnarled Exposed Roots (Nebari: Root_01..04)
    root_specs = [
        ("Root_01", [(0.08, 0.04, soil_top_z + 0.14), (0.30, 0.18, soil_top_z + 0.07), (0.58, 0.26, soil_top_z - 0.02), (0.82, 0.34, soil_top_z - 0.10)]),
        ("Root_02", [(-0.08, 0.05, soil_top_z + 0.14), (-0.34, 0.20, soil_top_z + 0.07), (-0.62, 0.28, soil_top_z - 0.03), (-0.86, 0.32, soil_top_z - 0.11)]),
        ("Root_03", [(-0.05, -0.07, soil_top_z + 0.14), (-0.24, -0.30, soil_top_z + 0.06), (-0.46, -0.46, soil_top_z - 0.04), (-0.64, -0.58, soil_top_z - 0.12)]),
        ("Root_04", [(0.07, -0.06, soil_top_z + 0.14), (0.28, -0.26, soil_top_z + 0.06), (0.54, -0.40, soil_top_z - 0.03), (0.76, -0.52, soil_top_z - 0.11)]),
    ]
    for idx, (r_name, pts) in enumerate(root_specs, 1):
        create_tapered_curve_mesh(
            r_name,
            pts,
            r_start=0.115,
            r_end=0.022,
            rings=12,
            radial=10,
            wobble=0.10,
            seed=100 + idx,
            pivot_at_start=True,
            mat=mats["bark"],
            col=col,
        )

    # 2. Classic Moyogi S-Curve Bonsai Trunk split into Trunk_01..04
    trunk_pts = [
        (0.00, 0.00, soil_top_z - 0.05),
        (-0.22, 0.10, soil_top_z + 0.42),
        (0.24, -0.10, soil_top_z + 0.94),
        (-0.10, 0.12, soil_top_z + 1.44),
        (0.08, -0.04, soil_top_z + 1.92),
    ]
    for i in range(4):
        t0 = i / 4.0
        t1 = (i + 1) / 4.0
        create_tapered_curve_mesh(
            f"Trunk_{i + 1:02d}",
            trunk_pts,
            r_start=0.22,
            r_end=0.075,
            rings=12,
            radial=14,
            t_min=t0,
            t_max=t1,
            wobble=0.08,
            seed=200 + i,
            pivot_at_start=True,
            mat=mats["bark"],
            col=col,
        )

    # 3. 4 Sweeping Primary Boughs (Branch_01..04) in 4 distinct 3D quadrants + forked sub-twigs
    branch_defs = [
        # B1 (+X / -Y lower-right): 审美偏好
        {
            "name": "Branch_01",
            "t_trunk": 0.40,
            "pts": [
                eval_catmull_rom(trunk_pts, 0.40),
                eval_catmull_rom(trunk_pts, 0.40) + Vector((0.54, -0.14, -0.05)),
                eval_catmull_rom(trunk_pts, 0.40) + Vector((1.08, -0.26, 0.14)),
                eval_catmull_rom(trunk_pts, 0.40) + Vector((1.52, -0.32, 0.30)),
            ],
            "pads": [
                (0.42, Vector((-0.02, 0.40, 0.18)), 0.96),
                (0.56, Vector((0.06, -0.44, 0.16)), 0.98),
                (0.72, Vector((0.16, 0.44, 0.22)), 0.94),
                (0.84, Vector((0.24, -0.42, 0.24)), 0.94),
                (0.92, Vector((0.10, 0.04, 0.36)), 1.00),
                (1.00, Vector((0.34, -0.04, 0.06)), 1.04),
            ],
        },
        # B2 (-X / +Y mid-left): 在用工具
        {
            "name": "Branch_02",
            "t_trunk": 0.58,
            "pts": [
                eval_catmull_rom(trunk_pts, 0.58),
                eval_catmull_rom(trunk_pts, 0.58) + Vector((-0.54, 0.14, -0.03)),
                eval_catmull_rom(trunk_pts, 0.58) + Vector((-1.08, 0.26, 0.16)),
                eval_catmull_rom(trunk_pts, 0.58) + Vector((-1.50, 0.34, 0.32)),
            ],
            "pads": [
                (0.42, Vector((0.02, -0.40, 0.18)), 0.96),
                (0.56, Vector((-0.06, 0.44, 0.16)), 0.98),
                (0.72, Vector((-0.16, -0.44, 0.22)), 0.94),
                (0.84, Vector((-0.24, 0.42, 0.24)), 0.94),
                (0.92, Vector((-0.10, -0.02, 0.36)), 1.00),
                (1.00, Vector((-0.34, 0.04, 0.06)), 1.04),
            ],
        },
        # B3 (-Y front-sweeping bough): 创意表达
        {
            "name": "Branch_03",
            "t_trunk": 0.74,
            "pts": [
                eval_catmull_rom(trunk_pts, 0.74),
                eval_catmull_rom(trunk_pts, 0.74) + Vector((-0.10, -0.48, 0.04)),
                eval_catmull_rom(trunk_pts, 0.74) + Vector((-0.20, -0.96, 0.24)),
                eval_catmull_rom(trunk_pts, 0.74) + Vector((-0.26, -1.32, 0.38)),
            ],
            "pads": [
                (0.42, Vector((0.40, 0.02, 0.18)), 0.94),
                (0.56, Vector((-0.42, -0.04, 0.18)), 0.96),
                (0.72, Vector((0.42, -0.18, 0.24)), 0.92),
                (0.84, Vector((-0.42, -0.20, 0.24)), 0.92),
                (0.92, Vector((0.02, -0.06, 0.36)), 0.98),
                (1.00, Vector((-0.04, -0.34, 0.08)), 1.02),
            ],
        },
        # B4 (+Y back / Apex crown bough): 活跃项目
        {
            "name": "Branch_04",
            "t_trunk": 0.94,
            "pts": [
                eval_catmull_rom(trunk_pts, 0.94),
                eval_catmull_rom(trunk_pts, 0.94) + Vector((0.12, 0.42, 0.16)),
                eval_catmull_rom(trunk_pts, 0.94) + Vector((0.08, 0.84, 0.36)),
                eval_catmull_rom(trunk_pts, 0.94) + Vector((-0.06, 1.12, 0.48)),
            ],
            "pads": [
                (0.36, Vector((-0.42, -0.04, 0.20)), 0.96),
                (0.54, Vector((0.44, 0.04, 0.20)), 0.96),
                (0.72, Vector((-0.40, 0.22, 0.24)), 0.94),
                (0.86, Vector((0.40, 0.24, 0.24)), 0.94),
                (0.94, Vector((0.00, 0.06, 0.38)), 1.02),
                (1.00, Vector((-0.04, 0.36, 0.10)), 1.04),
            ],
        },
    ]

    # Collect all 24 pad centers, relax any close pairs so min pairwise distance >= 0.47
    pad_items = []
    for b_idx, bdef in enumerate(branch_defs, 1):
        create_tapered_curve_mesh(
            bdef["name"],
            bdef["pts"],
            r_start=0.074,
            r_end=0.018,
            rings=14,
            radial=10,
            wobble=0.07,
            seed=300 + b_idx,
            pivot_at_start=True,
            mat=mats["bark"],
            col=col,
        )
        for p_idx, (t_pos, twig_vec, sc) in enumerate(bdef["pads"], 1):
            joint_pos = eval_catmull_rom(bdef["pts"], t_pos)
            pad_items.append({
                "b_idx": b_idx,
                "p_idx": p_idx,
                "t_pos": t_pos,
                "joint": joint_pos,
                "center": joint_pos + twig_vec,
                "scale": sc,
            })

    target_sep = 0.48
    for _ in range(40):
        moved = False
        for i in range(len(pad_items)):
            for j in range(i + 1, len(pad_items)):
                diff = pad_items[i]["center"] - pad_items[j]["center"]
                dist = diff.length
                if dist < target_sep and dist > 1e-5:
                    push = diff.normalized() * ((target_sep - dist) * 0.52)
                    pad_items[i]["center"] += push
                    pad_items[j]["center"] -= push
                    moved = True
        if not moved:
            break

    # Build relaxed foliage pads and blossoms
    for item in pad_items:
        b_idx = item["b_idx"]
        p_idx = item["p_idx"]
        twig_vec = item["center"] - item["joint"]
        create_foliage_pad(
            f"Leaf_B{b_idx}_{p_idx:02d}",
            item["joint"],
            twig_vec,
            scale_factor=item["scale"],
            branch_idx=b_idx,
            seed=500 + b_idx * 20 + p_idx,
            mats=mats,
            col=col,
        )

    for b_idx in range(1, 5):
        b_pads = [p for p in pad_items if p["b_idx"] == b_idx]
        for f_idx, pad_ref in enumerate([1, 2], 1):
            p_item = b_pads[pad_ref]
            b_pos = p_item["center"] + Vector((0.0, 0.0, 0.055 * p_item["scale"]))
            create_blossom_obj(
                f"Blossom_B{b_idx}_{f_idx:02d}",
                b_pos,
                scale_factor=1.18,
                seed=800 + b_idx * 10 + f_idx,
                mats=mats,
                col=col,
            )

    min_dist = float("inf")
    closest_pair = None
    for i in range(len(pad_items)):
        for j in range(i + 1, len(pad_items)):
            d = (pad_items[i]["center"] - pad_items[j]["center"]).length
            if d < min_dist:
                min_dist = d
                closest_pair = (
                    f"Leaf_B{pad_items[i]['b_idx']}_{pad_items[i]['p_idx']:02d}",
                    f"Leaf_B{pad_items[j]['b_idx']}_{pad_items[j]['p_idx']:02d}",
                )
    print(f"Leaf pad min pairwise distance: {min_dist:.3f} (closest: {closest_pair})")


def main():
    os.makedirs(os.path.dirname(BLEND_PATH), exist_ok=True)
    os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)

    clear_scene()
    col_island = ensure_collection("Island_Environment")
    col_bonsai = ensure_collection("Bonsai_Slots")

    textures = generate_textures()
    mats = create_materials(textures)
    build_island_and_pot(mats, col_island)
    build_bonsai_tree(mats, col_bonsai)

    bpy.context.scene.render.filepath = "//"
    bpy.ops.file.pack_all()
    # Write only the scene datablock tree so UI/FileSelect buffers never embed local $HOME paths
    bpy.data.libraries.write(
        BLEND_PATH,
        {bpy.context.scene},
        fake_user=False,
        compress=False,
    )
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
    )

    tri_total = sum(
        sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
        for obj in bpy.data.objects
        if obj.type == "MESH"
    )
    print(f"Saved blend: {BLEND_PATH}")
    print(f"Exported GLB: {GLB_PATH} ({os.path.getsize(GLB_PATH) / 1024:.1f} KB, {tri_total} tris)")


if __name__ == "__main__":
    main()
