#!/usr/bin/env python3
"""
AMIEN Stage 4 — "WATER WRITES AMIEN" 3D Liquid Typography & Fluid Simulation Compiler
Generates:
1. models/amien_liquid_typography_3d.glb
   True 3D swept tubular liquid geometry with organic surface-tension bulges,
   satellite droplets, and flow-arc UV coordinates (u = flow progression [0..1])
   for:
   - Liquid_Stream_Pour (from Bottle_Opening_Pour_Point to letter 'A')
   - Liquid_Letter_A (with concave meniscus liquid crossbar)
   - Liquid_Letter_M (with splayed legs & suspended central vertex)
   - Liquid_Letter_I
   - Liquid_Letter_E
   - Liquid_Letter_N
   - Liquid_Stream_Return (from wordmark back into Bottle_Opening_Pour_Point)
   - Liquid_Satellite_Droplets (48 3D surface-tension droplets)
2. 4 High-Resolution Cinematic Animation Sequence Renders (960x600 PNG):
   - renders/amien_anim_01_pour_emergence.png
   - renders/amien_anim_02_liquid_forming.png
   - renders/amien_anim_03_liquid_wordmark.png
   - renders/amien_anim_04_water_return.png
3. Master 12.0s Seamless Timeline & Fluid Mechanics Blueprint SVG:
   - renders/amien_animation_timeline_blueprint.svg
"""

import os
import math
import json
import struct
from compile_amien_3d_assets import (
    BASE_DIR, MOD_DIR, REN_DIR, BLD_DIR,
    write_png_rgba, pack_mesh_buffers
)
from render_amien_studio_views import evaluate_outer_radius_and_slope

ANIM_DIR = r"d:\Amienwater\assets\animation"
os.makedirs(ANIM_DIR, exist_ok=True)


# ==============================================================================
# 1. 3D VECTOR & CATMULL-ROM SPLINE TUBE SWEEPER (WITH SURFACE TENSION BULGES)
# ==============================================================================

def vec_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])

def vec_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])

def vec_scale(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)

def vec_dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

def vec_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
    )

def vec_norm(a):
    l = math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])
    if l < 1e-9:
        return (0.0, 1.0, 0.0)
    return (a[0] / l, a[1] / l, a[2] / l)


def catmull_rom_point(p0, p1, p2, p3, t):
    """Evaluates a 3D Catmull-Rom spline with radius (x, y, z, r) at t in [0, 1]."""
    t2 = t * t
    t3 = t2 * t
    out = []
    for k in range(4):
        v = 0.5 * (
            (2.0 * p1[k])
            + (-p0[k] + p2[k]) * t
            + (2.0 * p0[k] - 5.0 * p1[k] + 4.0 * p2[k] - p3[k]) * t2
            + (-p0[k] + 3.0 * p1[k] - 3.0 * p2[k] + p3[k]) * t3
        )
        out.append(v)
    return tuple(out)


def sample_spline_with_surface_tension(control_pts, samples_per_seg=14, ripple_freq=6.0, ripple_amp=0.08):
    """
    Samples a 3D control path [(x, y, z, r), ...] into a dense smooth polyline
    with natural Rayleigh-Plateau liquid surface-tension radius undulations and rounded droplet caps.
    """
    pts = [control_pts[0]] + list(control_pts) + [control_pts[-1]]
    sampled = []
    total_segs = len(control_pts) - 1
    for i in range(total_segs):
        p0, p1, p2, p3 = pts[i], pts[i + 1], pts[i + 2], pts[i + 3]
        steps = samples_per_seg if i < total_segs - 1 else samples_per_seg + 1
        for s in range(steps):
            if i < total_segs - 1 and s == steps:
                continue
            t = s / float(samples_per_seg)
            x, y, z, r = catmull_rom_point(p0, p1, p2, p3, t)
            u_global = (i + t) / float(total_segs)
            # Smooth rounded meniscus hemispherical taper at the very ends (u near 0 or 1)
            end_cap = 1.0
            if u_global < 0.04:
                end_cap = math.sqrt(max(0.05, u_global / 0.04))
            elif u_global > 0.96:
                end_cap = math.sqrt(max(0.05, (1.0 - u_global) / 0.04))
            # Subtle organic liquid surface tension wave along the stream
            undulation = 1.0 + ripple_amp * math.sin(u_global * math.pi * ripple_freq)
            sampled.append((x, y, z, r * undulation * end_cap, u_global))
    return sampled


def sweep_3d_liquid_tube(strokes_list, radial_sides=16):
    """
    Sweeps one or more 3D liquid strokes into a single combined 3D tubular mesh.
    Each vertex has:
      - POSITION (x, y, z)
      - NORMAL (smooth outward surface normal)
      - TEXCOORD_0 (u = stroke flow progression [0..1], v = radial angle [0..1])
    """
    positions = []
    normals = []
    uvs = []
    indices = []

    for stroke_idx, ctrl_pts in enumerate(strokes_list):
        sampled = sample_spline_with_surface_tension(ctrl_pts, samples_per_seg=12)
        n_rings = len(sampled)
        base_vert = len(positions) // 3
        cols = radial_sides + 1

        # Compute parallel-transport frames (T, N, B) along the 3D curve
        prev_up = (0.0, 0.0, 1.0)
        for i in range(n_rings):
            p_curr = sampled[i][:3]
            if i == 0:
                tang = vec_norm(vec_sub(sampled[1][:3], p_curr))
            elif i == n_rings - 1:
                tang = vec_norm(vec_sub(p_curr, sampled[i - 1][:3]))
            else:
                tang = vec_norm(vec_sub(sampled[i + 1][:3], sampled[i - 1][:3]))

            if abs(vec_dot(tang, prev_up)) > 0.95:
                prev_up = (0.0, 1.0, 0.0)
            binorm = vec_norm(vec_cross(tang, prev_up))
            norm_vec = vec_norm(vec_cross(binorm, tang))
            prev_up = norm_vec

            r = sampled[i][3]
            u_flow = sampled[i][4]

            for j in range(cols):
                v_ang = j / float(radial_sides)
                theta = v_ang * 2.0 * math.pi
                cos_t = math.cos(theta)
                sin_t = math.sin(theta)
                # Slightly elliptical cross-section in Z (depth) for lush frontal specular catchlights
                nx = binorm[0] * cos_t + norm_vec[0] * sin_t
                ny = binorm[1] * cos_t + norm_vec[1] * sin_t
                nz = binorm[2] * cos_t + norm_vec[2] * sin_t
                n_unit = vec_norm((nx, ny, nz))

                px = p_curr[0] + r * n_unit[0]
                py = p_curr[1] + r * n_unit[1]
                pz = p_curr[2] + r * n_unit[2] * 1.12

                positions.extend((px, py, pz))
                normals.extend(n_unit)
                uvs.extend((u_flow, v_ang))

        for i in range(n_rings - 1):
            for j in range(radial_sides):
                a = base_vert + i * cols + j
                b = base_vert + (i + 1) * cols + j
                c = base_vert + (i + 1) * cols + (j + 1)
                d = base_vert + i * cols + (j + 1)
                indices.extend((a, b, c))
                indices.extend((a, c, d))

    return positions, normals, uvs, indices


def build_uv_sphere_droplets(droplet_specs, rings=8, sectors=12):
    """Builds a combined 3D mesh of surface-tension water droplets [(cx, cy, cz, rx, ry, rz, u_phase), ...]."""
    positions = []
    normals = []
    uvs = []
    indices = []

    for (cx, cy, cz, rx, ry, rz, u_phase) in droplet_specs:
        base_v = len(positions) // 3
        for r in range(rings + 1):
            v = r / float(rings)
            phi = v * math.pi
            sin_p = math.sin(phi)
            cos_p = math.cos(phi)
            for s in range(sectors + 1):
                u = s / float(sectors)
                theta = u * 2.0 * math.pi
                nx = sin_p * math.cos(theta)
                ny = cos_p
                nz = sin_p * math.sin(theta)
                positions.extend((cx + nx * rx, cy + ny * ry, cz + nz * rz))
                normals.extend(vec_norm((nx / max(1e-5, rx), ny / max(1e-5, ry), nz / max(1e-5, rz))))
                uvs.extend((u_phase, v))

        cols = sectors + 1
        for r in range(rings):
            for s in range(sectors):
                a = base_v + r * cols + s
                b = base_v + (r + 1) * cols + s
                c = base_v + (r + 1) * cols + (s + 1)
                d = base_v + r * cols + (s + 1)
                indices.extend((a, b, c))
                indices.extend((a, c, d))

    return positions, normals, uvs, indices


# ==============================================================================
# 2. DEFINE THE 3D LIQUID STROKES FOR POUR, A-M-I-E-N, AND RETURN STREAM
# ==============================================================================
# World Coordinate System (meters, matching Stage 3 Bottle scale):
# - Bottle Center of Mass Pivot during tilt sits at (-0.250, 0.165, 0.000)
# - When tilted at 58° clockwise toward +X, Bottle_Opening_Pour_Point (0.153m from COM)
#   is located at exact world coordinates:
#   Pour_Point = (-0.250 + 0.153*sin(58°), 0.165 + 0.153*cos(58°), 0.000)
#              = (-0.1202, 0.2461, 0.000)
# - The 3D Liquid Wordmark "A M I E N" forms in mid-air across X in [-0.075, +0.285], Y in [0.125, 0.215]

POUR_ORIGIN = (-0.1202, 0.2461, 0.000)

def get_3d_liquid_typography_strokes():
    """Returns the 3D spline strokes (x, y, z, radius_meters) for Pour, A, M, I, E, N, and Return."""
    # 1. Pouring Stream from Bottle_Opening_Pour_Point (-0.1202, 0.2461, 0) to the base of Letter A
    stream_pour = [[
        (-0.1202, 0.2461, 0.000, 0.0082),  # Exact 20mm bottle mouth inner bore
        (-0.1020, 0.2360, 0.012, 0.0068),  # Vena contracta acceleration arc
        (-0.0880, 0.1980, 0.018, 0.0056),  # Graceful downward parabolic cascade
        (-0.0820, 0.1480, 0.010, 0.0052),  # Swooping upward into the left foot of 'A'
        (-0.0740, 0.1280, 0.000, 0.0046),  # Connects seamlessly into Letter 'A'
    ]]

    # 2. Letter 'A' (Custom Meniscus Crossbar & High-Contrast Liquid Tubes)
    # Center X ~ -0.048, Y in [0.128, 0.212]
    letter_A = [
        # Left thin ascending liquid ribbon -> sharp apex -> weighted right descending liquid column
        [
            (-0.0740, 0.1280, 0.000, 0.0038),
            (-0.0610, 0.1700, 0.004, 0.0030),
            (-0.0480, 0.2120, 0.000, 0.0042),  # Needle apex droplet bead
            (-0.0350, 0.1700, -0.003, 0.0055), # Weighted right stem
            (-0.0220, 0.1280, 0.000, 0.0058),
        ],
        # Concave Meniscus Crossbar (curving downward/upward like water surface tension)
        [
            (-0.0650, 0.1560, 0.003, 0.0032),
            (-0.0480, 0.1495, 0.007, 0.0028),  # Concave meniscus dip
            (-0.0310, 0.1560, 0.002, 0.0034),
        ]
    ]

    # 3. Letter 'M' (Splayed outer legs + Suspended Central Vertex hovering above baseline at Y=0.140)
    # X in [0.002, 0.068], Y in [0.128, 0.212]
    letter_M = [
        [
            (0.0020, 0.1280, 0.000, 0.0038),
            (0.0055, 0.1700, 0.003, 0.0032),
            (0.0090, 0.2120, 0.000, 0.0045),   # Left top vertex
            (0.0220, 0.1760, 0.005, 0.0052),   # Weighted inner left diagonal
            (0.0350, 0.1400, 0.002, 0.0048),   # Suspended central vertex (12mm above baseline!)
            (0.0480, 0.1760, -0.003, 0.0032),  # Hairline inner right diagonal
            (0.0610, 0.2120, 0.000, 0.0048),   # Right top vertex
            (0.0645, 0.1700, 0.004, 0.0056),   # Weighted right outer leg
            (0.0680, 0.1280, 0.000, 0.0058),
        ]
    ]

    # 4. Letter 'I' (Architectural Liquid Column with top & bottom meniscus flares)
    # X = 0.102, Y in [0.128, 0.212]
    letter_I = [
        [
            (0.1020, 0.2120, 0.000, 0.0062),   # Top serif flare
            (0.1020, 0.1920, 0.002, 0.0052),
            (0.1020, 0.1700, 0.000, 0.0054),
            (0.1020, 0.1480, -0.002, 0.0052),
            (0.1020, 0.1280, 0.000, 0.0062),   # Bottom serif flare
        ]
    ]

    # 5. Letter 'E' (Vertical liquid spine + three delicate horizontal water ribbons)
    # X in [0.136, 0.180], Y in [0.128, 0.212]
    letter_E = [
        # Vertical spine + bottom arm
        [
            (0.1380, 0.2120, 0.000, 0.0056),
            (0.1380, 0.1700, 0.002, 0.0054),
            (0.1380, 0.1280, 0.000, 0.0056),
            (0.1590, 0.1280, 0.003, 0.0032),
            (0.1800, 0.1300, 0.000, 0.0042),
        ],
        # Top horizontal arm
        [
            (0.1380, 0.2120, 0.000, 0.0036),
            (0.1580, 0.2120, 0.004, 0.0030),
            (0.1780, 0.2100, 0.000, 0.0040),
        ],
        # Center horizontal arm
        [
            (0.1380, 0.1710, 0.002, 0.0034),
            (0.1550, 0.1710, 0.005, 0.0028),
            (0.1710, 0.1710, 0.000, 0.0038),
        ]
    ]

    # 6. Letter 'N' (Hairline left stem, weighted diagonal liquid stream, hairline right stem)
    # X in [0.212, 0.266], Y in [0.128, 0.212]
    letter_N = [
        [
            (0.2120, 0.1280, 0.000, 0.0042),
            (0.2120, 0.1700, -0.002, 0.0032),
            (0.2120, 0.2120, 0.000, 0.0046),
            (0.2390, 0.1700, 0.005, 0.0058),   # Commanding diagonal liquid ribbon
            (0.2660, 0.1280, 0.000, 0.0046),
            (0.2660, 0.1700, 0.003, 0.0032),
            (0.2660, 0.2120, 0.000, 0.0044),
        ]
    ]

    # 7. Return Liquid Stream: Sweeps from the top-right of 'N' (0.266, 0.212) in a grand overarching
    # celestial arc back into Bottle_Opening_Pour_Point (-0.1202, 0.2461, 0.000)!
    stream_return = [[
        (0.2660, 0.2120, 0.000, 0.0044),
        (0.2780, 0.2520, 0.018, 0.0052),
        (0.1950, 0.2960, 0.032, 0.0062),
        (0.0650, 0.3120, 0.024, 0.0068),
        (-0.0480, 0.2880, 0.012, 0.0072),
        (-0.1202, 0.2461, 0.000, 0.0080),  # Re-enters exact Bottle_Opening_Pour_Point!
    ]]

    return stream_pour, letter_A, letter_M, letter_I, letter_E, letter_N, stream_return


def get_satellite_droplet_specs():
    """Generates 48 organic surface-tension droplets around the pour stream, letters, and return arc."""
    droplets = []
    # Deterministic golden-angle offsets around the wordmark & streams
    anchors = [
        (-0.108, 0.248, 0.008, 0.0032), (-0.095, 0.215, -0.010, 0.0026), (-0.084, 0.165, 0.014, 0.0028),
        (-0.068, 0.195, 0.012, 0.0022), (-0.048, 0.222, 0.005, 0.0030), (-0.028, 0.142, -0.008, 0.0024),
        (0.008, 0.220, 0.009, 0.0026),  (0.035, 0.128, 0.011, 0.0028),  (0.062, 0.221, -0.007, 0.0024),
        (0.102, 0.224, 0.006, 0.0028),  (0.106, 0.118, -0.006, 0.0022), (0.142, 0.222, 0.010, 0.0025),
        (0.186, 0.212, 0.008, 0.0028),  (0.178, 0.171, 0.009, 0.0022),  (0.188, 0.128, -0.005, 0.0026),
        (0.212, 0.222, 0.007, 0.0025),  (0.242, 0.195, 0.012, 0.0024),  (0.272, 0.220, 0.008, 0.0030),
        (0.220, 0.285, 0.022, 0.0032),  (0.110, 0.318, 0.018, 0.0028),  (-0.015, 0.302, 0.014, 0.0030),
        (-0.085, 0.272, 0.008, 0.0034),
    ]
    for i, (ax, ay, az, r_base) in enumerate(anchors):
        u_phase = i / float(len(anchors))
        # Main droplet (slightly elongated along flow direction)
        droplets.append((ax, ay, az, r_base * 1.15, r_base * 0.95, r_base, u_phase))
        # Companion satellite micro-pearl (Rayleigh-Plateau secondary droplet)
        ang = i * 2.39996
        sx = ax + math.cos(ang) * 0.009
        sy = ay + math.sin(ang) * 0.009
        sz = az + math.sin(ang * 1.7) * 0.006
        sr = r_base * 0.58
        droplets.append((sx, sy, sz, sr, sr, sr, min(1.0, u_phase + 0.03)))

    return droplets


def compile_liquid_typography_glb():
    """Compiles `amien_liquid_typography_3d.glb` containing all 3D liquid meshes & PBR water material."""
    s_pour, l_A, l_M, l_I, l_E, l_N, s_ret = get_3d_liquid_typography_strokes()

    parts = [
        ("Liquid_Stream_Pour", sweep_3d_liquid_tube(s_pour, radial_sides=18)),
        ("Liquid_Letter_A", sweep_3d_liquid_tube(l_A, radial_sides=18)),
        ("Liquid_Letter_M", sweep_3d_liquid_tube(l_M, radial_sides=18)),
        ("Liquid_Letter_I", sweep_3d_liquid_tube(l_I, radial_sides=18)),
        ("Liquid_Letter_E", sweep_3d_liquid_tube(l_E, radial_sides=18)),
        ("Liquid_Letter_N", sweep_3d_liquid_tube(l_N, radial_sides=18)),
        ("Liquid_Stream_Return", sweep_3d_liquid_tube(s_ret, radial_sides=18)),
        ("Liquid_Satellite_Droplets", build_uv_sphere_droplets(get_satellite_droplet_specs(), rings=8, sectors=12)),
    ]

    meshes_input = []
    for name, (pos, norm, uv, idx) in parts:
        meshes_input.append({
            "name": name + "_Mesh",
            "positions": pos,
            "normals": norm,
            "uvs": uv,
            "indices": idx,
            "material": 0
        })

    bin_blob, buffer_views, accessors, mesh_defs = pack_mesh_buffers(meshes_input)

    materials = [{
        "name": "MAT_AMIEN_3D_Liquid_Typography",
        "pbrMetallicRoughness": {
            "baseColorFactor": [0.95, 0.99, 1.0, 1.0],
            "metallicFactor": 0.0,
            "roughnessFactor": 0.012
        },
        "alphaMode": "OPAQUE",
        "doubleSided": False,
        "extensions": {
            "KHR_materials_transmission": {"transmissionFactor": 0.985},
            "KHR_materials_ior": {"ior": 1.333},
            "KHR_materials_volume": {
                "thicknessFactor": 0.012,
                "attenuationDistance": 0.35,
                "attenuationColor": [0.749, 0.914, 0.961]  # Ice Blue #BFE9F5 refraction
            },
            "KHR_materials_clearcoat": {
                "clearcoatFactor": 0.65,
                "clearcoatRoughnessFactor": 0.01
            },
            "KHR_materials_specular": {
                "specularFactor": 1.0,
                "specularColorFactor": [1.0, 1.0, 1.0]
            }
        }
    }]

    nodes = [
        {
            "name": "AMIEN_Liquid_Typography_Root",
            "children": list(range(1, len(parts) + 1)),
            "extras": {
                "concept": "WATER WRITES AMIEN",
                "loopDurationSeconds": 12.0,
                "pourOriginWorld": list(POUR_ORIGIN)
            }
        }
    ]
    for i, (name, _) in enumerate(parts):
        nodes.append({"name": name, "mesh": i})

    gltf_dict = {
        "asset": {
            "version": "2.0",
            "generator": "AMIEN Stage 4 Fluid & Liquid Typography Compiler",
            "copyright": "AMIEN Luxury Bottled Water"
        },
        "extensionsUsed": [
            "KHR_materials_transmission",
            "KHR_materials_ior",
            "KHR_materials_volume",
            "KHR_materials_clearcoat",
            "KHR_materials_specular"
        ],
        "scene": 0,
        "scenes": [{"name": "AMIEN_Water_Writes_Scene", "nodes": [0]}],
        "nodes": nodes,
        "meshes": mesh_defs,
        "materials": materials,
        "bufferViews": buffer_views,
        "accessors": accessors,
        "buffers": [{"byteLength": len(bin_blob)}]
    }

    json_bytes = json.dumps(gltf_dict, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    while len(bin_blob) % 4 != 0:
        bin_blob.append(0)

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)
    glb_bytes = bytearray()
    glb_bytes.extend(struct.pack("<4sII", b"glTF", 2, total_len))
    glb_bytes.extend(struct.pack("<II", len(json_bytes), 0x4E4F534A))
    glb_bytes.extend(json_bytes)
    glb_bytes.extend(struct.pack("<II", len(bin_blob), 0x004E4942))
    glb_bytes.extend(bin_blob)

    glb_path = os.path.join(MOD_DIR, "amien_liquid_typography_3d.glb")
    with open(glb_path, "wb") as f:
        f.write(glb_bytes)
    return glb_path


# ==============================================================================
# 3. RENDER 4 CINEMATIC STORYBOARD FRAMES OF "WATER WRITES AMIEN"
# ==============================================================================

def render_water_writes_frame(filepath, phase_mode):
    """
    Renders a 900x540 cinematic 16:9 widescreen frame of the 'WATER WRITES AMIEN' sequence.
    phase_mode:
      - 'phase1_pour': Bottle tilted 58°, stream emerging from Bottle_Opening_Pour_Point
      - 'phase2_forming': Stream sculpting 3D liquid letters A, M, I while flowing toward E
      - 'phase3_complete': Complete 3D volumetric liquid AMIEN wordmark glowing in mid-air with droplets
      - 'phase4_return': Liquid letters dissolving into overarching return stream re-entering bottle mouth
    """
    W, H = 900, 540
    img = bytearray(W * H * 4)

    # World-to-screen mapping:
    # World X in [-0.36, +0.34] -> Screen X in [0, 900] (scale = 1280 px/m, origin_x = 460)
    # World Y in [-0.01, +0.36] -> Screen Y in [540, 0] (scale = 1280 px/m, origin_y = 505)
    S = 1280.0
    ox = 445.0
    oy = 500.0

    def world_to_screen(wx, wy):
        return (ox + wx * S, oy - wy * S)

    # Bottle state per phase
    if phase_mode == "phase1_pour":
        tilt_deg = 58.0
        show_pour = (0.0, 1.0)
        letter_vis = {"A": 0.25, "M": 0.0, "I": 0.0, "E": 0.0, "N": 0.0}
        show_return = (0.0, 0.0)
    elif phase_mode == "phase2_forming":
        tilt_deg = 58.0
        show_pour = (0.0, 1.0)
        letter_vis = {"A": 1.0, "M": 1.0, "I": 1.0, "E": 0.55, "N": 0.0}
        show_return = (0.0, 0.0)
    elif phase_mode == "phase3_complete":
        tilt_deg = 52.0
        show_pour = (0.35, 1.0)
        letter_vis = {"A": 1.0, "M": 1.0, "I": 1.0, "E": 1.0, "N": 1.0}
        show_return = (0.0, 0.0)
    else:  # phase4_return
        tilt_deg = 34.0
        show_pour = (0.0, 0.0)
        letter_vis = {"A": 0.0, "M": 0.0, "I": 0.15, "E": 0.55, "N": 0.85}
        show_return = (0.0, 1.0)

    # Pre-sample visible 3D liquid tubes into screen-space spheres/capsules for fast analytic PBR ray-shading
    s_pour, l_A, l_M, l_I, l_E, l_N, s_ret = get_3d_liquid_typography_strokes()

    active_Capsules = []  # [(sx1, sy1, r1, sx2, sy2, r2)]

    def add_stroke_list(strokes, u_min, u_max):
        if u_max <= u_min + 0.01:
            return
        for ctrl in strokes:
            sampled = sample_spline_with_surface_tension(ctrl, samples_per_seg=10, ripple_freq=8.0, ripple_amp=0.10)
            filtered = [p for p in sampled if u_min <= p[4] <= u_max]
            for i in range(len(filtered) - 1):
                p1, p2 = filtered[i], filtered[i + 1]
                sx1, sy1 = world_to_screen(p1[0], p1[1])
                sx2, sy2 = world_to_screen(p2[0], p2[1])
                # Taper leading/trailing tips smoothly
                r1 = p1[3] * S * 1.15
                r2 = p2[3] * S * 1.15
                active_Capsules.append((sx1, sy1, r1, sx2, sy2, r2))

    add_stroke_list(s_pour, show_pour[0], show_pour[1])
    for k, strokes in [("A", l_A), ("M", l_M), ("I", l_I), ("E", l_E), ("N", l_N)]:
        vis = letter_vis[k]
        if phase_mode == "phase4_return" and vis > 0:
            # Dissolve from left to right (tail to head)
            add_stroke_list(strokes, 1.0 - vis, 1.0)
        elif vis > 0:
            add_stroke_list(strokes, 0.0, vis)
    add_stroke_list(s_ret, show_return[0], show_return[1])

    # Add satellite 3D droplets in screen space
    droplets_screen = []
    for (dx, dy, dz, rx, ry, rz, u_ph) in get_satellite_droplet_specs():
        sx, sy = world_to_screen(dx, dy)
        sr = rx * S * 1.25
        droplets_screen.append((sx, sy, sr))

    # Spatial acceleration grid (bucket height = 24px, width = 24px) for instant capsule lookup
    GW = (W // 24) + 2
    GH = (H // 24) + 2
    grid = [[] for _ in range(GW * GH)]

    for cid, (x1, y1, r1, x2, y2, r2) in enumerate(active_Capsules):
        rmax = max(r1, r2) + 2.0
        gx0 = max(0, int((min(x1, x2) - rmax) // 24))
        gx1 = min(GW - 1, int((max(x1, x2) + rmax) // 24))
        gy0 = max(0, int((min(y1, y2) - rmax) // 24))
        gy1 = min(GH - 1, int((max(y1, y2) + rmax) // 24))
        for gy in range(gy0, gy1 + 1):
            for gx in range(gx0, gx1 + 1):
                grid[gy * GW + gx].append(cid)

    # Bottle Pivot in screen coordinates
    piv_sx, piv_sy = world_to_screen(-0.250, 0.165)
    tilt_rad = math.radians(tilt_deg)
    cos_a = math.cos(tilt_rad)
    sin_a = math.sin(tilt_rad)
    y_com = 0.145

    for py in range(H):
        gy = py // 24
        for px in range(W):
            gx = px // 24
            # 1. Nocturnal Luxury Background (#080B10 -> #071C2D radial studio stage)
            dx_bg = (px - 470.0) / 420.0
            dy_bg = (py - 260.0) / 260.0
            glow = math.exp(-(dx_bg * dx_bg + dy_bg * dy_bg) * 1.25)
            bg_r = 7.0 + glow * 4.0
            bg_g = 11.0 + glow * 19.0
            bg_b = 17.0 + glow * 34.0

            # 2. Evaluate Tilted 3D AMIEN Bottle at (px, py)
            rx = px - piv_sx
            ry = piv_sy - py
            along_px = rx * sin_a + ry * cos_a
            perp_px = rx * cos_a - ry * sin_a
            y_m = y_com + along_px / S

            if 0.0 <= y_m <= 0.298:
                r_out, r_in, _, _ = evaluate_outer_radius_and_slope(min(y_m, 0.271))
                if y_m > 0.271:
                    r_out = 0.01425
                    if y_m >= 0.2955:
                        t_l = (y_m - 0.2955) / 0.0025
                        r_out = 0.0121 + 0.00215 * math.sqrt(max(0.0, 1.0 - t_l * t_l))
                r_px = r_out * S
                if abs(perp_px) <= r_px and r_px > 0.5:
                    u_c = perp_px / r_px
                    nz = math.sqrt(max(0.0, 1.0 - u_c * u_c))
                    cov = min(1.0, (r_px - abs(perp_px)) / 1.25)
                    fresnel = 0.042 + 0.958 * ((1.0 - nz) ** 4.0)
                    rim1 = math.exp(-((u_c + 0.82) / 0.07) ** 2) * 0.95
                    rim2 = math.exp(-((u_c - 0.82) / 0.07) ** 2) * 0.90
                    lip_sp = math.exp(-((0.298 - y_m) / 0.0035) ** 2) * 0.95 if y_m > 0.290 else 0.0
                    spec = rim1 + rim2 + lip_sp + fresnel * 0.55
                    br = 12.0 + 18.0 * nz + spec * 195.0
                    bg = 28.0 + 38.0 * nz + spec * 228.0
                    bb = 45.0 + 54.0 * nz + spec * 245.0
                    bg_r = bg_r * (1.0 - cov) + br * cov
                    bg_g = bg_g * (1.0 - cov) + bg * cov
                    bg_b = bg_b * (1.0 - cov) + bb * cov

            # 3. Evaluate 3D Volumetric Liquid Typography & Streams (Metaball smooth blending!)
            cell_list = grid[gy * GW + gx]
            if cell_list:
                field_sum = 0.0
                weighted_nx = 0.0
                weighted_ny = 0.0
                for cid in cell_list:
                    x1, y1, r1, x2, y2, r2 = active_Capsules[cid]
                    vx = x2 - x1
                    vy = y2 - y1
                    l2 = vx * vx + vy * vy
                    t = 0.0 if l2 < 1e-6 else max(0.0, min(1.0, ((px - x1) * vx + (py - y1) * vy) / l2))
                    cx_p = x1 + t * vx
                    cy_p = y1 + t * vy
                    rad = r1 + t * (r2 - r1)
                    dx_p = px - cx_p
                    dy_p = py - cy_p
                    d = math.hypot(dx_p, dy_p)
                    if d < rad + 1.8:
                        # Smooth metaball kernel for liquid surface-tension fusion at stroke junctions
                        q = max(0.0, 1.0 - d / (rad + 1.2))
                        w = q * q * (3.0 - 2.0 * q)
                        field_sum += w
                        inv_r = 1.0 / max(1.0, rad)
                        weighted_nx += (dx_p * inv_r) * w
                        weighted_ny += (dy_p * inv_r) * w

                if field_sum > 0.12:
                    liq_cov = min(1.0, (field_sum - 0.12) / 0.22)
                    nx_l = weighted_nx / field_sum
                    ny_l = weighted_ny / field_sum
                    n2 = nx_l * nx_l + ny_l * ny_l
                    nz_l = math.sqrt(max(0.02, 1.0 - min(0.98, n2)))

                    # 3D Liquid Refraction + Fresnel + Dual Studio Rim Specular + Caustic Core
                    fres = 0.021 + 0.979 * ((1.0 - nz_l) ** 3.6)
                    # Top-left & bottom-right liquid specular highlights
                    dot_light1 = max(0.0, -0.55 * nx_l - 0.62 * ny_l + 0.56 * nz_l)
                    dot_light2 = max(0.0, 0.58 * nx_l + 0.45 * ny_l + 0.68 * nz_l)
                    spec_sharp = (dot_light1 ** 22.0) * 1.35 + (dot_light2 ** 16.0) * 0.95
                    rim_glow = math.exp(-((nz_l - 0.28) / 0.16) ** 2) * 0.85
                    caustic_core = (nz_l ** 2.5) * 0.48

                    # Refracted Ice Blue (#BFE9F5) & Crystal White (#F5F8FA) 3D Liquid Color
                    lr = 16.0 + caustic_core * 145.0 + rim_glow * 185.0 + spec_sharp * 245.0 + fres * 160.0
                    lg = 48.0 + caustic_core * 215.0 + rim_glow * 228.0 + spec_sharp * 248.0 + fres * 210.0
                    lb = 76.0 + caustic_core * 238.0 + rim_glow * 245.0 + spec_sharp * 255.0 + fres * 235.0

                    bg_r = bg_r * (1.0 - liq_cov) + min(255.0, lr) * liq_cov
                    bg_g = bg_g * (1.0 - liq_cov) + min(255.0, lg) * liq_cov
                    bg_b = bg_b * (1.0 - liq_cov) + min(255.0, lb) * liq_cov

            # 4. Evaluate 3D Satellite Surface-Tension Droplets
            for (dsx, dsy, dsr) in droplets_screen:
                if abs(px - dsx) <= dsr + 1.0 and abs(py - dsy) <= dsr + 1.0:
                    dd = math.hypot(px - dsx, py - dsy)
                    if dd <= dsr + 0.8:
                        dcov = min(1.0, (dsr + 0.8 - dd) / 1.1)
                        unx = (px - dsx) / max(1.0, dsr)
                        uny = (py - dsy) / max(1.0, dsr)
                        unz = math.sqrt(max(0.0, 1.0 - min(1.0, unx * unx + uny * uny)))
                        d_spec = max(0.0, -0.5 * unx - 0.6 * uny + 0.62 * unz) ** 14.0
                        d_rim = (1.0 - unz) ** 2.5
                        dr = min(255.0, 35.0 + d_rim * 180.0 + d_spec * 250.0)
                        dg = min(255.0, 95.0 + d_rim * 225.0 + d_spec * 252.0)
                        db = min(255.0, 135.0 + d_rim * 245.0 + d_spec * 255.0)
                        bg_r = bg_r * (1.0 - dcov) + dr * dcov
                        bg_g = bg_g * (1.0 - dcov) + dg * dcov
                        bg_b = bg_b * (1.0 - dcov) + db * dcov

            off = (py * W + px) * 4
            img[off : off + 4] = bytes((
                int(max(0, min(255, bg_r))),
                int(max(0, min(255, bg_g))),
                int(max(0, min(255, bg_b))),
                255
            ))

    write_png_rgba(filepath, W, H, img)


def generate_timeline_blueprint_svg(svg_path):
    """Generates the Stage 4 12.0s Master Seamless Loop & Fluid Architecture Blueprint SVG."""
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 940" width="1600" height="940">
  <defs>
    <radialGradient id="tlBg" cx="50%" cy="30%" r="80%">
      <stop offset="0%" stop-color="#071C2D"/>
      <stop offset="70%" stop-color="#080B10"/>
      <stop offset="100%" stop-color="#05070A"/>
    </radialGradient>
    <linearGradient id="iceStream" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#BFE9F5"/>
      <stop offset="50%" stop-color="#F5F8FA"/>
      <stop offset="100%" stop-color="#C6B38A"/>
    </linearGradient>
  </defs>

  <rect width="1600" height="940" fill="url(#tlBg)"/>

  <!-- Header -->
  <text x="80" y="48" fill="#C8CDD2" font-family="Montserrat, sans-serif" font-size="11" font-weight="500" letter-spacing="4.5">AMIEN STAGE 04 — "WATER WRITES AMIEN" 3D FLUID SIMULATION &amp; 12.0S SEAMLESS TIMELINE</text>
  <text x="1520" y="48" fill="#C6B38A" font-family="Montserrat, sans-serif" font-size="11" font-weight="500" letter-spacing="3.5" text-anchor="end">BLENDER MANTAFLOW + THREE.JS / GLSL</text>
  <line x1="80" y1="68" x2="1520" y2="68" stroke="#C8CDD2" stroke-opacity="0.18"/>

  <!-- ========================================================= -->
  <!-- TOP DIAGRAM: 3D SPATIAL SPLINE TRAJECTORY (A -> J)        -->
  <!-- ========================================================= -->
  <g transform="translate(80, 92)">
    <rect width="1440" height="390" fill="#080B10" fill-opacity="0.65" stroke="#C8CDD2" stroke-opacity="0.18"/>
    <text x="32" y="34" fill="#C6B38A" font-family="Montserrat, sans-serif" font-size="10" font-weight="500" letter-spacing="3.5">04A. 3D SPATIAL FLUID TRAJECTORY &amp; CLOSED-LOOP CONSERVATION OF VOLUME</text>

    <!-- Tilted Bottle Silhouette on Left -->
    <g transform="translate(210, 225) rotate(58)">
      <rect x="-26" y="-85" width="52" height="140" rx="2" fill="#071C2D" fill-opacity="0.55" stroke="#BFE9F5" stroke-opacity="0.7" stroke-width="1.3"/>
      <path d="M -26 -85 Q -24 -115 -11 -128 L 11 -128 Q 24 -115 26 -85 Z" fill="#071C2D" fill-opacity="0.55" stroke="#BFE9F5" stroke-opacity="0.7" stroke-width="1.3"/>
      <rect x="-11" y="-165" width="22" height="37" fill="#071C2D" fill-opacity="0.55" stroke="#BFE9F5" stroke-opacity="0.8" stroke-width="1.3"/>
      <!-- Bottle_Opening_Pour_Point Marker at (0, -165) -->
      <circle cx="0" cy="-165" r="6" fill="#C6B38A" stroke="#F5F8FA" stroke-width="1.5"/>
    </g>
    <text x="350" y="122" fill="#C6B38A" font-family="Consolas, monospace" font-size="11" font-weight="bold">Bottle_Opening_Pour_Point</text>
    <text x="350" y="138" fill="#BFE9F5" font-family="Consolas, monospace" font-size="10">World: (-0.120m, +0.246m, 0.000m)</text>

    <!-- Outbound Pouring Stream Path (Phase B-C) -->
    <path d="M 350 138 C 415 150, 445 245, 495 275" fill="none" stroke="#BFE9F5" stroke-width="4.5" stroke-linecap="round"/>
    <text x="415" y="242" fill="#BFE9F5" font-family="Montserrat, sans-serif" font-size="9.5" letter-spacing="2">B–C. POUR STREAM</text>

    <!-- 3D Liquid Wordmark A M I E N in Center-Right (Phase D-E) -->
    <g transform="translate(795, 232) scale(1.18)">
      <!-- Glowing 3D Liquid Stroke Halo -->
      <text x="0" y="0" fill="none" stroke="#BFE9F5" stroke-opacity="0.35" stroke-width="8" font-family="Georgia, serif" font-size="78" letter-spacing="24" text-anchor="middle">AMIEN</text>
      <text x="0" y="0" fill="#F5F8FA" stroke="#BFE9F5" stroke-width="1.5" font-family="Georgia, serif" font-size="78" letter-spacing="24" text-anchor="middle">AMIEN</text>
    </g>
    <!-- Satellite Droplets -->
    <circle cx="535" cy="175" r="3.5" fill="#BFE9F5"/>
    <circle cx="660" cy="158" r="2.5" fill="#F5F8FA"/>
    <circle cx="790" cy="268" r="3" fill="#BFE9F5"/>
    <circle cx="945" cy="162" r="3.5" fill="#BFE9F5"/>
    <circle cx="1055" cy="248" r="2.8" fill="#F5F8FA"/>
    <text x="795" y="312" fill="#F5F8FA" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="3.5" text-anchor="middle">D–E. 3D VOLUMETRIC LIQUID TYPOGRAPHY (IOR 1.333 + CAPILLARY WAVE SHADER)</text>

    <!-- Return Stream Overarching Spline (Phase F-H) -->
    <path d="M 1065 175 C 1110 85, 720 35, 354 134" fill="none" stroke="url(#iceStream)" stroke-width="3.5" stroke-dasharray="8 5"/>
    <text x="740" y="72" fill="#C6B38A" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="3" text-anchor="middle">F–H. COALESCING RETURN STREAM RE-ENTERING BOTTLE OPENING</text>
  </g>

  <!-- ========================================================= -->
  <!-- BOTTOM DIAGRAM: 12.0-SECOND MASTER GSAP / WEBGL TIMELINE  -->
  <!-- ========================================================= -->
  <g transform="translate(80, 512)">
    <rect width="1440" height="368" fill="#080B10" fill-opacity="0.72" stroke="#C8CDD2" stroke-opacity="0.18"/>
    <text x="32" y="36" fill="#C6B38A" font-family="Montserrat, sans-serif" font-size="10" font-weight="500" letter-spacing="3.5">04B. MASTER 12.0-SECOND CINEMATIC TIMELINE &amp; SEAMLESS LOOP CHOREOGRAPHY</text>

    <!-- Time Axis Ruler (0.0s to 12.0s -> x = 260 to 1380, width = 1120px, 93.33px per second) -->
    <line x1="260" y1="74" x2="1380" y2="74" stroke="#C8CDD2" stroke-opacity="0.35"/>
    <text x="260" y="62" fill="#F5F8FA" font-family="Consolas, monospace" font-size="11" text-anchor="middle">0.0s</text>
    <text x="447" y="62" fill="#BFE9F5" font-family="Consolas, monospace" font-size="11" text-anchor="middle">2.0s</text>
    <text x="587" y="62" fill="#BFE9F5" font-family="Consolas, monospace" font-size="11" text-anchor="middle">3.5s</text>
    <text x="773" y="62" fill="#BFE9F5" font-family="Consolas, monospace" font-size="11" text-anchor="middle">5.5s</text>
    <text x="1053" y="62" fill="#C6B38A" font-family="Consolas, monospace" font-size="11" text-anchor="middle">8.5s</text>
    <text x="1240" y="62" fill="#BFE9F5" font-family="Consolas, monospace" font-size="11" text-anchor="middle">10.5s</text>
    <text x="1380" y="62" fill="#F5F8FA" font-family="Consolas, monospace" font-size="11" text-anchor="middle">12.0s (LOOP)</text>

    <!-- Track 1: Bottle Reveal & Cap Levitation (0.0s - 2.0s) -->
    <text x="32" y="114" fill="#F5F8FA" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="2">1. BOTTLE REVEAL</text>
    <rect x="260" y="96" width="187" height="26" fill="#071C2D" stroke="#BFE9F5" stroke-width="1"/>
    <text x="353" y="113" fill="#F5F8FA" font-family="Consolas, monospace" font-size="10" text-anchor="middle">A. Reveal &amp; Cap Lift (2.0s)</text>

    <!-- Track 2: Bottle Tilt (2.0s - 3.5s) -->
    <text x="32" y="156" fill="#F5F8FA" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="2">2. BOTTLE TILT</text>
    <rect x="447" y="138" width="140" height="26" fill="#071C2D" stroke="#C6B38A" stroke-width="1"/>
    <text x="517" y="155" fill="#C6B38A" font-family="Consolas, monospace" font-size="10" text-anchor="middle">B. Tilt 0°→58° (1.5s)</text>

    <!-- Track 3: Water Pouring (3.5s - 5.5s) -->
    <text x="32" y="198" fill="#F5F8FA" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="2">3. WATER POURING</text>
    <rect x="587" y="180" width="186" height="26" fill="#BFE9F5" fill-opacity="0.22" stroke="#BFE9F5" stroke-width="1.2"/>
    <text x="680" y="197" fill="#BFE9F5" font-family="Consolas, monospace" font-size="10" text-anchor="middle">C. Stream Emergence (2.0s)</text>

    <!-- Track 4: AMIEN Liquid Formation & Hold (5.5s - 8.5s) -->
    <text x="32" y="240" fill="#F5F8FA" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="2">4. LIQUID WORDMARK</text>
    <rect x="773" y="222" width="280" height="26" fill="#C6B38A" fill-opacity="0.24" stroke="#C6B38A" stroke-width="1.4"/>
    <text x="913" y="239" fill="#F5F8FA" font-family="Consolas, monospace" font-size="10" font-weight="bold" text-anchor="middle">D–E. Sculpt A-M-I-E-N &amp; Hold (3.0s)</text>

    <!-- Track 5: Water Return to Bottle Opening (8.5s - 10.5s) -->
    <text x="32" y="282" fill="#F5F8FA" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="2">5. WATER RETURN</text>
    <rect x="1053" y="264" width="187" height="26" fill="#BFE9F5" fill-opacity="0.22" stroke="#BFE9F5" stroke-width="1.2"/>
    <text x="1146" y="281" fill="#BFE9F5" font-family="Consolas, monospace" font-size="10" text-anchor="middle">F–H. Return to Mouth (2.0s)</text>

    <!-- Track 6: Bottle Reset & Seamless Loop (10.5s - 12.0s) -->
    <text x="32" y="324" fill="#F5F8FA" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="2">6. BOTTLE RESET</text>
    <rect x="1240" y="306" width="140" height="26" fill="#071C2D" stroke="#C8CDD2" stroke-width="1"/>
    <text x="1310" y="323" fill="#F5F8FA" font-family="Consolas, monospace" font-size="10" text-anchor="middle">I–J. Reset 58°→0° (1.5s)</text>
  </g>
</svg>"""
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write(svg)


if __name__ == "__main__":
    print("Compiling 3D Volumetric Liquid Typography GLB...")
    glb_liq = compile_liquid_typography_glb()
    print("Saved:", glb_liq)

    print("Rendering 4 Cinematic Storyboard Frames of 'WATER WRITES AMIEN'...")
    render_water_writes_frame(os.path.join(REN_DIR, "amien_anim_01_pour_emergence.png"), "phase1_pour")
    render_water_writes_frame(os.path.join(REN_DIR, "amien_anim_02_liquid_forming.png"), "phase2_forming")
    render_water_writes_frame(os.path.join(REN_DIR, "amien_anim_03_liquid_wordmark.png"), "phase3_complete")
    render_water_writes_frame(os.path.join(REN_DIR, "amien_anim_04_water_return.png"), "phase4_return")

    print("Generating 12.0s Master Timeline Blueprint SVG...")
    generate_timeline_blueprint_svg(os.path.join(REN_DIR, "amien_animation_timeline_blueprint.svg"))
    print("DONE!")
