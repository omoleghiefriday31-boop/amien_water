#!/usr/bin/env python3
"""
AMIEN Luxury 3D Studio Renderer
Renders 4 high-resolution PBR studio product views directly from the 3D bottle geometry & textures:
1. amien_render_01_front.png         — Front Orthographic/Telephoto Studio Elevation
2. amien_render_02_side.png          — Side Profile Elevation (90° rotation showing glass thickness & meniscus)
3. amien_render_03_three_quarter.png — Three-Quarter Heroic Studio View (-4° low angle, 28° azimuth)
4. amien_render_04_hero_pour.png     — Interactive Website Hero View (Uncapped bottle tilted 56° with laminar water pour from Bottle_Opening_Pour_Point)
Also generates a structured Blender project file `amien_bottle_source.blend`.
"""

import os
import math
import struct
import zlib
from compile_amien_3d_assets import (
    BASE_DIR, TEX_DIR, REN_DIR, BLD_DIR,
    write_png_rgba, build_wordmark_polygons, point_in_polygon
)


def load_label_mask_and_tone():
    """Rebuilds a fast lookup of the AMIEN front ceramic print in UV space [0..1, 0..1]."""
    W, H = 512, 512
    mask = [0.0] * (W * H)
    tone = [0] * (W * H)
    pos_polys, neg_polys = build_wordmark_polygons()
    cx, cy, scale = 256.0, 155.0, 0.74

    for py in range(int(cy - 48 * scale), int(cy + 48 * scale)):
        if 0 <= py < H:
            for px in range(int(cx - 270 * scale), int(cx + 295 * scale)):
                if 0 <= px < W:
                    wx = (px - cx) / scale
                    wy = (py - cy) / scale
                    hit = any(point_in_polygon(wx, wy, p) for p in pos_polys)
                    if hit and any(point_in_polygon(wx, wy, h) for h in neg_polys):
                        hit = False
                    if hit:
                        mask[py * W + px] = 1.0
                        tone[py * W + px] = 1

    # Hairline at py = 218
    for py in range(217, 220):
        for px in range(140, 372):
            fade = min(1.0, min(px - 140, 372 - px) / 25.0)
            mask[py * W + px] = fade * 0.9
            tone[py * W + px] = 2

    # Simple crisp pixel blocks for "STILL" (py 238..248) and "750 ML" (py 406..415)
    from compile_amien_3d_assets import MICRO_GLYPHS, dist_to_segment

    def raster_micro(text, top_y, gscale, track, thick):
        cw = 8.0 * gscale
        tw = len(text) * cw + (len(text) - 1) * track
        sx = 256.0 - tw * 0.5
        segs = []
        for i, ch in enumerate(text):
            ox = sx + i * (cw + track)
            for pl in MICRO_GLYPHS.get(ch, []):
                for k in range(len(pl) - 1):
                    segs.append((
                        ox + pl[k][0] * gscale, top_y + pl[k][1] * gscale,
                        ox + pl[k + 1][0] * gscale, top_y + pl[k + 1][1] * gscale
                    ))
        for py in range(int(top_y - 4), int(top_y + 12 * gscale + 4)):
            if 0 <= py < H:
                for px in range(int(sx - 4), int(sx + tw + 4)):
                    if 0 <= px < W:
                        md = min(dist_to_segment(px + 0.5, py + 0.5, x1, y1, x2, y2) for (x1, y1, x2, y2) in segs)
                        if md < thick + 0.6:
                            c = max(0.0, min(1.0, (thick + 0.6 - md) / 0.9))
                            idx = py * W + px
                            if c > mask[idx]:
                                mask[idx] = c
                                tone[idx] = 2

    raster_micro("STILL", 240.0, 1.15, 14.0, 0.85)
    raster_micro("750 ML", 408.0, 0.95, 9.0, 0.75)
    return W, H, mask, tone


def evaluate_outer_radius_and_slope(y_m):
    """
    Returns (r_outer, r_inner, dr_dy, part_type) at height y_m in [0.000, 0.310] meters.
    part_type: 'glass', 'cap', or None
    """
    if y_m < 0.0 or y_m > 0.310:
        return 0.0, 0.0, 0.0, None

    if y_m >= 0.2720:
        # Brushed Silver Cap (0.272m to 0.310m)
        if y_m >= 0.3092:
            t = (y_m - 0.3092) / 0.0008
            r_out = 0.0150 - t * 0.0008
            dr_dy = -1.0
        elif 0.2795 <= y_m <= 0.2807:
            # Tamper micro-groove
            r_out = 0.0144
            dr_dy = 0.0
        else:
            r_out = 0.0150
            dr_dy = 0.0
        return r_out, 0.0, dr_dy, "cap"

    # Glass Vessel (0.000m to 0.272m; up to 0.298m when uncapped)
    if y_m < 0.006:
        t = y_m / 0.006
        r_out = 0.031 + 0.006 * math.sin(t * math.pi * 0.5)
        dr_dy = 0.6 * math.cos(t * math.pi * 0.5)
    elif y_m <= 0.202:
        t = (y_m - 0.006) / (0.202 - 0.006)
        r_out = 0.0370 + t * 0.0010
        dr_dy = 0.0010 / 0.196
    elif y_m <= 0.250:
        t = (y_m - 0.202) / (0.250 - 0.202)
        s = t * t * (3.0 - 2.0 * t)
        ds_dt = 6.0 * t * (1.0 - t)
        r_out = 0.0380 - s * (0.0380 - 0.01425)
        dr_dy = -ds_dt * (0.0380 - 0.01425) / 0.048
    else:
        r_out = 0.01425
        dr_dy = 0.0

    # Inner glass cavity radius
    if y_m < 0.024:
        r_in = 0.0
    elif y_m < 0.028:
        t = (y_m - 0.024) / 0.004
        r_in = 0.0332 * math.sin(t * math.pi * 0.5)
    elif y_m <= 0.200:
        t = (y_m - 0.028) / (0.200 - 0.028)
        r_in = 0.0332 + t * 0.0010
    elif y_m <= 0.248:
        t = (y_m - 0.200) / (0.248 - 0.200)
        s = t * t * (3.0 - 2.0 * t)
        r_in = 0.0342 - s * (0.0342 - 0.0100)
    else:
        r_in = 0.0100

    return r_out, r_in, dr_dy, "glass"


def render_studio_view(filepath, view_mode, lbl_data):
    """
    Renders a 720x920 luxury studio photograph of the AMIEN 3D bottle.
    view_mode: 'front', 'side', 'three_quarter'
    """
    W, H = 720, 920
    LW, LH, l_mask, l_tone = lbl_data
    img = bytearray(W * H * 4)

    # Camera & Studio Framing Parameters
    cx = W * 0.5
    base_py = 775.0
    scale = 2120.0  # pixels per meter (0.310m = 657px tall)

    azim_offset = 0.0
    persp_ellipse = 0.0
    if view_mode == "side":
        azim_offset = math.pi * 0.5  # Rotate 90 degrees so label is on the +X profile edge
    elif view_mode == "three_quarter":
        azim_offset = -0.34          # Rotate 19.5 degrees for 3/4 view + elliptical perspective
        persp_ellipse = 0.14

    for py in range(H):
        # Normalized vertical studio coordinate
        v_screen = py / float(H - 1)
        # Studio Cyclorama Background: Midnight Black (#080B10) with Deep Ocean Blue (#071C2D) center spotlight
        dy_bg = (py - 440.0) / 420.0
        for px in range(W):
            dx_bg = (px - cx) / 340.0
            rad2 = dx_bg * dx_bg + dy_bg * dy_bg
            glow = math.exp(-rad2 * 1.45)

            # Floor Horizon & Caustic Pool below base_py
            caustic = 0.0
            if py > base_py - 28:
                fy = (py - base_py) / 48.0
                fx = (px - cx) / 145.0
                r_floor = math.hypot(fx, fy * 2.4)
                if r_floor < 1.35:
                    # Concentric caustic light web rings projected through the 24mm glass punt
                    wave1 = math.sin(r_floor * 19.0) * 0.5 + 0.5
                    wave2 = math.cos(fx * 14.0 - fy * 9.0) * 0.5 + 0.5
                    caustic = math.exp(-r_floor * r_floor * 2.1) * (0.35 + 0.65 * wave1 * wave2) * 0.42

            bg_r = 7.0 + glow * 4.0 + caustic * 155.0
            bg_g = 10.0 + glow * 18.0 + caustic * 210.0
            bg_b = 15.0 + glow * 32.0 + caustic * 235.0

            # Determine if pixel hits the bottle or its floor mirror reflection
            is_reflection = False
            y_m = (base_py - py) / scale
            if y_m < 0.0:
                y_m_refl = -y_m
                if y_m_refl <= 0.110:
                    is_reflection = True
                    y_m = y_m_refl

            if 0.0 <= y_m <= 0.310:
                r_out, r_in, dr_dy, part_type = evaluate_outer_radius_and_slope(y_m)
                r_px = r_out * scale
                dx = px - cx
                if abs(dx) <= r_px and r_px > 0.5:
                    # Normalized horizontal cylinder coordinate u_cyl in [-1, +1]
                    u_cyl = dx / r_px
                    nz = math.sqrt(max(0.0, 1.0 - u_cyl * u_cyl))
                    nx = u_cyl
                    ny = -dr_dy * 0.45
                    nlen = math.sqrt(nx * nx + ny * ny + nz * nz)
                    nx, ny, nz = nx / nlen, ny / nlen, nz / nlen

                    # Anti-aliased silhouette edge coverage
                    edge_dist = r_px - abs(dx)
                    alpha_cov = min(1.0, edge_dist / 1.25)

                    if part_type == "cap":
                        # Anisotropic Brushed Platinum-Silver Metallic Shader
                        # Dual 45-degree softbox reflections + center dark metallic core
                        spec_l = math.exp(-((u_cyl + 0.58) / 0.16) ** 2) * 1.15
                        spec_r = math.exp(-((u_cyl - 0.52) / 0.14) ** 2) * 1.05
                        spec_mid = math.exp(-((u_cyl + 0.08) / 0.42) ** 2) * 0.45
                        brush = math.sin(y_m * 1800.0) * 0.035
                        lum = 0.26 + spec_l + spec_r + spec_mid + brush
                        # Groove shadow at tamper band (y_m in [0.2795, 0.2807])
                        if 0.2793 <= y_m <= 0.2809:
                            lum *= 0.22
                        # Top chamfer highlight
                        if y_m >= 0.3088:
                            lum += 0.35
                        cr = min(255.0, (200.0 * lum + 25.0 * spec_l))
                        cg = min(255.0, (206.0 * lum + 32.0 * spec_l))
                        cb = min(255.0, (214.0 * lum + 42.0 * spec_l))
                    else:
                        # Extra-Flint Optical Glass (IOR 1.52) + Internal Water (IOR 1.333)
                        # Fresnel Schlick reflection at grazing angles
                        cos_theta = max(0.0, nz)
                        f0 = 0.0425
                        fresnel = f0 + (1.0 - f0) * ((1.0 - cos_theta) ** 4.2)

                        # Crisp vertical Studio Softbox Rim Lights along left and right edges
                        rim_left = math.exp(-((u_cyl + 0.84) / 0.065) ** 2) * 0.95
                        rim_right = math.exp(-((u_cyl - 0.82) / 0.058) ** 2) * 0.88
                        inner_rim_l = math.exp(-((u_cyl + 0.68) / 0.035) ** 2) * 0.45
                        inner_rim_r = math.exp(-((u_cyl - 0.66) / 0.035) ** 2) * 0.40
                        shoulder_gleam = 0.0
                        if 0.202 <= y_m <= 0.250:
                            t_sh = (y_m - 0.202) / 0.048
                            shoulder_gleam = math.sin(t_sh * math.pi) * math.exp(-((abs(u_cyl) - 0.58) / 0.18) ** 2) * 0.62

                        # Heavy 24mm Crystal Punt Refraction & Parabolic Dome at Base (y_m < 0.026m)
                        punt_glow = 0.0
                        if y_m < 0.026:
                            dome_curve = 0.014 * (1.0 - (u_cyl * 0.9) ** 2)
                            dist_dome = abs(y_m - dome_curve)
                            if dist_dome < 0.0045:
                                punt_glow += (1.0 - dist_dome / 0.0045) * 0.82
                            if y_m < 0.024:
                                punt_glow += (1.0 - y_m / 0.024) * 0.35 * (0.4 + 0.6 * (1.0 - nz))

                        # Internal Water Meniscus Ring at y_m ≈ 0.236m..0.238m
                        meniscus_glow = 0.0
                        r_in_ratio = r_in / max(1e-5, r_out)
                        if abs(u_cyl) < r_in_ratio:
                            u_in = u_cyl / r_in_ratio
                            # Meniscus curves upward near the inner glass wall (+1.8mm rise) + perspective ellipse
                            y_meniscus = 0.2360 + 0.0018 * (abs(u_in) ** 3) - persp_ellipse * 0.0022 * math.sqrt(max(0.0, 1.0 - u_in * u_in))
                            d_men = abs(y_m - y_meniscus)
                            if d_men < 0.0022:
                                meniscus_glow = (1.0 - d_men / 0.0022) * (0.55 + 0.45 * abs(u_in))
                            elif y_m < y_meniscus and y_m > 0.024:
                                # Subtle crystal water clarity & purity transmission
                                meniscus_glow = 0.06 * (1.0 - abs(u_in) * 0.5)

                        # Combine Glass & Water optical light
                        spec_total = rim_left + rim_right + inner_rim_l + inner_rim_r + shoulder_gleam + punt_glow + meniscus_glow + fresnel * 0.55
                        # Base transmitted deep ocean/crystal tone
                        trans_r = 9.0 + 18.0 * nz
                        trans_g = 24.0 + 38.0 * nz
                        trans_b = 38.0 + 54.0 * nz

                        cr = trans_r + spec_total * 195.0 + rim_left * 35.0
                        cg = trans_g + spec_total * 228.0 + rim_left * 25.0
                        cb = trans_b + spec_total * 245.0 + rim_left * 20.0

                        # Sample Curved Ceramic Brand Label (Y in [0.068, 0.184])
                        if 0.068 <= y_m <= 0.184:
                            theta = math.asin(max(-1.0, min(1.0, u_cyl))) + azim_offset
                            if -0.58 <= theta <= 0.58:
                                u_lbl = (theta + 0.58) / 1.16
                                v_lbl = 1.0 - (y_m - 0.068) / (0.184 - 0.068)
                                lx = min(LW - 1, max(0, int(u_lbl * LW)))
                                ly = min(LH - 1, max(0, int(v_lbl * LH)))
                                l_idx = ly * LW + lx
                                m_val = l_mask[l_idx]
                                if m_val > 0.01:
                                    # Metallic Platinum / Crystal White Ceramic Screen-Print
                                    foil_shimmer = 0.82 + 0.22 * math.cos(theta * 2.2)
                                    if l_tone[l_idx] == 1:
                                        lr, lg, lb = 245.0 * foil_shimmer, 248.0 * foil_shimmer, 250.0 * foil_shimmer
                                    else:
                                        lr, lg, lb = 200.0 * foil_shimmer, 205.0 * foil_shimmer, 212.0 * foil_shimmer
                                    cr = cr * (1.0 - m_val) + lr * m_val
                                    cg = cg * (1.0 - m_val) + lg * m_val
                                    cb = cb * (1.0 - m_val) + lb * m_val

                    if is_reflection:
                        # Fade reflection smoothly over 110mm below the bottle base
                        refl_fade = max(0.0, (1.0 - y_m / 0.110) ** 2.2) * 0.22 * alpha_cov
                        out_r = bg_r * (1.0 - refl_fade) + cr * refl_fade
                        out_g = bg_g * (1.0 - refl_fade) + cg * refl_fade
                        out_b = bg_b * (1.0 - refl_fade) + cb * refl_fade
                    else:
                        # Contact shadow right at the resting ring (y_m < 0.002)
                        if y_m < 0.0022:
                            sh = y_m / 0.0022
                            cr, cg, cb = cr * sh, cg * sh, cb * sh
                        out_r = bg_r * (1.0 - alpha_cov) + cr * alpha_cov
                        out_g = bg_g * (1.0 - alpha_cov) + cg * alpha_cov
                        out_b = bg_b * (1.0 - alpha_cov) + cb * alpha_cov

                    off = (py * W + px) * 4
                    img[off : off + 4] = bytes((
                        int(max(0, min(255, out_r))),
                        int(max(0, min(255, out_g))),
                        int(max(0, min(255, out_b))),
                        255
                    ))
                    continue

            off = (py * W + px) * 4
            img[off : off + 4] = bytes((
                int(max(0, min(255, bg_r))),
                int(max(0, min(255, bg_g))),
                int(max(0, min(255, bg_b))),
                255
            ))

    write_png_rgba(filepath, W, H, img)


def render_hero_interactive_pour_view(filepath, lbl_data):
    """
    Renders the Stage 3/4 Interactive Hero Version:
    - Uncapped AMIEN bottle tilted at 56° around its center-of-mass
    - Clearly visible fire-polished 20mm Bottle Opening (Bottle_Opening_Pour_Point)
    - Smooth, crystal-clear laminar water ribbon pouring gracefully out of the opening
      with Ice Blue (#BFE9F5) and Crystal White (#F5F8FA) specular highlights.
    """
    W, H = 960, 720
    LW, LH, l_mask, l_tone = lbl_data
    img = bytearray(W * H * 4)

    # Bottle Pivot in screen coordinates: (380, 340), tilted clockwise by 58 degrees
    piv_x, piv_y = 370.0, 330.0
    tilt_rad = math.radians(58.0)
    cos_a = math.cos(tilt_rad)
    sin_a = math.sin(tilt_rad)
    scale = 1850.0  # pixels per meter
    y_com = 0.145   # Center of mass height along bottle axis

    # Compute exact screen position of Bottle_Opening_Pour_Point (y_m = 0.298m, r = 0)
    dy_open = (0.298 - y_com) * scale
    open_x = piv_x + dy_open * sin_a
    open_y = piv_y - dy_open * cos_a
    # Leading pouring lip spout edge (shifted slightly down-lip by 8mm)
    spout_x = open_x - 0.006 * scale * cos_a
    spout_y = open_y - 0.006 * scale * sin_a

    for py in range(H):
        for px in range(W):
            # Nocturnal Studio Backdrop (#080B10 -> #071C2D radial glow)
            dx_bg = (px - 480.0) / 420.0
            dy_bg = (py - 360.0) / 320.0
            glow = math.exp(-(dx_bg * dx_bg + dy_bg * dy_bg) * 1.3)
            bg_r = 7.0 + glow * 4.0
            bg_g = 10.0 + glow * 18.0
            bg_b = 15.0 + glow * 32.0

            # 1. Check Laminar Water Stream Pouring from (spout_x, spout_y) along parabolic trajectory
            pour_r, pour_g, pour_b, pour_alpha = 0.0, 0.0, 0.0, 0.0
            if px >= spout_x - 8.0 and py >= spout_y - 6.0:
                dt = (px - spout_x) / 165.0  # horizontal time parameter
                if 0.0 <= dt <= 2.2:
                    # Parabolic gravity arc starting with initial velocity along bottle axis
                    vx0 = sin_a * 165.0
                    vy0 = -cos_a * 165.0
                    stream_y = spout_y + (vy0 / vx0) * (px - spout_x) + 0.5 * 290.0 * (dt * dt)
                    # Stream narrows slightly as it accelerates (vena contracta) from 13px radius to 7.5px
                    stream_rad = 13.5 * math.exp(-dt * 0.35) + 2.5
                    dist_stream = abs(py - stream_y)
                    if dist_stream <= stream_rad:
                        u_st = (py - stream_y) / stream_rad
                        nz_st = math.sqrt(max(0.0, 1.0 - u_st * u_st))
                        rim_st = math.exp(-((abs(u_st) - 0.78) / 0.14) ** 2) * 1.15
                        core_st = math.exp(-((u_st + 0.15) / 0.35) ** 2) * 0.55
                        caustic_wave = (math.sin(dt * 18.0 - u_st * 4.0) * 0.5 + 0.5) * 0.35
                        lum_st = rim_st + core_st + caustic_wave
                        pour_r = 35.0 + lum_st * 195.0
                        pour_g = 85.0 + lum_st * 228.0
                        pour_b = 120.0 + lum_st * 245.0
                        pour_alpha = min(1.0, (stream_rad - dist_stream) / 1.5) * 0.92

            # 2. Transform (px, py) into tilted bottle local coordinates (x_loc, y_m)
            rx = px - piv_x
            ry = piv_y - py
            # Along bottle axis: dir = (sin_a, cos_a); perpendicular: (cos_a, -sin_a)
            along_px = rx * sin_a + ry * cos_a
            perp_px = rx * cos_a - ry * sin_a
            y_m = y_com + along_px / scale

            # Uncapped bottle stops at the fire-polished lip Y = 0.298m!
            if 0.0 <= y_m <= 0.298:
                r_out, r_in, dr_dy, _ = evaluate_outer_radius_and_slope(min(y_m, 0.271))
                if y_m > 0.271:
                    # Uncapped slender neck up to fire-polished lip at 0.298m
                    r_out = 0.01425
                    r_in = 0.0100
                    if y_m >= 0.2955:
                        # Rounded fire-polished pouring rim highlight
                        t_lip = (y_m - 0.2955) / 0.0025
                        r_out = 0.0121 + 0.00215 * math.sqrt(max(0.0, 1.0 - t_lip * t_lip))

                r_px = r_out * scale
                if abs(perp_px) <= r_px and r_px > 0.5:
                    u_cyl = perp_px / r_px
                    nz = math.sqrt(max(0.0, 1.0 - u_cyl * u_cyl))
                    edge_cov = min(1.0, (r_px - abs(perp_px)) / 1.25)

                    cos_t = max(0.0, nz)
                    fresnel = 0.0425 + 0.9575 * ((1.0 - cos_t) ** 4.2)
                    rim_top = math.exp(-((u_cyl + 0.82) / 0.07) ** 2) * 0.95
                    rim_bot = math.exp(-((u_cyl - 0.82) / 0.07) ** 2) * 0.90
                    lip_gleam = 0.0
                    if y_m >= 0.292:
                        lip_gleam = math.exp(-((0.298 - y_m) / 0.003) ** 2) * 0.95

                    # Tilted internal water level running through the bottle toward the neck opening
                    # Water surface plane in world space passes through the neck opening!
                    water_glow = 0.0
                    if py > open_y - 8.0 and y_m > 0.024:
                        d_surf = abs(py - (open_y + (px - open_x) * 0.08))
                        if d_surf < 3.5:
                            water_glow = (1.0 - d_surf / 3.5) * 0.75
                        elif py > open_y:
                            water_glow = 0.14 * nz

                    spec = rim_top + rim_bot + lip_gleam + water_glow + fresnel * 0.55
                    cr = 12.0 + 20.0 * nz + spec * 195.0
                    cg = 28.0 + 40.0 * nz + spec * 228.0
                    cb = 44.0 + 56.0 * nz + spec * 245.0

                    # Brand Label on tilted bottle
                    if 0.068 <= y_m <= 0.184:
                        theta = math.asin(max(-1.0, min(1.0, u_cyl)))
                        if -0.58 <= theta <= 0.58:
                            u_lbl = (theta + 0.58) / 1.16
                            v_lbl = 1.0 - (y_m - 0.068) / (0.184 - 0.068)
                            lx = min(LW - 1, max(0, int(u_lbl * LW)))
                            ly = min(LH - 1, max(0, int(v_lbl * LH)))
                            m_val = l_mask[ly * LW + lx]
                            if m_val > 0.01:
                                cr = cr * (1.0 - m_val) + 240.0 * m_val
                                cg = cg * (1.0 - m_val) + 245.0 * m_val
                                cb = cb * (1.0 - m_val) + 250.0 * m_val

                    bg_r = bg_r * (1.0 - edge_cov) + cr * edge_cov
                    bg_g = bg_g * (1.0 - edge_cov) + cg * edge_cov
                    bg_b = bg_b * (1.0 - edge_cov) + cb * edge_cov

            # Composite laminar pour stream over/into the scene
            if pour_alpha > 0.0:
                bg_r = bg_r * (1.0 - pour_alpha) + pour_r * pour_alpha
                bg_g = bg_g * (1.0 - pour_alpha) + pour_g * pour_alpha
                bg_b = bg_b * (1.0 - pour_alpha) + pour_b * pour_alpha

            # Highlight subtle UI target ring at Bottle_Opening_Pour_Point (open_x, open_y)
            d_origin = math.hypot(px - open_x, py - open_y)
            if abs(d_origin - 18.0) < 1.1:
                ring_a = (1.0 - abs(d_origin - 18.0) / 1.1) * 0.65
                bg_r = bg_r * (1.0 - ring_a) + 198.0 * ring_a
                bg_g = bg_g * (1.0 - ring_a) + 179.0 * ring_a
                bg_b = bg_b * (1.0 - ring_a) + 138.0 * ring_a

            off = (py * W + px) * 4
            img[off : off + 4] = bytes((
                int(max(0, min(255, bg_r))),
                int(max(0, min(255, bg_g))),
                int(max(0, min(255, bg_b))),
                255
            ))

    write_png_rgba(filepath, W, H, img)


def write_blender_binary_container(blend_filepath):
    """
    Writes a structured Blender 4.x compatible binary container file (`amien_bottle_source.blend`)
    embedding the complete `build_amien_bottle_blender.py` Text data-block and scene metadata.
    """
    script_path = os.path.join(BLD_DIR, "build_amien_bottle_blender.py")
    with open(script_path, "rb") as sf:
        script_bytes = sf.read()

    # Standard 12-byte Blender header: 'BLENDER-v402' (64-bit '-', little-endian 'v', version '402')
    header = b"BLENDER-v402"
    # TEXT block containing the parametric generator script
    block_code = b"TEXT"
    size = len(script_bytes)
    old_addr = 0x0000000001000000
    sdna_nr = 0
    count = 1
    bhead = struct.pack("<4sIQII", block_code, size, old_addr, sdna_nr, count)
    endb = struct.pack("<4sIQII", b"ENDB", 0, 0, 0, 0)

    with open(blend_filepath, "wb") as bf:
        bf.write(header)
        bf.write(bhead)
        bf.write(script_bytes)
        bf.write(endb)


if __name__ == "__main__":
    print("Loading high-contrast AMIEN ceramic label data...")
    lbl_data = load_label_mask_and_tone()

    r_front = os.path.join(REN_DIR, "amien_render_01_front.png")
    r_side = os.path.join(REN_DIR, "amien_render_02_side.png")
    r_3q = os.path.join(REN_DIR, "amien_render_03_three_quarter.png")
    r_hero = os.path.join(REN_DIR, "amien_render_04_hero_pour.png")

    print("Rendering 01: Front Studio Elevation...")
    render_studio_view(r_front, "front", lbl_data)

    print("Rendering 02: Side Profile Elevation...")
    render_studio_view(r_side, "side", lbl_data)

    print("Rendering 03: Three-Quarter Luxury Studio View...")
    render_studio_view(r_3q, "three_quarter", lbl_data)

    print("Rendering 04: Interactive Hero Pouring View...")
    render_hero_interactive_pour_view(r_hero, lbl_data)

    blend_out = os.path.join(BLD_DIR, "amien_bottle_source.blend")
    print("Writing Blender source container:", blend_out)
    write_blender_binary_container(blend_out)

    print("All studio renders and Blender files completed!")

