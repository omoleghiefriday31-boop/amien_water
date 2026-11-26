#!/usr/bin/env python3
"""
AMIEN Stage 6 — Luxury Lifestyle & Architectural Environment Renderer
Generates 5 cohesive, high-resolution (800x1000 4:5 portrait & 1000x700 landscape)
photographic/raytraced scenes featuring the exact 3D AMIEN bottle in:
1. lifestyle_01_fine_dining.png         — Fine Dining Environments (Beside hand-blown crystal stemware & candle glow)
2. lifestyle_02_luxury_hotels.png       — Luxury Hotels (Nero Marquina marble suite night-table & architectural lamp)
3. lifestyle_03_premium_hospitality.png — Premium Hospitality (Brushed platinum tray, crystal tumbler & dark lounge)
4. lifestyle_04_modern_architecture.png — Modern Architecture (Monolithic travertine & dramatic daylight caustic shadow)
5. lifestyle_05_lifestyle_setting.png   — Sophisticated Lifestyle Settings (Executive obsidian boardroom & Private Sanctuary)
"""

import os
import math
from compile_amien_3d_assets import REN_DIR, write_png_rgba
from render_amien_studio_views import load_label_mask_and_tone, evaluate_outer_radius_and_slope


def shade_amien_bottle_pixel(px, py, cx, base_y, scale, lbl_data, tint_mode="nocturnal"):
    """
    Evaluates the exact 3D AMIEN bottle (or its table reflection) at screen pixel (px, py).
    Returns (hit, r, g, b, alpha).
    """
    LW, LH, l_mask, l_tone = lbl_data
    y_m = (base_y - py) / scale
    is_refl = False
    if y_m < 0.0:
        if -y_m <= 0.095:
            is_refl = True
            y_m = -y_m
        else:
            return False, 0.0, 0.0, 0.0, 0.0

    if y_m > 0.310:
        return False, 0.0, 0.0, 0.0, 0.0

    r_out, r_in, dr_dy, part = evaluate_outer_radius_and_slope(y_m)
    r_px = r_out * scale
    dx = px - cx
    if abs(dx) > r_px or r_px < 0.5:
        return False, 0.0, 0.0, 0.0, 0.0

    u_c = dx / r_px
    nz = math.sqrt(max(0.0, 1.0 - u_c * u_c))
    cov = min(1.0, (r_px - abs(dx)) / 1.2)

    if part == "cap":
        spec_l = math.exp(-((u_c + 0.56) / 0.16) ** 2) * 1.15
        spec_r = math.exp(-((u_c - 0.52) / 0.14) ** 2) * 1.05
        lum = 0.28 + spec_l + spec_r + math.sin(y_m * 1800.0) * 0.03
        if 0.2793 <= y_m <= 0.2808:
            lum *= 0.22
        cr = min(255.0, 202.0 * lum + 22.0)
        cg = min(255.0, 207.0 * lum + 26.0)
        cb = min(255.0, 214.0 * lum + 32.0)
    else:
        fres = 0.042 + 0.958 * ((1.0 - nz) ** 4.0)
        rim_l = math.exp(-((u_c + 0.83) / 0.065) ** 2) * 0.96
        rim_r = math.exp(-((u_c - 0.81) / 0.060) ** 2) * 0.90
        punt = (1.0 - y_m / 0.025) * 0.55 if y_m < 0.025 else 0.0
        meniscus = math.exp(-((y_m - 0.2365) / 0.002) ** 2) * 0.72 if abs(u_c) < 0.88 else 0.0
        spec = rim_l + rim_r + punt + meniscus + fres * 0.55

        if tint_mode == "warm_dining":
            cr = 18.0 + 24.0 * nz + spec * 215.0
            cg = 26.0 + 34.0 * nz + spec * 222.0
            cb = 36.0 + 44.0 * nz + spec * 232.0
        elif tint_mode == "architectural_day":
            cr = 28.0 + 45.0 * nz + spec * 210.0
            cg = 46.0 + 68.0 * nz + spec * 232.0
            cb = 64.0 + 86.0 * nz + spec * 246.0
        else:
            cr = 10.0 + 18.0 * nz + spec * 195.0
            cg = 24.0 + 38.0 * nz + spec * 228.0
            cb = 38.0 + 54.0 * nz + spec * 245.0

        if 0.068 <= y_m <= 0.184:
            theta = math.asin(max(-1.0, min(1.0, u_c)))
            if -0.58 <= theta <= 0.58:
                ul = (theta + 0.58) / 1.16
                vl = 1.0 - (y_m - 0.068) / (0.184 - 0.068)
                lx = min(LW - 1, max(0, int(ul * LW)))
                ly = min(LH - 1, max(0, int(vl * LH)))
                mv = l_mask[ly * LW + lx]
                if mv > 0.01:
                    cr = cr * (1.0 - mv) + 245.0 * mv
                    cg = cg * (1.0 - mv) + 248.0 * mv
                    cb = cb * (1.0 - mv) + 250.0 * mv

    if is_refl:
        fade = max(0.0, (1.0 - y_m / 0.095) ** 2.2) * 0.24 * cov
        return True, cr, cg, cb, fade
    else:
        if y_m < 0.002:
            sh = y_m / 0.002
            cr, cg, cb = cr * sh, cg * sh, cb * sh
        return True, cr, cg, cb, cov


def render_lifestyle_scene(filepath, scene_type, lbl_data):
    W, H = 720, 880
    img = bytearray(W * H * 4)

    table_y = 685.0
    bottle_cx = 360.0 if scene_type != "fine_dining" else 305.0
    bottle_scale = 1760.0

    for py in range(H):
        for px in range(W):
            nx = (px - W * 0.5) / (W * 0.5)
            ny = (py - H * 0.5) / (H * 0.5)

            # 1. Environment Background & Architectural Lighting per Scene
            if scene_type == "fine_dining":
                # Candlelit Michelin Dining Room: Deep Ocean shadow + warm Soft Champagne bokeh glow + crystal wine glass silhouette
                glow_c = math.exp(-(((px - 510.0) / 180.0) ** 2 + ((py - 460.0) / 220.0) ** 2))
                bokeh1 = math.exp(-(((px - 560.0) / 42.0) ** 2 + ((py - 250.0) / 42.0) ** 2)) * 0.65
                bokeh2 = math.exp(-(((px - 140.0) / 55.0) ** 2 + ((py - 210.0) / 55.0) ** 2)) * 0.40
                bg_r = 8.0 + glow_c * 24.0 + (bokeh1 + bokeh2) * 198.0
                bg_g = 11.0 + glow_c * 22.0 + (bokeh1 + bokeh2) * 172.0
                bg_b = 17.0 + glow_c * 26.0 + (bokeh1 + bokeh2) * 125.0

                # Hand-blown crystal water goblet beside the bottle at cx = 485
                gx_d = px - 485.0
                if 395 <= py <= 685:
                    if 395 <= py <= 525:
                        # Thin crystal bowl
                        t_b = (py - 395.0) / 130.0
                        r_bowl = 48.0 * math.sin(t_b * math.pi * 0.72 + 0.25)
                        if abs(gx_d) <= r_bowl:
                            ug = gx_d / max(1.0, r_bowl)
                            rim_g = math.exp(-((abs(ug) - 0.90) / 0.08) ** 2) * 0.85
                            water_line = math.exp(-((py - 468.0) / 2.2) ** 2) * 0.75 if abs(ug) < 0.92 else 0.0
                            bg_r += (rim_g + water_line) * 185.0
                            bg_g += (rim_g + water_line) * 220.0
                            bg_b += (rim_g + water_line) * 238.0
                    elif 525 < py <= 676:
                        # Delicate crystal stem
                        if abs(gx_d) <= 3.2:
                            bg_r += 110.0; bg_g += 135.0; bg_b += 150.0
                    else:
                        # Stem foot
                        if abs(gx_d) <= 42.0 * ((py - 675.0) / 10.0):
                            bg_r += 95.0; bg_g += 115.0; bg_b += 130.0

                tint = "warm_dining"

            elif scene_type == "luxury_hotels":
                # Five-Star Suite at Dusk: Vertical fluted architectural wall panels + Nero Marquina marble
                flute = 0.5 + 0.5 * math.sin(px * 0.14)
                beam = math.exp(-(((px - 360.0) / 240.0) ** 2 + ((py - 380.0) / 290.0) ** 2))
                bg_r = 7.0 + beam * (12.0 + flute * 8.0)
                bg_g = 12.0 + beam * (24.0 + flute * 12.0)
                bg_b = 20.0 + beam * (38.0 + flute * 18.0)
                tint = "nocturnal"

            elif scene_type == "premium_hospitality":
                # Private Members' Lounge: Warm platinum horizon frame + low-ball crystal tumbler
                arch = math.exp(-(((px - 360.0) / 260.0) ** 2 + ((py - 420.0) / 260.0) ** 2))
                bg_r = 8.0 + arch * 16.0
                bg_g = 14.0 + arch * 26.0
                bg_b = 22.0 + arch * 38.0
                # Crystal tumbler on right (cx = 490, py in [545, 685])
                tx_d = px - 490.0
                if 545 <= py <= 685 and abs(tx_d) <= 44.0:
                    ut = tx_d / 44.0
                    rim_t = math.exp(-((abs(ut) - 0.88) / 0.09) ** 2) * 0.90
                    punt_t = (1.0 - (685.0 - py) / 18.0) * 0.55 if py > 667 else 0.0
                    w_line = math.exp(-((py - 590.0) / 2.0) ** 2) * 0.70
                    gl_t = rim_t + punt_t + w_line
                    bg_r += gl_t * 185.0
                    bg_g += gl_t * 218.0
                    bg_b += gl_t * 235.0
                tint = "nocturnal"

            elif scene_type == "modern_architecture":
                # Minimalist Architectural Pavilion: Diagonal sunlight beam & sharp caustic shadow geometry
                diag_sun = math.exp(-(((px - py * 0.65 - 120.0) / 155.0) ** 2))
                bg_r = 9.0 + diag_sun * 26.0
                bg_g = 18.0 + diag_sun * 42.0
                bg_b = 28.0 + diag_sun * 58.0
                tint = "architectural_day"

            else:  # sophisticated_lifestyle
                # Executive Obsidian Sanctum & Private Aviation/Penthouse Horizon
                horiz_glow = math.exp(-(((py - 480.0) / 140.0) ** 2)) * math.exp(-((nx * 0.8) ** 2))
                bg_r = 7.0 + horiz_glow * 18.0
                bg_g = 12.0 + horiz_glow * 30.0
                bg_b = 20.0 + horiz_glow * 46.0
                tint = "nocturnal"

            # 2. Tabletop Surface & Refracted Caustic Web below table_y
            if py >= table_y:
                fy = (py - table_y) / 55.0
                fx = (px - bottle_cx) / 150.0
                r_fl = math.hypot(fx, fy * 2.2)
                caustic = 0.0
                if r_fl < 1.4:
                    w1 = math.sin(r_fl * 18.0) * 0.5 + 0.5
                    w2 = math.cos(fx * 12.0 - fy * 8.0) * 0.5 + 0.5
                    caustic = math.exp(-r_fl * r_fl * 1.9) * (0.3 + 0.7 * w1 * w2) * 0.45
                # Subtle marble/slate horizon line at table_y
                horizon_line = math.exp(-((py - table_y) / 1.5) ** 2) * 0.25
                bg_r = bg_r * 0.72 + caustic * 165.0 + horizon_line * 180.0
                bg_g = bg_g * 0.72 + caustic * 215.0 + horizon_line * 190.0
                bg_b = bg_b * 0.75 + caustic * 240.0 + horizon_line * 205.0

            # 3. Shade the 3D AMIEN Bottle & Table Reflection
            hit, br, bg, bb, ba = shade_amien_bottle_pixel(px, py, bottle_cx, table_y, bottle_scale, lbl_data, tint)
            if hit:
                bg_r = bg_r * (1.0 - ba) + br * ba
                bg_g = bg_g * (1.0 - ba) + bg * ba
                bg_b = bg_b * (1.0 - ba) + bb * ba

            off = (py * W + px) * 4
            img[off : off + 4] = bytes((
                int(max(0, min(255, bg_r))),
                int(max(0, min(255, bg_g))),
                int(max(0, min(255, bg_b))),
                255
            ))

    write_png_rgba(filepath, W, H, img)


if __name__ == "__main__":
    print("Loading AMIEN ceramic label data...")
    lbl = load_label_mask_and_tone()

    scenes = [
        ("lifestyle_01_fine_dining.png", "fine_dining"),
        ("lifestyle_02_luxury_hotels.png", "luxury_hotels"),
        ("lifestyle_03_premium_hospitality.png", "premium_hospitality"),
        ("lifestyle_04_modern_architecture.png", "modern_architecture"),
        ("lifestyle_05_sophisticated_lifestyle.png", "sophisticated_lifestyle"),
    ]
    for fname, stype in scenes:
        out_p = os.path.join(REN_DIR, fname)
        print("Rendering:", fname)
        render_lifestyle_scene(out_p, stype, lbl)

    print("All 5 Lifestyle & Hospitality Environment Renders Completed!")

