#!/usr/bin/env python3
"""
AMIEN Stage 8 — Production Asset & GLB Optimizer
1. Applies lossless PNG adaptive scanline filtering (Paeth) + zlib level 9 compression
   to all textures and lifestyle/render PNGs (zero visual quality loss).
2. Recompiles web-optimized GLB models (`amien_bottle_hero_interactive.glb` &
   `amien_liquid_typography_3d.glb`) with tightened radial/tube segments for crisp 60fps mobile WebGL.
"""

import os
import struct
import zlib

from compile_amien_3d_assets import (
    TEX_DIR, MOD_DIR, REN_DIR,
    compile_gltf_and_glb, build_revolved_mesh
)
from compile_amien_liquid_animation_assets import (
    get_3d_liquid_typography_strokes, sweep_3d_liquid_tube,
    build_uv_sphere_droplets, get_satellite_droplet_specs,
    POUR_ORIGIN
)
from compile_amien_3d_assets import pack_mesh_buffers
import json


def read_png_rgba(filepath):
    """Reads an 8-bit RGBA PNG into (width, height, raw_rgba_bytes)."""
    with open(filepath, "rb") as f:
        data = f.read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", f"Invalid PNG: {filepath}"
    pos = 8
    width = height = 0
    idat_chunks = []
    while pos < len(data):
        length = struct.unpack(">I", data[pos:pos+4])[0]
        ctype = data[pos+4:pos+8]
        cdata = data[pos+8:pos+8+length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, _, _, _ = struct.unpack(">IIBBBBB", cdata)
            assert bit_depth == 8 and color_type == 6, f"Expected 8-bit RGBA PNG in {filepath}"
        elif ctype == b"IDAT":
            idat_chunks.append(cdata)
        elif ctype == b"IEND":
            break

    raw = zlib.decompress(b"".join(idat_chunks))
    stride = width * 4
    out = bytearray(width * height * 4)
    prev_row = bytearray(stride)

    def paeth(a, b, c):
        p = a + b - c
        pa = abs(p - a)
        pb = abs(p - b)
        pc = abs(p - c)
        if pa <= pb and pa <= pc:
            return a
        elif pb <= pc:
            return b
        return c

    in_idx = 0
    for y in range(height):
        filt = raw[in_idx]
        in_idx += 1
        row = bytearray(raw[in_idx:in_idx+stride])
        in_idx += stride
        if filt == 1:  # Sub
            for i in range(4, stride):
                row[i] = (row[i] + row[i - 4]) & 0xFF
        elif filt == 2:  # Up
            for i in range(stride):
                row[i] = (row[i] + prev_row[i]) & 0xFF
        elif filt == 3:  # Average
            for i in range(stride):
                a = row[i - 4] if i >= 4 else 0
                b = prev_row[i]
                row[i] = (row[i] + ((a + b) >> 1)) & 0xFF
        elif filt == 4:  # Paeth
            for i in range(stride):
                a = row[i - 4] if i >= 4 else 0
                b = prev_row[i]
                c = prev_row[i - 4] if i >= 4 else 0
                row[i] = (row[i] + paeth(a, b, c)) & 0xFF
        out[y * stride:(y + 1) * stride] = row
        prev_row = row

    return width, height, bytes(out)


def write_png_best_lossless(filepath, width, height, rgba_bytes):
    """Writes an 8-bit RGBA PNG picking the smaller of None(0) vs Paeth(4) scanline filtering + zlib level 9."""
    def make_chunk(chunk_type, data):
        chunk = struct.pack(">I", len(data)) + chunk_type + data
        crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
        return chunk + struct.pack(">I", crc)

    def paeth(a, b, c):
        p = a + b - c
        pa = abs(p - a)
        pb = abs(p - b)
        pc = abs(p - c)
        if pa <= pb and pa <= pc:
            return a
        elif pb <= pc:
            return b
        return c

    stride = width * 4
    raw_none = bytearray()
    raw_paeth = bytearray()
    prev_row = bytes(stride)

    for y in range(height):
        row = rgba_bytes[y * stride:(y + 1) * stride]
        raw_none.append(0)
        raw_none.extend(row)

        raw_paeth.append(4)
        for i in range(stride):
            a = row[i - 4] if i >= 4 else 0
            b = prev_row[i]
            c = prev_row[i - 4] if i >= 4 else 0
            raw_paeth.append((row[i] - paeth(a, b, c)) & 0xFF)
        prev_row = row

    c_none = zlib.compress(bytes(raw_none), level=9)
    c_paeth = zlib.compress(bytes(raw_paeth), level=9)
    compressed = c_none if len(c_none) <= len(c_paeth) else c_paeth

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png_data = (
        b"\x89PNG\r\n\x1a\n"
        + make_chunk(b"IHDR", ihdr)
        + make_chunk(b"IDAT", compressed)
        + make_chunk(b"IEND", b"")
    )
    with open(filepath, "wb") as f:
        f.write(png_data)


def optimize_all_pngs():
    total_before = 0
    total_after = 0
    for folder in (TEX_DIR, REN_DIR):
        for fn in sorted(os.listdir(folder)):
            if not fn.lower().endswith(".png"):
                continue
            fp = os.path.join(folder, fn)
            before = os.path.getsize(fp)
            w, h, rgba = read_png_rgba(fp)
            write_png_best_lossless(fp, w, h, rgba)
            after = os.path.getsize(fp)
            total_before += before
            total_after += after
            saved_pct = (1.0 - after / max(1, before)) * 100.0
            print(f"PNG {fn:40s}: {before:7,} -> {after:7,} bytes ({saved_pct:+.1f}%)")
    print(f"TOTAL PNG SIZE: {total_before:,} -> {total_after:,} bytes\n")


def recompile_optimized_web_glbs():
    tex_list = [
        ("AMIEN_Label_BaseColor", os.path.join(TEX_DIR, "amien_label_basecolor.png")),
        ("AMIEN_Label_MetallicRoughness", os.path.join(TEX_DIR, "amien_label_metallic_roughness.png")),
        ("AMIEN_Label_Normal", os.path.join(TEX_DIR, "amien_label_normal.png")),
        ("AMIEN_Cap_BrushedRoughness", os.path.join(TEX_DIR, "amien_cap_brushed_roughness.png")),
        ("AMIEN_Cap_TopNormal", os.path.join(TEX_DIR, "amien_cap_top_normal.png")),
    ]

    # Recompile Hero Interactive Bottle GLB with optimized 48 radial segments & compressed PNGs
    hero_path = compile_gltf_and_glb(tex_list, radial_seg=48, hero_mode=True)
    print(f"Optimized Hero Bottle GLB: {os.path.getsize(hero_path):,} bytes")

    # Recompile Liquid Typography GLB with clean 14 radial tube sides
    s_pour, l_A, l_M, l_I, l_E, l_N, s_ret = get_3d_liquid_typography_strokes()
    parts = [
        ("Liquid_Stream_Pour", sweep_3d_liquid_tube(s_pour, radial_sides=14)),
        ("Liquid_Letter_A", sweep_3d_liquid_tube(l_A, radial_sides=14)),
        ("Liquid_Letter_M", sweep_3d_liquid_tube(l_M, radial_sides=14)),
        ("Liquid_Letter_I", sweep_3d_liquid_tube(l_I, radial_sides=14)),
        ("Liquid_Letter_E", sweep_3d_liquid_tube(l_E, radial_sides=14)),
        ("Liquid_Letter_N", sweep_3d_liquid_tube(l_N, radial_sides=14)),
        ("Liquid_Stream_Return", sweep_3d_liquid_tube(s_ret, radial_sides=14)),
        ("Liquid_Satellite_Droplets", build_uv_sphere_droplets(get_satellite_droplet_specs(), rings=6, sectors=10)),
    ]
    meshes_input = [
        {"name": n + "_Mesh", "positions": p, "normals": nm, "uvs": uv, "indices": ix, "material": 0}
        for n, (p, nm, uv, ix) in parts
    ]
    bin_blob, buffer_views, accessors, mesh_defs = pack_mesh_buffers(meshes_input)
    materials = [{
        "name": "MAT_AMIEN_3D_Liquid_Typography",
        "pbrMetallicRoughness": {"baseColorFactor": [0.95, 0.99, 1.0, 1.0], "metallicFactor": 0.0, "roughnessFactor": 0.012},
        "alphaMode": "OPAQUE",
        "doubleSided": False,
        "extensions": {
            "KHR_materials_transmission": {"transmissionFactor": 0.985},
            "KHR_materials_ior": {"ior": 1.333},
            "KHR_materials_volume": {"thicknessFactor": 0.012, "attenuationDistance": 0.35, "attenuationColor": [0.749, 0.914, 0.961]},
            "KHR_materials_clearcoat": {"clearcoatFactor": 0.65, "clearcoatRoughnessFactor": 0.01},
            "KHR_materials_specular": {"specularFactor": 1.0, "specularColorFactor": [1.0, 1.0, 1.0]}
        }
    }]
    nodes = [{"name": "AMIEN_Liquid_Typography_Root", "children": list(range(1, len(parts) + 1)), "extras": {"concept": "WATER WRITES AMIEN", "loopDurationSeconds": 12.0, "pourOriginWorld": list(POUR_ORIGIN)}}]
    for i, (name, _) in enumerate(parts):
        nodes.append({"name": name, "mesh": i})
    gltf_dict = {
        "asset": {"version": "2.0", "generator": "AMIEN Stage 8 Optimized Fluid Compiler", "copyright": "AMIEN Luxury Bottled Water"},
        "extensionsUsed": ["KHR_materials_transmission", "KHR_materials_ior", "KHR_materials_volume", "KHR_materials_clearcoat", "KHR_materials_specular"],
        "scene": 0, "scenes": [{"name": "AMIEN_Water_Writes_Scene", "nodes": [0]}],
        "nodes": nodes, "meshes": mesh_defs, "materials": materials,
        "bufferViews": buffer_views, "accessors": accessors, "buffers": [{"byteLength": len(bin_blob)}]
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

    liq_path = os.path.join(MOD_DIR, "amien_liquid_typography_3d.glb")
    with open(liq_path, "wb") as f:
        f.write(glb_bytes)
    print(f"Optimized Liquid Typography GLB: {os.path.getsize(liq_path):,} bytes")


if __name__ == "__main__":
    optimize_all_pngs()
    recompile_optimized_web_glbs()

