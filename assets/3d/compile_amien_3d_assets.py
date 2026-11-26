#!/usr/bin/env python3
"""
AMIEN Luxury Bottled Water — Stage 3 3D Product & Packaging Asset Compiler
Generates:
1. PBR Texture Maps (PNG):
   - amien_label_basecolor.png (1024x1024 RGBA)
   - amien_label_metallic_roughness.png (1024x1024 RGBA, G=Roughness, B=Metalness)
   - amien_label_normal.png (1024x1024 RGBA, tangent-space normal map)
   - amien_cap_brushed_roughness.png (512x512 RGBA anisotropic brushed silver)
   - amien_cap_top_normal.png (512x512 RGBA embossed AMIEN 'A' monogram crown)
   - amien_studio_env_reflection.png (1024x512 studio softbox + rim light map)
2. Optimized glTF 2.0 & GLB 3D Models:
   - models/amien_bottle_pbr.glb (Master high-res PBR model with embedded textures)
   - models/amien_bottle_hero_interactive.glb (Hero web model with center-of-mass pivot & Bottle_Opening_Pour_Point)
   - models/amien_bottle.gltf + models/amien_bottle.bin (Inspectable JSON glTF 2.0)
   - models/amien_bottle.obj + models/amien_bottle.mtl (Wavefront OBJ/MTL exchange format)
3. Technical Orthographic & Wireframe Blueprint SVG Board:
   - renders/amien_bottle_cad_blueprint.svg
"""

import os
import math
import json
import struct
import zlib

BASE_DIR = r"d:\Amienwater\assets\3d"
TEX_DIR = os.path.join(BASE_DIR, "textures")
MOD_DIR = os.path.join(BASE_DIR, "models")
BLD_DIR = os.path.join(BASE_DIR, "blender")
REN_DIR = os.path.join(BASE_DIR, "renders")

for d in (BASE_DIR, TEX_DIR, MOD_DIR, BLD_DIR, REN_DIR):
    os.makedirs(d, exist_ok=True)


# ==============================================================================
# 1. PURE-PYTHON PNG ENCODER & VECTOR RASTERIZER
# ==============================================================================

def write_png_rgba(filepath, width, height, rgba_bytes):
    """Writes an uncompressed/zlib-compressed 8-bit RGBA PNG file."""
    def make_chunk(chunk_type, data):
        chunk = struct.pack(">I", len(data)) + chunk_type + data
        crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
        return chunk + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    # Add filter byte 0 per scanline
    raw_rows = bytearray()
    stride = width * 4
    for y in range(height):
        raw_rows.append(0)
        raw_rows.extend(rgba_bytes[y * stride : (y + 1) * stride])

    compressed = zlib.compress(bytes(raw_rows), level=6)
    png_data = (
        b"\x89PNG\r\n\x1a\n"
        + make_chunk(b"IHDR", ihdr)
        + make_chunk(b"IDAT", compressed)
        + make_chunk(b"IEND", b"")
    )
    with open(filepath, "wb") as f:
        f.write(png_data)


def point_in_polygon(x, y, poly):
    """Ray-casting point-in-polygon test."""
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def dist_to_segment(px, py, x1, y1, x2, y2):
    dx = x2 - x1
    dy = y2 - y1
    l2 = dx * dx + dy * dy
    if l2 == 0:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / l2))
    proj_x = x1 + t * dx
    proj_y = y1 + t * dy
    return math.hypot(px - proj_x, py - proj_y)


def build_wordmark_polygons():
    """
    Returns positive & negative (counter) polygons for the bespoke AMIEN wordmark
    ('The Crystalline Apex') in normalized wordmark space:
    x in [-270, 295], y in [-45, 45].
    """
    # Approximate the concave meniscus curve on 'A' with fine segments
    meniscus_bot = [(-231 + i * 2.8, 14 + 4.2 * math.sin(math.pi * i / 10.0)) for i in range(11)]
    meniscus_top = [(-204 - i * 2.6, 11 + 4.2 * math.sin(math.pi * i / 10.0)) for i in range(11)]

    poly_A_outer = (
        [(-216, -42), (-213, -42), (-184, 40), (-177, 40), (-177, 42), (-202, 42), (-202, 40), (-194, 40), (-203, 14)]
        + list(reversed(meniscus_bot))
        + [(-240, 40), (-231, 40), (-231, 42), (-255, 42), (-255, 40), (-246, 40)]
    )
    poly_A_hole = [(-217, -26)] + list(reversed(meniscus_top))

    # M with splayed legs and suspended vertex (hovering 8 units above baseline at y=34)
    poly_M = [
        (-118, 40), (-111, -40), (-119, -40), (-119, -42), (-100, -42),
        (-75, 17), (-50, -42), (-31, -42), (-31, -40), (-39, -40),
        (-32, 40), (-24, 40), (-24, 42), (-50, 42), (-50, 40),
        (-41, 40), (-47, -28), (-74.5, 34), (-76.5, 34), (-104, -28),
        (-110, 40), (-101, 40), (-101, 42), (-125, 42), (-125, 40)
    ]

    # I column
    poly_I = [
        (24, -42), (50, -42), (50, -40), (41, -40),
        (41, 40), (50, 40), (50, 42), (24, 42),
        (24, 40), (33, 40), (33, -40), (24, -40)
    ]

    # E high-contrast serif
    poly_E = [
        (102, -42), (160, -42), (161, -27), (159, -27), (155, -39),
        (119, -39), (119, -2), (146, -2), (151, -10), (153, -10),
        (153, 8), (151, 8), (146, 1), (119, 1),
        (119, 39), (156, 39), (161, 26), (163, 26),
        (161, 42), (102, 42), (102, 40), (111, 40),
        (111, -40), (102, -40)
    ]

    # N high-contrast serif
    poly_N = [
        (212, -42), (229, -42), (274, 25), (274, -40), (265, -40),
        (265, -42), (286, -42), (286, -40), (278, -40), (278, 43),
        (275, 43), (223, -32), (223, 40), (232, 40), (232, 42),
        (212, 42), (212, 40), (219, 40), (219, -40), (212, -40)
    ]

    return [poly_A_outer, poly_M, poly_I, poly_E, poly_N], [poly_A_hole]


# Micro-font strokes for "STILL" and "750 ML" on the bottle decal
MICRO_GLYPHS = {
    "S": [((0, 2), (2, 0), (6, 0), (8, 2), (8, 3), (0, 7), (0, 9), (2, 11), (6, 11), (8, 9))],
    "T": [((0, 0), (8, 0)), ((4, 0), (4, 11))],
    "I": [((2, 0), (6, 0)), ((4, 0), (4, 11)), ((2, 11), (6, 11))],
    "L": [((1, 0), (1, 11), (8, 11))],
    "7": [((0, 0), (8, 0), (3, 11))],
    "5": [((8, 0), (1, 0), (1, 5), (6, 5), (8, 7), (8, 9), (6, 11), (1, 11))],
    "0": [((2, 0), (6, 0), (8, 2), (8, 9), (6, 11), (2, 11), (0, 9), (0, 2), (2, 0))],
    "M": [((0, 11), (0, 0), (4, 6), (8, 0), (8, 11))],
    " ": []
}


def generate_label_textures():
    """Generates 1024x1024 BaseColor, MetallicRoughness, and Normal maps for the bottle label."""
    W, H = 1024, 1024
    mask = [0.0] * (W * H)
    # 0 = transparent glass, 1 = Crystal White wordmark (#F5F8FA), 2 = Platinum Silver (#C8CDD2)
    tone_id = [0] * (W * H)

    pos_polys, neg_polys = build_wordmark_polygons()

    # Wordmark bounding box on the 1024x1024 texture:
    # Center at (512, 310), scale = 1.48
    cx, cy, scale = 512.0, 310.0, 1.48

    # Rasterize wordmark with 2x2 supersampling inside bounding box
    y_min = int(cy - 52 * scale)
    y_max = int(cy + 52 * scale)
    x_min = int(cx - 275 * scale)
    x_max = int(cx + 305 * scale)

    for py in range(max(0, y_min), min(H, y_max)):
        for px in range(max(0, x_min), min(W, x_max)):
            cov = 0.0
            for sy in (-0.25, 0.25):
                for sx in (-0.25, 0.25):
                    wx = (px + sx - cx) / scale
                    wy = (py + sy - cy) / scale
                    hit = False
                    for poly in pos_polys:
                        if point_in_polygon(wx, wy, poly):
                            hit = True
                            break
                    if hit:
                        for hole in neg_polys:
                            if point_in_polygon(wx, wy, hole):
                                hit = False
                                break
                    if hit:
                        cov += 0.25
            if cov > 0.0:
                idx = py * W + px
                mask[idx] = cov
                tone_id[idx] = 1  # Crystal White / Bright Platinum

    # Horizontal Platinum Hairline rule at y = 435, x in [292, 732]
    for py in range(433, 438):
        vert_falloff = max(0.0, 1.0 - abs(py - 435.0) / 1.8)
        for px in range(280, 744):
            horiz_fade = min(1.0, min(px - 280, 744 - px) / 50.0)
            val = vert_falloff * horiz_fade
            if val > 0:
                idx = py * W + px
                mask[idx] = max(mask[idx], val)
                tone_id[idx] = 2  # Platinum Silver

    # Helper to draw micro-tracked uppercase vector stroke text ("STILL" and "750 ML")
    def draw_stroke_text(text, center_x, top_y, glyph_scale, tracking, thickness, tid):
        char_w = 8.0 * glyph_scale
        total_w = len(text) * char_w + (len(text) - 1) * tracking
        start_x = center_x - total_w * 0.5
        segments = []
        for i, ch in enumerate(text):
            ox = start_x + i * (char_w + tracking)
            for polyline in MICRO_GLYPHS.get(ch, []):
                for k in range(len(polyline) - 1):
                    x1 = ox + polyline[k][0] * glyph_scale
                    y1 = top_y + polyline[k][1] * glyph_scale
                    x2 = ox + polyline[k + 1][0] * glyph_scale
                    y2 = top_y + polyline[k + 1][1] * glyph_scale
                    segments.append((x1, y1, x2, y2))

        bx0 = int(start_x - 10)
        bx1 = int(start_x + total_w + 10)
        by0 = int(top_y - 10)
        by1 = int(top_y + 12 * glyph_scale + 10)
        for py in range(max(0, by0), min(H, by1)):
            for px in range(max(0, bx0), min(W, bx1)):
                min_d = 999.0
                for (x1, y1, x2, y2) in segments:
                    d = dist_to_segment(px + 0.5, py + 0.5, x1, y1, x2, y2)
                    if d < min_d:
                        min_d = d
                if min_d < thickness + 0.8:
                    cov = max(0.0, min(1.0, (thickness + 0.8 - min_d) / 1.1))
                    idx = py * W + px
                    if cov > mask[idx]:
                        mask[idx] = cov
                        tone_id[idx] = tid

    # Draw "STILL" below the hairline at y = 478
    draw_stroke_text("STILL", 512.0, 478.0, glyph_scale=2.2, tracking=28.0, thickness=1.55, tid=2)

    # Draw subtle lower architectural frame ticks & "750 ML" at y = 815
    draw_stroke_text("750 ML", 512.0, 815.0, glyph_scale=1.8, tracking=18.0, thickness=1.35, tid=2)

    # Encode BaseColor, MetallicRoughness, and Normal maps
    basecolor = bytearray(W * H * 4)
    met_rough = bytearray(W * H * 4)
    normal_map = bytearray(W * H * 4)

    for y in range(H):
        for x in range(W):
            idx = y * W + x
            m = mask[idx]
            off = idx * 4
            if m > 0.001:
                if tone_id[idx] == 1:
                    # Crystal White / Bright Platinum Ceramic Ink (#F5F8FA)
                    r, g, b = 245, 248, 250
                    rough = int(255 * 0.16)  # Glossy ceramic platinum
                    metal = int(255 * 0.82)
                else:
                    # Platinum Silver (#C8CDD2)
                    r, g, b = 200, 205, 210
                    rough = int(255 * 0.20)
                    metal = int(255 * 0.92)
                basecolor[off : off + 4] = bytes((r, g, b, int(m * 255)))
                met_rough[off : off + 4] = bytes((255, rough, metal, 255))
            else:
                basecolor[off : off + 4] = b"\x00\x00\x00\x00"
                met_rough[off : off + 4] = bytes((255, 255, 0, 255))

            # Tangent-space normal from height gradient (embossed ceramic ink edge)
            xm1 = mask[y * W + max(0, x - 1)]
            xp1 = mask[y * W + min(W - 1, x + 1)]
            ym1 = mask[max(0, y - 1) * W + x]
            yp1 = mask[min(H - 1, y + 1) * W + x]
            dx = (xp1 - xm1) * 2.2
            dy = (yp1 - ym1) * 2.2
            nz = 1.0
            inv_len = 1.0 / math.sqrt(dx * dx + dy * dy + nz * nz)
            nx_b = int(max(0, min(255, ((-dx * inv_len) * 0.5 + 0.5) * 255)))
            ny_b = int(max(0, min(255, ((-dy * inv_len) * 0.5 + 0.5) * 255)))
            nz_b = int(max(0, min(255, ((nz * inv_len) * 0.5 + 0.5) * 255)))
            normal_map[off : off + 4] = bytes((nx_b, ny_b, nz_b, 255))

    p_base = os.path.join(TEX_DIR, "amien_label_basecolor.png")
    p_mr = os.path.join(TEX_DIR, "amien_label_metallic_roughness.png")
    p_norm = os.path.join(TEX_DIR, "amien_label_normal.png")
    write_png_rgba(p_base, W, H, basecolor)
    write_png_rgba(p_mr, W, H, met_rough)
    write_png_rgba(p_norm, W, H, normal_map)
    return p_base, p_mr, p_norm


def generate_cap_and_studio_textures():
    """Generates Cap Brushed MetallicRoughness, Cap Top Embossed Normal Map, and Studio Env Map."""
    W, H = 512, 512
    brushed = bytearray(W * H * 4)
    for y in range(H):
        # Circumferential brushed micro-strands along cylinder UV
        strand = math.sin(y * 1.7) * 0.5 + math.cos(y * 4.3) * 0.3 + math.sin(y * 11.1) * 0.2
        rough_val = int(max(0, min(255, (0.22 + strand * 0.045) * 255)))
        metal_val = int(255 * 0.96)
        row_px = bytes((255, rough_val, metal_val, 255)) * W
        brushed[y * W * 4 : (y + 1) * W * 4] = row_px

    p_cap_mr = os.path.join(TEX_DIR, "amien_cap_brushed_roughness.png")
    write_png_rgba(p_cap_mr, W, H, brushed)

    # Cap Top Crown Embossed Monogram Normal Map (512x512)
    pos_polys, neg_polys = build_wordmark_polygons()
    poly_A_outer = pos_polys[0]
    poly_A_hole = neg_polys[0]
    height_field = [0.0] * (W * H)
    cx, cy = 256.0, 256.0
    for y in range(H):
        for x in range(W):
            dx = x - cx
            dy = y - cy
            r = math.hypot(dx, dy)
            h_val = 0.0
            # Concentric double ring seal at r=180 and r=162
            if abs(r - 180.0) < 2.2:
                h_val = max(0.0, 1.0 - abs(r - 180.0) / 2.2) * 0.7
            elif abs(r - 162.0) < 1.5:
                h_val = max(0.0, 1.0 - abs(r - 162.0) / 1.5) * 0.5
            # Center 'A' (centered around x=-216 in wordmark coords)
            wx = dx / 1.55 - 216.0
            wy = dy / 1.55
            if -260 <= wx <= -175 and -45 <= wy <= 45:
                if point_in_polygon(wx, wy, poly_A_outer) and not point_in_polygon(wx, wy, poly_A_hole):
                    h_val = 1.0
            height_field[y * W + x] = h_val

    cap_norm = bytearray(W * H * 4)
    for y in range(H):
        for x in range(W):
            xm1 = height_field[y * W + max(0, x - 1)]
            xp1 = height_field[y * W + min(W - 1, x + 1)]
            ym1 = height_field[max(0, y - 1) * W + x]
            yp1 = height_field[min(H - 1, y + 1) * W + x]
            gx = (xp1 - xm1) * 2.0
            gy = (yp1 - ym1) * 2.0
            inv = 1.0 / math.sqrt(gx * gx + gy * gy + 1.0)
            nx = int(((-gx * inv) * 0.5 + 0.5) * 255)
            ny = int(((-gy * inv) * 0.5 + 0.5) * 255)
            nz = int(((1.0 * inv) * 0.5 + 0.5) * 255)
            off = (y * W + x) * 4
            cap_norm[off : off + 4] = bytes((nx, ny, nz, 255))

    p_cap_norm = os.path.join(TEX_DIR, "amien_cap_top_normal.png")
    write_png_rgba(p_cap_norm, W, H, cap_norm)

    # Studio Environment Reflection Map (1024x512 Equirectangular Chiaroscuro Softbox + Rim Lights)
    EW, EH = 1024, 512
    env_bytes = bytearray(EW * EH * 4)
    for y in range(EH):
        v = y / float(EH - 1)
        # Vertical falloff
        vert_softbox = math.exp(-((v - 0.42) / 0.28) ** 2)
        for x in range(EW):
            u = x / float(EW - 1)
            # Two crisp vertical strip rim lights at u=0.18 and u=0.82
            rim1 = math.exp(-((u - 0.18) / 0.022) ** 2) * vert_softbox
            rim2 = math.exp(-((u - 0.82) / 0.022) ** 2) * vert_softbox
            overhead = math.exp(-((v - 0.12) / 0.08) ** 2) * math.exp(-((u - 0.5) / 0.25) ** 2) * 0.65
            intensity = min(1.0, rim1 + rim2 + overhead)
            # Base Midnight Ocean (#080B10 -> #071C2D) blended with Ice Blue (#BFE9F5) & Crystal White (#F5F8FA)
            r = int(8 + intensity * 225)
            g = int(16 + intensity * 230)
            b = int(28 + intensity * 222)
            off = (y * EW + x) * 4
            env_bytes[off : off + 4] = bytes((min(255, r), min(255, g), min(255, b), 255))

    p_env = os.path.join(TEX_DIR, "amien_studio_env_reflection.png")
    write_png_rgba(p_env, EW, EH, env_bytes)
    return p_cap_mr, p_cap_norm, p_env


# ==============================================================================
# 2. PARAMETRIC REVOLUTION GEOMETRY BUILDER (GLASS, WATER, CAP, LABEL)
# ==============================================================================

def build_revolved_mesh(profile_points, radial_segments=72, theta_start=0.0, theta_end=2.0 * math.pi):
    """
    Revolves a 2D profile [(r, y, v_coord), ...] around the Y-axis.
    Computes exact analytical smooth normals and UVs.
    Returns (positions, normals, uvs, indices).
    """
    n_rings = len(profile_points)
    full_circle = abs((theta_end - theta_start) - 2.0 * math.pi) < 1e-5

    # Precompute 2D profile tangents and outward normals (nr, ny)
    ring_normals_2d = []
    for i in range(n_rings):
        if i == 0:
            dr = profile_points[1][0] - profile_points[0][0]
            dy = profile_points[1][1] - profile_points[0][1]
        elif i == n_rings - 1:
            dr = profile_points[i][0] - profile_points[i - 1][0]
            dy = profile_points[i][1] - profile_points[i - 1][1]
        else:
            dr = profile_points[i + 1][0] - profile_points[i - 1][0]
            dy = profile_points[i + 1][1] - profile_points[i - 1][1]
        # Profile goes counter-clockwise along outer surface (bottom to top -> dy > 0 => outward normal is (+dy, -dr))
        length = math.hypot(dr, dy)
        if length < 1e-9:
            nr, ny = 0.0, 1.0
        else:
            nr = dy / length
            ny = -dr / length
        ring_normals_2d.append((nr, ny))

    positions = []
    normals = []
    uvs = []
    indices = []

    cols = radial_segments + 1
    for i, (r, y, v_coord) in enumerate(profile_points):
        nr, ny = ring_normals_2d[i]
        for j in range(cols):
            u = j / float(radial_segments)
            theta = theta_start + u * (theta_end - theta_start)
            # We orient theta=0 along +Z so front label sits cleanly on +Z
            sin_t = math.sin(theta)
            cos_t = math.cos(theta)
            x = r * sin_t
            z = r * cos_t
            if r < 1e-6:
                nx, ny_f, nz = 0.0, (1.0 if ny >= 0 else -1.0), 0.0
            else:
                nx = nr * sin_t
                ny_f = ny
                nz = nr * cos_t
                nlen = math.sqrt(nx * nx + ny_f * ny_f + nz * nz)
                nx, ny_f, nz = nx / nlen, ny_f / nlen, nz / nlen

            positions.extend((x, y, z))
            normals.extend((nx, ny_f, nz))
            uvs.extend((u, 1.0 - v_coord))

    for i in range(n_rings - 1):
        for j in range(radial_segments):
            a = i * cols + j
            b = (i + 1) * cols + j
            c = (i + 1) * cols + (j + 1)
            d = i * cols + (j + 1)
            # Counter-clockwise winding for outward front faces
            indices.extend((a, d, c))
            indices.extend((a, c, b))

    return positions, normals, uvs, indices


def get_amien_glass_profile():
    """
    Defines the complete closed cross-section profile of the AMIEN 750 ML Extra-Flint Glass Vessel:
    - Outer Diameter: 74mm at base tapering slightly to 76mm at architectural shoulder (r = 0.037m -> 0.038m)
    - Total Glass Height: 298mm (0.298m)
    - Heavy 24mm optical base punt with sculpted 14mm concave dome
    - Fire-polished mouth opening at Y = 0.298m (inner bore r = 0.0100m, outer finish r = 0.01425m)
    - Continuous inner cavity wall down to Y = 0.024m
    """
    pts = []
    # 1. Center of bottom punt dome (r=0, y=0.014m) curving down to resting ring (r=0.027m, y=0.000m)
    for k in range(9):
        t = k / 8.0
        r = t * 0.027
        y = 0.014 * (1.0 - t * t)
        pts.append((r, y))

    # 2. Resting ring flat & outer base corner chamfer (r=0.027m -> 0.037m, y=0.000m -> 0.006m)
    for k in range(1, 7):
        t = k / 6.0
        angle = -math.pi * 0.5 + t * (math.pi * 0.5)
        r = 0.031 + 0.006 * math.cos(angle)
        y = 0.006 + 0.006 * math.sin(angle)
        pts.append((r, y))

    # 3. Outer main architectural body (y=0.006m to y=0.202m, subtle monumental taper r=0.0370m -> 0.0380m)
    for k in range(1, 25):
        t = k / 24.0
        y = 0.006 + t * (0.202 - 0.006)
        r = 0.0370 + t * 0.0010
        pts.append((r, y))

    # 4. High architectural shoulder transition (y=0.202m to y=0.250m, r=0.0380m -> 0.01425m)
    # Smooth C2 quintic/cosine inflection curve
    for k in range(1, 19):
        t = k / 18.0
        s = t * t * (3.0 - 2.0 * t)
        y = 0.202 + t * (0.250 - 0.202)
        r = 0.0380 - s * (0.0380 - 0.01425)
        pts.append((r, y))

    # 5. Elongated slender neck (y=0.250m to y=0.2958m, r=0.01425m)
    for k in range(1, 11):
        t = k / 10.0
        y = 0.250 + t * (0.2958 - 0.250)
        pts.append((0.01425, y))

    # 6. Fire-polished pouring lip torus at bottle opening (Y_peak = 0.2980m, r_outer=0.01425m -> r_inner=0.0100m)
    r_mid = 0.012125
    r_lip = 0.002125
    for k in range(1, 13):
        t = k / 12.0
        ang = t * math.pi  # 0 (outer neck) -> pi/2 (top rim at Y=0.298m) -> pi (inner bore r=0.0100m)
        r = r_mid + r_lip * math.cos(ang)
        y = 0.295875 + r_lip * math.sin(ang)
        pts.append((r, y))

    # 7. Inner neck bore & inner shoulder cavity (y=0.2958m down to y=0.200m)
    for k in range(1, 10):
        t = k / 9.0
        y = 0.2958 - t * (0.2958 - 0.248)
        pts.append((0.0100, y))

    for k in range(1, 15):
        t = k / 14.0
        s = t * t * (3.0 - 2.0 * t)
        y = 0.248 - t * (0.248 - 0.200)
        r = 0.0100 + s * (0.0342 - 0.0100)
        pts.append((r, y))

    # 8. Inner cylinder wall (3.8mm wall thickness -> r=0.0342m down to r=0.0332m at y=0.028m)
    for k in range(1, 17):
        t = k / 16.0
        y = 0.200 - t * (0.200 - 0.028)
        r = 0.0342 - t * 0.0010
        pts.append((r, y))

    # 9. Inner heavy optical glass punt floor (y=0.028mcurving to center dome apex at y=0.024m, r=0.0m)
    for k in range(1, 9):
        t = k / 8.0
        r = 0.0332 * (1.0 - t)
        y = 0.024 + 0.004 * math.cos(t * math.pi * 0.5)
        pts.append((r, y))

    # Compute normalized arc-length v_coord
    arc = [0.0]
    for i in range(1, len(pts)):
        d = math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
        arc.append(arc[-1] + d)
    total_len = arc[-1]
    return [(r, y, a / total_len) for (r, y), a in zip(pts, arc)]


def get_amien_water_profile():
    """
    Defines the closed 750 ML Internal Water Volume with a realistic concave capillary meniscus
    at the top water surface (Y = 0.236m center, rising +1.8mm at the glass wall).
    Inset by 0.15mm from the inner glass wall for clean dielectric refraction.
    """
    pts = []
    # 1. Bottom center resting on inner glass punt dome (y=0.0242m -> y=0.0282m, r=0 -> 0.03305m)
    for k in range(9):
        t = k / 8.0
        r = 0.03305 * t
        y = 0.0242 + 0.004 * math.cos((1.0 - t) * math.pi * 0.5)
        pts.append((r, y))

    # 2. Water column outer wall up to shoulder fill line (y=0.0282m to y=0.200m)
    for k in range(1, 17):
        t = k / 16.0
        y = 0.0282 + t * (0.200 - 0.0282)
        r = 0.03305 + t * (0.03405 - 0.03305)
        pts.append((r, y))

    # 3. Lower shoulder water rise up to meniscus contact ring (y=0.200m to y=0.2378m, r=0.03405m -> 0.0152m)
    for k in range(1, 13):
        t = k / 12.0
        s = t * t * (3.0 - 2.0 * t)
        y = 0.200 + t * (0.2378 - 0.200)
        r = 0.03405 - s * (0.03405 - 0.0152)
        pts.append((r, y))

    # 4. Top liquid surface with concave capillary meniscus (from wall r=0.0152m, y=0.2378m to center r=0.0m, y=0.2360m)
    for k in range(1, 13):
        t = k / 12.0
        r = 0.0152 * (1.0 - t)
        # Exponential capillary meniscus near wall
        meniscus_rise = 0.0018 * ((1.0 - t) ** 3)
        y = 0.2360 + meniscus_rise
        pts.append((r, y))

    arc = [0.0]
    for i in range(1, len(pts)):
        d = math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
        arc.append(arc[-1] + d)
    total_len = arc[-1]
    return [(r, y, a / total_len) for (r, y), a in zip(pts, arc)]


def get_amien_cap_profile():
    """
    Defines the detachable Brushed Platinum-Silver Cap (Y = 0.272m to Y = 0.310m, OD = 30.0mm / r = 0.0150m).
    Includes an interior bore so the cap remains a solid 3D object when lifted off the bottle for pouring,
    a 0.8mm diamond top chamfer, and a recessed tamper-band micro-groove at Y = 0.280m.
    """
    pts = [
        (0.0, 0.2990),       # Inner seal ceiling center
        (0.0143, 0.2990),    # Inner ceiling corner
        (0.0143, 0.2720),    # Inner skirt bottom rim
        (0.0150, 0.2720),    # Outer skirt bottom rim
        (0.0150, 0.2794),    # Tamper band top
        (0.0145, 0.2797),    # Recessed micro-groove bottom
        (0.0145, 0.2805),    # Recessed micro-groove top
        (0.0150, 0.2808),    # Main cap barrel bottom
        (0.0150, 0.3092),    # Main cap barrel top below chamfer
        (0.0142, 0.3100),    # 0.8mm diamond top chamfer
        (0.0070, 0.3100),    # Top flat crown mid
        (0.0, 0.3100),       # Top flat crown center
    ]
    arc = [0.0]
    for i in range(1, len(pts)):
        d = math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
        arc.append(arc[-1] + d)
    total_len = arc[-1]
    return [(r, y, a / total_len) for (r, y), a in zip(pts, arc)]


def get_amien_label_profile():
    """
    Curved front ceramic label shell sitting 0.08mm outside the front glass cylinder wall
    from Y = 0.068m to Y = 0.184m, spanning theta in [-0.62 rad, +0.62 rad] on the +Z front face.
    """
    pts = []
    for k in range(17):
        t = k / 16.0
        y = 0.068 + t * (0.184 - 0.068)
        # Match bottle taper (0.0370m at y=0.006 -> 0.0380m at y=0.202) + 0.0001m offset
        t_bottle = (y - 0.006) / (0.202 - 0.006)
        r = 0.0370 + t_bottle * 0.0010 + 0.00012
        pts.append((r, y, t))
    return pts


# ==============================================================================
# 3. GLTF 2.0 / GLB BINARY COMPILER WITH PBR TRANSMISSION & POUR POINT RIG
# ==============================================================================

def pack_mesh_buffers(meshes_list):
    """
    Packs multiple mesh primitives into a single binary buffer with 4-byte alignment,
    returning (binary_blob, bufferViews, accessors, mesh_defs).
    """
    bin_blob = bytearray()
    buffer_views = []
    accessors = []
    mesh_defs = []

    def align4(b):
        while len(b) % 4 != 0:
            b.append(0)

    for mesh_info in meshes_list:
        name = mesh_info["name"]
        pos = mesh_info["positions"]
        norm = mesh_info["normals"]
        uv = mesh_info["uvs"]
        idx = mesh_info["indices"]
        mat_idx = mesh_info["material"]

        n_verts = len(pos) // 3
        n_idx = len(idx)

        # Compute min/max bounds for positions
        xs = pos[0::3]
        ys = pos[1::3]
        zs = pos[2::3]
        p_min = [min(xs), min(ys), min(zs)]
        p_max = [max(xs), max(ys), max(zs)]

        # 1. Positions (VEC3 FLOAT)
        align4(bin_blob)
        pos_offset = len(bin_blob)
        bin_blob.extend(struct.pack(f"<{len(pos)}f", *pos))
        pos_len = len(bin_blob) - pos_offset
        bv_pos = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": pos_offset, "byteLength": pos_len, "target": 34962})
        acc_pos = len(accessors)
        accessors.append({
            "bufferView": bv_pos,
            "byteOffset": 0,
            "componentType": 5126,
            "count": n_verts,
            "type": "VEC3",
            "min": p_min,
            "max": p_max
        })

        # 2. Normals (VEC3 FLOAT)
        align4(bin_blob)
        norm_offset = len(bin_blob)
        bin_blob.extend(struct.pack(f"<{len(norm)}f", *norm))
        norm_len = len(bin_blob) - norm_offset
        bv_norm = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": norm_offset, "byteLength": norm_len, "target": 34962})
        acc_norm = len(accessors)
        accessors.append({
            "bufferView": bv_norm,
            "byteOffset": 0,
            "componentType": 5126,
            "count": n_verts,
            "type": "VEC3"
        })

        # 3. UVs (VEC2 FLOAT)
        align4(bin_blob)
        uv_offset = len(bin_blob)
        bin_blob.extend(struct.pack(f"<{len(uv)}f", *uv))
        uv_len = len(bin_blob) - uv_offset
        bv_uv = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": uv_offset, "byteLength": uv_len, "target": 34962})
        acc_uv = len(accessors)
        accessors.append({
            "bufferView": bv_uv,
            "byteOffset": 0,
            "componentType": 5126,
            "count": n_verts,
            "type": "VEC2"
        })

        # 4. Indices (UNSIGNED_INT or UNSIGNED_SHORT)
        align4(bin_blob)
        idx_offset = len(bin_blob)
        if n_verts < 65535:
            bin_blob.extend(struct.pack(f"<{n_idx}H", *idx))
            comp_type = 5123  # UNSIGNED_SHORT
        else:
            bin_blob.extend(struct.pack(f"<{n_idx}I", *idx))
            comp_type = 5125  # UNSIGNED_INT
        idx_len = len(bin_blob) - idx_offset
        bv_idx = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": idx_offset, "byteLength": idx_len, "target": 34963})
        acc_idx = len(accessors)
        accessors.append({
            "bufferView": bv_idx,
            "byteOffset": 0,
            "componentType": comp_type,
            "count": n_idx,
            "type": "SCALAR"
        })

        mesh_defs.append({
            "name": name,
            "primitives": [{
                "attributes": {
                    "POSITION": acc_pos,
                    "NORMAL": acc_norm,
                    "TEXCOORD_0": acc_uv
                },
                "indices": acc_idx,
                "material": mat_idx,
                "mode": 4
            }]
        })

    return bin_blob, buffer_views, accessors, mesh_defs


def compile_gltf_and_glb(tex_paths, radial_seg=72, hero_mode=False):
    """
    Compiles the complete AMIEN 3D Bottle scene into GLB and GLTF.
    When hero_mode=True, sets up the interactive Three.js / React Three Fiber rig
    with accessible pouring anchor nodes and optimized geometry.
    """
    glass_pos, glass_norm, glass_uv, glass_idx = build_revolved_mesh(get_amien_glass_profile(), radial_segments=radial_seg)
    water_pos, water_norm, water_uv, water_idx = build_revolved_mesh(get_amien_water_profile(), radial_segments=radial_seg)
    cap_pos, cap_norm, cap_uv, cap_idx = build_revolved_mesh(get_amien_cap_profile(), radial_segments=radial_seg)
    lbl_pos, lbl_norm, lbl_uv, lbl_idx = build_revolved_mesh(
        get_amien_label_profile(),
        radial_segments=max(24, radial_seg // 2),
        theta_start=-0.58,
        theta_end=0.58
    )

    meshes_input = [
        {"name": "AMIEN_Glass_Vessel_Mesh", "positions": glass_pos, "normals": glass_norm, "uvs": glass_uv, "indices": glass_idx, "material": 0},
        {"name": "AMIEN_Internal_Water_Mesh", "positions": water_pos, "normals": water_norm, "uvs": water_uv, "indices": water_idx, "material": 1},
        {"name": "AMIEN_Silver_Cap_Mesh", "positions": cap_pos, "normals": cap_norm, "uvs": cap_uv, "indices": cap_idx, "material": 2},
        {"name": "AMIEN_Brand_Label_Mesh", "positions": lbl_pos, "normals": lbl_norm, "uvs": lbl_uv, "indices": lbl_idx, "material": 3},
    ]

    bin_blob, buffer_views, accessors, mesh_defs = pack_mesh_buffers(meshes_input)

    # Embed textures into the binary buffer for self-contained GLB
    images = []
    textures = []
    samplers = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]

    for tex_name, tex_path in tex_paths:
        with open(tex_path, "rb") as f:
            png_bytes = f.read()
        while len(bin_blob) % 4 != 0:
            bin_blob.append(0)
        offset = len(bin_blob)
        bin_blob.extend(png_bytes)
        bv_id = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(png_bytes)})
        img_id = len(images)
        images.append({"name": tex_name, "bufferView": bv_id, "mimeType": "image/png"})
        textures.append({"name": tex_name + "_Tex", "source": img_id, "sampler": 0})

    # Physically Based Materials using glTF 2.0 KHR extensions supported natively by Three.js / R3F
    materials = [
        # 0: MAT_AMIEN_ExtraFlint_Glass
        {
            "name": "MAT_AMIEN_ExtraFlint_Glass",
            "pbrMetallicRoughness": {
                "baseColorFactor": [0.97, 0.99, 1.0, 1.0],
                "metallicFactor": 0.0,
                "roughnessFactor": 0.025
            },
            "alphaMode": "OPAQUE",
            "doubleSided": False,
            "extensions": {
                "KHR_materials_transmission": {"transmissionFactor": 0.965},
                "KHR_materials_ior": {"ior": 1.52},
                "KHR_materials_volume": {
                    "thicknessFactor": 0.024,
                    "attenuationDistance": 0.45,
                    "attenuationColor": [0.749, 0.914, 0.961]  # Ice Blue #BFE9F5 optical tint
                },
                "KHR_materials_clearcoat": {
                    "clearcoatFactor": 0.4,
                    "clearcoatRoughnessFactor": 0.02
                },
                "KHR_materials_specular": {
                    "specularFactor": 1.0,
                    "specularColorFactor": [1.0, 1.0, 1.0]
                }
            }
        },
        # 1: MAT_AMIEN_Crystal_Water
        {
            "name": "MAT_AMIEN_Crystal_Water",
            "pbrMetallicRoughness": {
                "baseColorFactor": [0.96, 0.99, 1.0, 1.0],
                "metallicFactor": 0.0,
                "roughnessFactor": 0.008
            },
            "alphaMode": "OPAQUE",
            "doubleSided": False,
            "extensions": {
                "KHR_materials_transmission": {"transmissionFactor": 0.992},
                "KHR_materials_ior": {"ior": 1.333},
                "KHR_materials_volume": {
                    "thicknessFactor": 0.068,
                    "attenuationDistance": 1.25,
                    "attenuationColor": [0.85, 0.96, 0.99]
                }
            }
        },
        # 2: MAT_AMIEN_Brushed_Platinum_Cap
        {
            "name": "MAT_AMIEN_Brushed_Platinum_Cap",
            "pbrMetallicRoughness": {
                "baseColorFactor": [0.831, 0.851, 0.871, 1.0],  # Brushed Platinum Silver #D4D9DE / #C8CDD2
                "metallicFactor": 0.96,
                "roughnessFactor": 0.22,
                "metallicRoughnessTexture": {"index": 3}
            },
            "normalTexture": {"index": 4, "scale": 0.65},
            "extensions": {
                "KHR_materials_clearcoat": {
                    "clearcoatFactor": 0.35,
                    "clearcoatRoughnessFactor": 0.12
                }
            }
        },
        # 3: MAT_AMIEN_Platinum_Ceramic_Print
        {
            "name": "MAT_AMIEN_Platinum_Ceramic_Print",
            "pbrMetallicRoughness": {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "metallicFactor": 0.90,
                "roughnessFactor": 0.18,
                "baseColorTexture": {"index": 0},
                "metallicRoughnessTexture": {"index": 1}
            },
            "normalTexture": {"index": 2, "scale": 1.0},
            "alphaMode": "BLEND",
            "doubleSided": False
        }
    ]

    # Scene Hierarchy with explicit Bottle_Opening_Pour_Point at the mouth rim (Y = 0.298m)
    nodes = [
        # Node 0: Root Node
        {
            "name": "AMIEN_Bottle_Root",
            "children": [1, 2, 3, 4, 5],
            "extras": {
                "brand": "AMIEN",
                "edition": "750 ML Table Edition — Still",
                "totalHeightMeters": 0.310,
                "baseDiameterMeters": 0.074,
                "openingNodeName": "Bottle_Opening_Pour_Point"
            }
        },
        # Node 1: Sculptural Glass Vessel
        {"name": "AMIEN_Glass_Vessel", "mesh": 0},
        # Node 2: Crystal-Clear Internal Water Volume (with Meniscus)
        {"name": "AMIEN_Internal_Water", "mesh": 1},
        # Node 3: Detachable Premium Silver Cap
        {"name": "AMIEN_Silver_Cap", "mesh": 2},
        # Node 4: Minimal Platinum-Silver Brand Label
        {"name": "AMIEN_Brand_Label", "mesh": 3},
        # Node 5: Bottle_Opening_Pour_Point (Accessible 3D Anchor for Hero Water Pour Animation!)
        {
            "name": "Bottle_Opening_Pour_Point",
            "translation": [0.0, 0.2980, 0.0],
            "rotation": [0.0, 0.0, 0.0, 1.0],
            "children": [6, 7],
            "extras": {
                "description": "Primary liquid emitter origin at the center of the fire-polished bottle mouth.",
                "innerBoreRadiusMeters": 0.0100,
                "innerBoreDiameterMeters": 0.0200,
                "outerLipRadiusMeters": 0.01425,
                "pourAxisLocal": [0.0, 1.0, 0.0],
                "lipSpoutFrontOffsetLocal": [0.0, 0.0, 0.0110]
            }
        },
        # Node 6: Pour_Lip_Spout_Edge (Exact leading lip point when bottle tilts forward along +Z)
        {
            "name": "Pour_Lip_Spout_Edge",
            "translation": [0.0, 0.0, 0.0110],
            "extras": {
                "description": "Leading edge of the bottle mouth rim where laminar water stream detaches during a tilt."
            }
        },
        # Node 7: Pour_Stream_Target_Direction (+Y up out of the bottle neck)
        {
            "name": "Pour_Stream_Direction",
            "translation": [0.0, 0.0500, 0.0]
        }
    ]

    gltf_dict = {
        "asset": {
            "version": "2.0",
            "generator": "AMIEN Luxury 3D Pipeline v1.0",
            "copyright": "AMIEN Luxury Bottled Water — Pure Elegance. Beyond Expectation."
        },
        "extensionsUsed": [
            "KHR_materials_transmission",
            "KHR_materials_ior",
            "KHR_materials_volume",
            "KHR_materials_clearcoat",
            "KHR_materials_specular"
        ],
        "scene": 0,
        "scenes": [{"name": "AMIEN_Bottle_Scene", "nodes": [0]}],
        "nodes": nodes,
        "meshes": mesh_defs,
        "materials": materials,
        "textures": textures,
        "images": images,
        "samplers": samplers,
        "bufferViews": buffer_views,
        "accessors": accessors,
        "buffers": [{"byteLength": len(bin_blob)}]
    }

    # Write Binary GLB (glTF 2.0 binary container)
    json_bytes = json.dumps(gltf_dict, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "
    while len(bin_blob) % 4 != 0:
        bin_blob.append(0)

    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)
    glb_bytes = bytearray()
    glb_bytes.extend(struct.pack("<4sII", b"glTF", 2, total_length))
    glb_bytes.extend(struct.pack("<II", len(json_bytes), 0x4E4F534A))  # JSON chunk
    glb_bytes.extend(json_bytes)
    glb_bytes.extend(struct.pack("<II", len(bin_blob), 0x004E4942))    # BIN chunk
    glb_bytes.extend(bin_blob)

    if hero_mode:
        glb_out = os.path.join(MOD_DIR, "amien_bottle_hero_interactive.glb")
        with open(glb_out, "wb") as f:
            f.write(glb_bytes)
        return glb_out
    else:
        glb_out = os.path.join(MOD_DIR, "amien_bottle_pbr.glb")
        with open(glb_out, "wb") as f:
            f.write(glb_bytes)

        # Also write external .gltf + .bin for direct inspection
        bin_filename = "amien_bottle.bin"
        bin_path = os.path.join(MOD_DIR, bin_filename)
        with open(bin_path, "wb") as f:
            f.write(bin_blob)

        gltf_external = dict(gltf_dict)
        gltf_external["buffers"] = [{"uri": bin_filename, "byteLength": len(bin_blob)}]
        gltf_path = os.path.join(MOD_DIR, "amien_bottle.gltf")
        with open(gltf_path, "w", encoding="utf-8") as f:
            json.dump(gltf_external, f, indent=2)

        return glb_out, gltf_path, bin_path


def export_wavefront_obj(obj_path, mtl_path):
    """Exports Wavefront OBJ + MTL so any 3D software can also import the mesh directly."""
    with open(mtl_path, "w", encoding="utf-8") as mf:
        mf.write("# AMIEN Luxury Bottle Materials\n")
        mf.write("newmtl MAT_AMIEN_ExtraFlint_Glass\nKd 0.97 0.99 1.00\nKs 1.00 1.00 1.00\nNs 900.0\nd 0.15\nNi 1.52\nillum 7\n\n")
        mf.write("newmtl MAT_AMIEN_Crystal_Water\nKd 0.96 0.99 1.00\nKs 0.95 0.98 1.00\nNs 950.0\nd 0.10\nNi 1.333\nillum 7\n\n")
        mf.write("newmtl MAT_AMIEN_Brushed_Platinum_Cap\nKd 0.83 0.85 0.87\nKs 0.92 0.94 0.96\nNs 350.0\nd 1.0\nillum 2\n\n")
        mf.write("newmtl MAT_AMIEN_Platinum_Ceramic_Print\nKd 0.95 0.96 0.98\nKs 0.90 0.90 0.92\nNs 500.0\nd 1.0\nmap_Kd ../textures/amien_label_basecolor.png\n")

    parts = [
        ("AMIEN_Glass_Vessel", "MAT_AMIEN_ExtraFlint_Glass", build_revolved_mesh(get_amien_glass_profile(), 64)),
        ("AMIEN_Internal_Water", "MAT_AMIEN_Crystal_Water", build_revolved_mesh(get_amien_water_profile(), 64)),
        ("AMIEN_Silver_Cap", "MAT_AMIEN_Brushed_Platinum_Cap", build_revolved_mesh(get_amien_cap_profile(), 64)),
        ("AMIEN_Brand_Label", "MAT_AMIEN_Platinum_Ceramic_Print", build_revolved_mesh(get_amien_label_profile(), 32, -0.58, 0.58)),
    ]

    v_offset = 1
    with open(obj_path, "w", encoding="utf-8") as of:
        of.write("# AMIEN 750 ML Luxury Bottle 3D Geometry\nmtllib amien_bottle.mtl\n")
        of.write("# Pour Origin Point: (0.0000, 0.2980, 0.0000) | Inner Bore Radius: 0.0100m\n\n")
        for obj_name, mtl_name, (pos, norm, uv, idx) in parts:
            of.write(f"o {obj_name}\nusemtl {mtl_name}\n")
            n_v = len(pos) // 3
            for i in range(n_v):
                of.write(f"v {pos[3*i]:.6f} {pos[3*i+1]:.6f} {pos[3*i+2]:.6f}\n")
            for i in range(n_v):
                of.write(f"vt {uv[2*i]:.5f} {uv[2*i+1]:.5f}\n")
            for i in range(n_v):
                of.write(f"vn {norm[3*i]:.5f} {norm[3*i+1]:.5f} {norm[3*i+2]:.5f}\n")
            for i in range(0, len(idx), 3):
                a = idx[i] + v_offset
                b = idx[i + 1] + v_offset
                c = idx[i + 2] + v_offset
                of.write(f"f {a}/{a}/{a} {b}/{b}/{b} {c}/{c}/{c}\n")
            v_offset += n_v


# ==============================================================================
# 4. GENERATE TECHNICAL CAD & WIREFRAME BLUEPRINT SVG (FRONT, SECTION & POUR RIG)
# ==============================================================================

def generate_cad_blueprint_svg(svg_path):
    """Generates a precision engineering blueprint SVG from the exact 3D profile coordinates."""
    glass_prof = get_amien_glass_profile()
    water_prof = get_amien_water_profile()
    cap_prof = get_amien_cap_profile()

    # Map meters (y in [0, 0.310], r in [-0.04, 0.04]) to SVG coordinates:
    # Scale: 1 meter = 2400 px -> 0.310m = 744 px tall
    S = 2400.0
    base_y = 920.0

    def poly_from_profile(prof, cx):
        right = [(cx + r * S, base_y - y * S) for (r, y, _) in prof]
        left = [(cx - r * S, base_y - y * S) for (r, y, _) in reversed(prof)]
        pts_str = " ".join(f"{x:.1f},{y:.1f}" for x, y in (right + left))
        return pts_str

    glass_poly_cs = poly_from_profile(glass_prof, 800.0)
    water_poly_cs = poly_from_profile(water_prof, 800.0)
    cap_poly_cs = poly_from_profile(cap_prof, 800.0)

    # Wireframe rings for View 3 (3D Perspective / Wireframe projection at cx=1260)
    wire_lines = []
    cx3 = 1260.0
    tilt = 0.22  # slight 3/4 isometric tilt showing elliptical rings
    for i, (r, y, _) in enumerate(glass_prof[::2]):
        rx = r * S
        ry = r * S * tilt
        cy = base_y - y * S
        if rx > 1.0:
            wire_lines.append(f'<ellipse cx="{cx3:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" fill="none" stroke="#BFE9F5" stroke-opacity="0.28" stroke-width="0.7"/>')

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1080" width="1600" height="1080">
  <defs>
    <radialGradient id="cadBg" cx="50%" cy="35%" r="80%">
      <stop offset="0%" stop-color="#071C2D"/>
      <stop offset="75%" stop-color="#080B10"/>
      <stop offset="100%" stop-color="#05070A"/>
    </radialGradient>
    <linearGradient id="glassGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#BFE9F5" stop-opacity="0.65"/>
      <stop offset="15%" stop-color="#F5F8FA" stop-opacity="0.25"/>
      <stop offset="50%" stop-color="#071C2D" stop-opacity="0.12"/>
      <stop offset="85%" stop-color="#C8CDD2" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#BFE9F5" stop-opacity="0.65"/>
    </linearGradient>
    <linearGradient id="capGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#9EA6AE"/>
      <stop offset="35%" stop-color="#F5F8FA"/>
      <stop offset="65%" stop-color="#C8CDD2"/>
      <stop offset="100%" stop-color="#7E8790"/>
    </linearGradient>
  </defs>

  <rect width="1600" height="1080" fill="url(#cadBg)"/>

  <!-- Blueprint Grid -->
  <g stroke="#C8CDD2" stroke-opacity="0.06" stroke-width="1">
    <line x1="80" y1="0" x2="80" y2="1080"/>
    <line x1="340" y1="90" x2="340" y2="980" stroke-dasharray="4 4"/>
    <line x1="800" y1="90" x2="800" y2="980" stroke-dasharray="4 4"/>
    <line x1="1260" y1="90" x2="1260" y2="980" stroke-dasharray="4 4"/>
    <line x1="1520" y1="0" x2="1520" y2="1080"/>
    <line x1="60" y1="{base_y:.1f}" x2="1540" y2="{base_y:.1f}" stroke="#C8CDD2" stroke-opacity="0.22"/>
  </g>

  <!-- Title Bar -->
  <text x="80" y="48" fill="#C8CDD2" font-family="Montserrat, sans-serif" font-size="11" font-weight="500" letter-spacing="4.5">AMIEN 3D PRODUCT ARCHITECTURE — 750 ML SCULPTURAL GLASS VESSEL &amp; POUR RIG</text>
  <text x="1520" y="48" fill="#C6B38A" font-family="Montserrat, sans-serif" font-size="11" font-weight="500" letter-spacing="3.5" text-anchor="end">SCALE 1:1 METRIC (MM) · GLTF 2.0 / BLENDER</text>
  <line x1="80" y1="68" x2="1520" y2="68" stroke="#C8CDD2" stroke-opacity="0.18"/>

  <!-- ========================================================= -->
  <!-- VIEW 1: FRONT STUDIO ELEVATION (X = 340)                  -->
  <!-- ========================================================= -->
  <text x="340" y="112" fill="#C6B38A" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="3.5" text-anchor="middle">01. FRONT EXTERIOR ELEVATION</text>
  <polygon points="{poly_from_profile(glass_prof[:62], 340.0)}" fill="url(#glassGrad)" stroke="#BFE9F5" stroke-opacity="0.7" stroke-width="1.2"/>
  <polygon points="{poly_from_profile(cap_prof[3:], 340.0)}" fill="url(#capGrad)" stroke="#F5F8FA" stroke-width="0.9"/>
  <!-- Tamper Groove Line -->
  <line x1="{340 - 0.015*S:.1f}" y1="{base_y - 0.280*S:.1f}" x2="{340 + 0.015*S:.1f}" y2="{base_y - 0.280*S:.1f}" stroke="#080B10" stroke-width="1.5"/>
  <!-- Brand Application on Front Elevation -->
  <text x="340" y="{base_y - 0.148*S:.1f}" fill="#F5F8FA" font-family="Georgia, serif" font-size="19" letter-spacing="6" text-anchor="middle">AMIEN</text>
  <line x1="298" y1="{base_y - 0.136*S:.1f}" x2="382" y2="{base_y - 0.136*S:.1f}" stroke="#C8CDD2" stroke-opacity="0.7" stroke-width="0.9"/>
  <text x="340" y="{base_y - 0.125*S:.1f}" fill="#C8CDD2" font-family="Montserrat, sans-serif" font-size="8.5" letter-spacing="4.5" text-anchor="middle">STILL</text>
  <text x="340" y="{base_y - 0.082*S:.1f}" fill="#C8CDD2" fill-opacity="0.8" font-family="Montserrat, sans-serif" font-size="8" letter-spacing="3" text-anchor="middle">750 ML</text>

  <!-- Dimension Callouts Left -->
  <g stroke="#C8CDD2" stroke-opacity="0.45" stroke-width="0.8">
    <line x1="175" y1="{base_y - 0.310*S:.1f}" x2="295" y2="{base_y - 0.310*S:.1f}"/>
    <line x1="175" y1="{base_y:.1f}" x2="250" y2="{base_y:.1f}"/>
    <line x1="190" y1="{base_y - 0.310*S:.1f}" x2="190" y2="{base_y:.1f}"/>
  </g>
  <text x="180" y="{base_y - 0.155*S:.1f}" fill="#F5F8FA" font-family="Consolas, monospace" font-size="11" text-anchor="end">310.0 MM</text>
  <text x="180" y="{base_y - 0.155*S + 16:.1f}" fill="#C8CDD2" font-family="Montserrat, sans-serif" font-size="9" letter-spacing="1.5" text-anchor="end">TOTAL HEIGHT</text>

  <!-- ========================================================= -->
  <!-- VIEW 2: INTERNAL CROSS-SECTION & MENISCUS (X = 800)       -->
  <!-- ========================================================= -->
  <text x="800" y="112" fill="#C6B38A" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="3.5" text-anchor="middle">02. CROSS-SECTION, WATER VOLUME &amp; POUR POINT</text>
  <!-- Internal Water Volume with Concave Meniscus -->
  <polygon points="{water_poly_cs}" fill="#BFE9F5" fill-opacity="0.22" stroke="#BFE9F5" stroke-opacity="0.85" stroke-width="1.2"/>
  <!-- Glass Wall Cross Section -->
  <polygon points="{glass_poly_cs}" fill="#C8CDD2" fill-opacity="0.18" stroke="#F5F8FA" stroke-opacity="0.85" stroke-width="1.2"/>
  <!-- Cap Cross Section (Raised 22mm to show Uncapped Pour Opening!) -->
  <g transform="translate(0, -52)">
    <polygon points="{cap_poly_cs}" fill="#C8CDD2" fill-opacity="0.35" stroke="#C8CDD2" stroke-width="1.1"/>
  </g>

  <!-- Highlight Bottle_Opening_Pour_Point at (800, base_y - 0.298*S) -->
  <circle cx="800" cy="{base_y - 0.298*S:.1f}" r="6" fill="#C6B38A" stroke="#F5F8FA" stroke-width="1.5"/>
  <circle cx="800" cy="{base_y - 0.298*S:.1f}" r="14" fill="none" stroke="#C6B38A" stroke-dasharray="3 3" stroke-width="1"/>
  <line x1="800" y1="{base_y - 0.298*S:.1f}" x2="800" y2="{base_y - 0.318*S:.1f}" stroke="#BFE9F5" stroke-width="2"/>
  <line x1="816" y1="{base_y - 0.298*S:.1f}" x2="945" y2="{base_y - 0.298*S:.1f}" stroke="#C6B38A" stroke-width="1"/>
  <text x="952" y="{base_y - 0.298*S - 4:.1f}" fill="#C6B38A" font-family="Consolas, monospace" font-size="11" font-weight="bold">Bottle_Opening_Pour_Point</text>
  <text x="952" y="{base_y - 0.298*S + 12:.1f}" fill="#BFE9F5" font-family="Consolas, monospace" font-size="10">Y = +0.298m | Bore Ø 20.0mm</text>

  <!-- Callout: Concave Water Meniscus -->
  <line x1="836" y1="{base_y - 0.237*S:.1f}" x2="945" y2="{base_y - 0.237*S:.1f}" stroke="#BFE9F5" stroke-width="0.9"/>
  <text x="952" y="{base_y - 0.237*S + 4:.1f}" fill="#BFE9F5" font-family="Consolas, monospace" font-size="10.5">Water Meniscus (+1.8mm Rise, IOR 1.333)</text>

  <!-- Callout: 24mm Heavy Optical Punt -->
  <line x1="882" y1="{base_y - 0.012*S:.1f}" x2="945" y2="{base_y - 0.012*S:.1f}" stroke="#C8CDD2" stroke-width="0.9"/>
  <text x="952" y="{base_y - 0.012*S + 4:.1f}" fill="#C8CDD2" font-family="Consolas, monospace" font-size="10.5">24.0mm Extra-Flint Punt (IOR 1.52)</text>

  <!-- ========================================================= -->
  <!-- VIEW 3: 3D TOPOLOGY & GLTF MESH WIREFRAME (X = 1260)      -->
  <!-- ========================================================= -->
  <text x="1260" y="112" fill="#C6B38A" font-family="Montserrat, sans-serif" font-size="10" letter-spacing="3.5" text-anchor="middle">03. 3D REVOLVED TOPOLOGY &amp; UV ZONES</text>
  <polygon points="{poly_from_profile(glass_prof[:62], 1260.0)}" fill="#071C2D" fill-opacity="0.35" stroke="#BFE9F5" stroke-opacity="0.6" stroke-width="1"/>
  {"".join(wire_lines)}
  <!-- Curved Decal UV Patch Highlight -->
  <rect x="{1260 - 0.022*S:.1f}" y="{base_y - 0.184*S:.1f}" width="{0.044*S:.1f}" height="{(0.184-0.068)*S:.1f}" fill="#C6B38A" fill-opacity="0.12" stroke="#C6B38A" stroke-dasharray="4 3" stroke-width="1"/>
  <text x="1260" y="{base_y - 0.126*S:.1f}" fill="#C6B38A" font-family="Consolas, monospace" font-size="9.5" text-anchor="middle">DECAL UV [0..1]</text>

  <!-- Footer Specs -->
  <text x="80" y="965" fill="#F5F8FA" font-family="Montserrat, sans-serif" font-size="10" font-weight="600" letter-spacing="2.5">DELIVERABLE NODES IN GLB / GLTF:</text>
  <text x="80" y="988" fill="#C8CDD2" font-family="Consolas, monospace" font-size="11">1. AMIEN_Glass_Vessel (IOR 1.52, Transmission 0.965)   2. AMIEN_Internal_Water (IOR 1.333, Meniscus)   3. AMIEN_Silver_Cap (Brushed Platinum)</text>
  <text x="80" y="1008" fill="#BFE9F5" font-family="Consolas, monospace" font-size="11">4. AMIEN_Brand_Label (2K RGBA + Normal + Roughness)    5. Bottle_Opening_Pour_Point [0, 0.298, 0] + Pour_Lip_Spout_Edge [0, 0.298, 0.011]</text>
</svg>"""
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write(svg)


if __name__ == "__main__":
    print("Generating PBR Texture Maps...")
    p_base, p_mr, p_norm = generate_label_textures()
    p_cap_mr, p_cap_norm, p_env = generate_cap_and_studio_textures()

    tex_list = [
        ("AMIEN_Label_BaseColor", p_base),
        ("AMIEN_Label_MetallicRoughness", p_mr),
        ("AMIEN_Label_Normal", p_norm),
        ("AMIEN_Cap_BrushedRoughness", p_cap_mr),
        ("AMIEN_Cap_TopNormal", p_cap_norm),
    ]

    print("Compiling High-Res PBR GLB & GLTF 2.0...")
    glb_pbr, gltf_pbr, bin_pbr = compile_gltf_and_glb(tex_list, radial_seg=72, hero_mode=False)

    print("Compiling Interactive Hero Web GLB...")
    glb_hero = compile_gltf_and_glb(tex_list, radial_seg=56, hero_mode=True)

    print("Exporting Wavefront OBJ & MTL...")
    obj_out = os.path.join(MOD_DIR, "amien_bottle.obj")
    mtl_out = os.path.join(MOD_DIR, "amien_bottle.mtl")
    export_wavefront_obj(obj_out, mtl_out)

    print("Generating CAD Blueprint SVG...")
    cad_svg = os.path.join(REN_DIR, "amien_bottle_cad_blueprint.svg")
    generate_cad_blueprint_svg(cad_svg)

    print("DONE! Assets compiled successfully.")

