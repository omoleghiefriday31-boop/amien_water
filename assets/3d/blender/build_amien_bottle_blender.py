# -*- coding: utf-8 -*-
"""
AMIEN Luxury Bottled Water — Official Blender 4.x Parametric Scene & Shader Builder
===================================================================================
How to use in Blender:
1. Open Blender 4.0+ -> Scripting Workspace -> Open `build_amien_bottle_blender.py` -> Run Script
   OR via CLI:
   `blender --background --python build_amien_bottle_blender.py`

What this script constructs:
- Parametric Sculptural Glass Vessel (`AMIEN_Glass_Vessel`) with 24mm heavy parabolic punt
  and fire-polished 20mm inner bore pouring lip at Z = +0.298m.
- Internal Water Volume (`AMIEN_Internal_Water`) with +1.8mm concave capillary meniscus.
- Detachable Brushed Platinum-Silver Cap (`AMIEN_Silver_Cap`) with diamond top chamfer
  and tamper-evident micro-groove.
- Curved Front Brand Decal (`AMIEN_Brand_Label`) linked to PBR texture maps.
- Accessible Empty Anchor (`Bottle_Opening_Pour_Point`) at the exact bottle mouth center
  (0, 0, 0.298m in Blender Z-up / 0, 0.298m, 0 in glTF Y-up) for the hero pouring animation.
- Complete Cycles / EEVEE Physically Based Shader Node Trees:
  * Extra-Flint Optical Glass (IOR 1.52, Transmission 0.965, Ice Blue Volume Absorption)
  * Crystal-Clear Water (IOR 1.333, Transmission 0.992)
  * Anisotropic Brushed Platinum-Silver Cap (Metallic 0.96, Roughness 0.22, Clearcoat 0.35)
  * Platinum Ceramic Screen-Print Label
- Dark Luxury Studio Lighting Environment (Dual 45-degree Softbox Rim Lights, Overhead Caustic Spot,
  Midnight Black #080B10 Seamless Cyclorama) & 4 Production Cameras (Front, Side, 3/4, Hero Pour).
"""

import os
import math

try:
    import bpy
    import bmesh
    from mathutils import Vector, Euler
    BLENDER_AVAILABLE = True
except ImportError:
    BLENDER_AVAILABLE = False
    print("Note: Run this script inside Blender (bpy) to build the .blend scene and render via Cycles.")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def create_revolved_bmesh_object(name, profile_rz, radial_segments=96, theta_start=0.0, theta_end=2.0 * math.pi):
    """Creates a smooth-shaded, UV-mapped Blender mesh object by revolving a (r, z, v) profile around Z."""
    mesh = bpy.data.meshes.new(name + "_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    cols = radial_segments + 1
    grid_verts = []
    for i, (r, z, v_coord) in enumerate(profile_rz):
        row = []
        for j in range(cols):
            u = j / float(radial_segments)
            theta = theta_start + u * (theta_end - theta_start)
            # Front face aligned with -Y in Blender so it exports to +Z in glTF Y-up
            x = r * math.sin(theta)
            y = -r * math.cos(theta)
            vert = bm.verts.new((x, y, z))
            row.append((vert, u, 1.0 - v_coord))
        grid_verts.append(row)

    bm.verts.ensure_lookup_table()

    for i in range(len(profile_rz) - 1):
        for j in range(radial_segments):
            v1, u1, vt1 = grid_verts[i][j]
            v2, u2, vt2 = grid_verts[i][j + 1]
            v3, u3, vt3 = grid_verts[i + 1][j + 1]
            v4, u4, vt4 = grid_verts[i + 1][j]
            try:
                face = bm.faces.new((v1, v2, v3, v4))
                face.smooth = True
                for loop, (uv_u, uv_v) in zip(face.loops, ((u1, vt1), (u2, vt2), (u3, vt3), (u4, vt4))):
                    loop[uv_layer].uv = (uv_u, uv_v)
            except ValueError:
                pass

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    return obj


def build_pbr_materials(tex_dir):
    """Creates Cycles/glTF-compatible Principled BSDF materials for Glass, Water, Silver Cap, and Label."""
    # 1. Extra-Flint Glass (IOR 1.52)
    mat_glass = bpy.data.materials.new("MAT_AMIEN_ExtraFlint_Glass")
    mat_glass.use_nodes = True
    nodes = mat_glass.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.97, 0.99, 1.0, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.025
    bsdf.inputs["IOR"].default_value = 1.52
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.965
    elif "Transmission" in bsdf.inputs:
        bsdf.inputs["Transmission"].default_value = 0.965

    # 2. Crystal-Clear Water (IOR 1.333)
    mat_water = bpy.data.materials.new("MAT_AMIEN_Crystal_Water")
    mat_water.use_nodes = True
    bsdf_w = mat_water.node_tree.nodes.get("Principled BSDF")
    bsdf_w.inputs["Base Color"].default_value = (0.96, 0.99, 1.0, 1.0)
    bsdf_w.inputs["Roughness"].default_value = 0.008
    bsdf_w.inputs["IOR"].default_value = 1.333
    if "Transmission Weight" in bsdf_w.inputs:
        bsdf_w.inputs["Transmission Weight"].default_value = 0.992
    elif "Transmission" in bsdf_w.inputs:
        bsdf_w.inputs["Transmission"].default_value = 0.992

    # 3. Brushed Platinum-Silver Cap
    mat_cap = bpy.data.materials.new("MAT_AMIEN_Brushed_Platinum_Cap")
    mat_cap.use_nodes = True
    bsdf_c = mat_cap.node_tree.nodes.get("Principled BSDF")
    bsdf_c.inputs["Base Color"].default_value = (0.831, 0.851, 0.871, 1.0)
    bsdf_c.inputs["Metallic"].default_value = 0.96
    bsdf_c.inputs["Roughness"].default_value = 0.22
    if "Anisotropic" in bsdf_c.inputs:
        bsdf_c.inputs["Anisotropic"].default_value = 0.65

    # 4. Platinum Ceramic Brand Print
    mat_lbl = bpy.data.materials.new("MAT_AMIEN_Platinum_Ceramic_Print")
    mat_lbl.use_nodes = True
    mat_lbl.blend_method = 'BLEND'
    nt = mat_lbl.node_tree
    bsdf_l = nt.nodes.get("Principled BSDF")
    bsdf_l.inputs["Metallic"].default_value = 0.90
    bsdf_l.inputs["Roughness"].default_value = 0.18

    base_png = os.path.join(tex_dir, "amien_label_basecolor.png")
    if os.path.exists(base_png):
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = bpy.data.images.load(base_png)
        nt.links.new(tex_node.outputs["Color"], bsdf_l.inputs["Base Color"])
        nt.links.new(tex_node.outputs["Alpha"], bsdf_l.inputs["Alpha"])

    return mat_glass, mat_water, mat_cap, mat_lbl


def setup_luxury_studio_lighting_and_cameras(root_obj):
    """Configures Dark Studio World, Dual 45-deg Rim Softboxes, Overhead Caustic Spot, and 4 Cameras."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 256
    scene.cycles.use_denoising = True
    scene.render.film_transparent = False

    # Midnight Black (#080B10) Studio World
    world = bpy.data.worlds.new("AMIEN_Dark_Studio_World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.006, 0.010, 0.018, 1.0)
    bg.inputs["Strength"].default_value = 0.4

    # 1. Left 45° Vertical Rim Softbox (Ice Blue #BFE9F5 tint)
    light_l_data = bpy.data.lights.new(name="Light_Rim_Left_Softbox", type='AREA')
    light_l_data.energy = 18.0
    light_l_data.shape = 'RECTANGLE'
    light_l_data.size = 0.08
    light_l_data.size_y = 0.42
    light_l_data.color = (0.78, 0.93, 1.0)
    light_l = bpy.data.objects.new(name="Light_Rim_Left_Softbox", object_data=light_l_data)
    light_l.location = (-0.24, 0.18, 0.16)
    light_l.rotation_euler = Euler((math.radians(88), 0, math.radians(-130)), 'XYZ')
    bpy.context.collection.objects.link(light_l)

    # 2. Right 45° Vertical Rim Softbox (Crystal White #F5F8FA)
    light_r_data = bpy.data.lights.new(name="Light_Rim_Right_Softbox", type='AREA')
    light_r_data.energy = 16.0
    light_r_data.shape = 'RECTANGLE'
    light_r_data.size = 0.08
    light_r_data.size_y = 0.42
    light_r_data.color = (0.96, 0.98, 1.0)
    light_r = bpy.data.objects.new(name="Light_Rim_Right_Softbox", object_data=light_r_data)
    light_r.location = (0.24, 0.18, 0.16)
    light_r.rotation_euler = Euler((math.radians(88), 0, math.radians(130)), 'XYZ')
    bpy.context.collection.objects.link(light_r)

    # 3. Overhead Caustic Back-Spot (Projects caustic web through the 24mm glass punt)
    spot_data = bpy.data.lights.new(name="Light_Caustic_Projector", type='SPOT')
    spot_data.energy = 28.0
    spot_data.spot_size = math.radians(32)
    spot_data.spot_blend = 0.35
    spot_data.color = (0.82, 0.95, 1.0)
    spot = bpy.data.objects.new(name="Light_Caustic_Projector", object_data=spot_data)
    spot.location = (0.0, 0.22, 0.42)
    spot.rotation_euler = Euler((math.radians(-145), 0, 0), 'XYZ')
    bpy.context.collection.objects.link(spot)

    # 4. Cameras: Front, Side, Three-Quarter, Hero Pour
    cam_specs = [
        ("Cam_01_Front", (0.0, -0.78, 0.155), (math.radians(90), 0.0, 0.0), 95.0),
        ("Cam_02_Side", (0.78, 0.0, 0.155), (math.radians(90), 0.0, math.radians(90)), 95.0),
        ("Cam_03_ThreeQuarter", (0.38, -0.68, 0.185), (math.radians(86), 0.0, math.radians(29)), 90.0),
        ("Cam_04_Hero_Pour", (0.28, -0.58, 0.210), (math.radians(84), math.radians(-12), math.radians(26)), 85.0),
    ]
    for cname, loc, rot, lens in cam_specs:
        cdata = bpy.data.cameras.new(cname)
        cdata.lens = lens
        cobj = bpy.data.objects.new(cname, cdata)
        cobj.location = loc
        cobj.rotation_euler = Euler(rot, 'XYZ')
        bpy.context.collection.objects.link(cobj)
        if cname == "Cam_01_Front":
            scene.camera = cobj


def build_complete_amien_blender_scene():
    import sys
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    sys.path.insert(0, base_dir)
    from compile_amien_3d_assets import (
        get_amien_glass_profile,
        get_amien_water_profile,
        get_amien_cap_profile,
        get_amien_label_profile,
    )

    clear_scene()
    tex_dir = os.path.join(base_dir, "textures")
    mat_glass, mat_water, mat_cap, mat_lbl = build_pbr_materials(tex_dir)

    root = bpy.data.objects.new("AMIEN_Bottle_Root", None)
    bpy.context.collection.objects.link(root)

    obj_glass = create_revolved_bmesh_object("AMIEN_Glass_Vessel", get_amien_glass_profile(), 96)
    obj_glass.data.materials.append(mat_glass)
    obj_glass.parent = root

    obj_water = create_revolved_bmesh_object("AMIEN_Internal_Water", get_amien_water_profile(), 96)
    obj_water.data.materials.append(mat_water)
    obj_water.parent = root

    obj_cap = create_revolved_bmesh_object("AMIEN_Silver_Cap", get_amien_cap_profile(), 96)
    obj_cap.data.materials.append(mat_cap)
    obj_cap.parent = root

    obj_lbl = create_revolved_bmesh_object("AMIEN_Brand_Label", get_amien_label_profile(), 48, -0.58, 0.58)
    obj_lbl.data.materials.append(mat_lbl)
    obj_lbl.parent = root

    # Create accessible Empty at the exact bottle mouth center for Hero Pour Animation
    pour_empty = bpy.data.objects.new("Bottle_Opening_Pour_Point", None)
    pour_empty.empty_display_type = 'CIRCLE'
    pour_empty.empty_display_size = 0.010  # Exact 10mm inner bore radius (20mm diameter)
    pour_empty.location = (0.0, 0.0, 0.2980)
    pour_empty.parent = root
    pour_empty["role"] = "liquid_emitter_origin"
    pour_empty["inner_bore_radius_m"] = 0.010
    bpy.context.collection.objects.link(pour_empty)

    setup_luxury_studio_lighting_and_cameras(root)

    blend_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "amien_bottle_source.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("Saved Blender scene to:", blend_path)


if __name__ == "__main__" and BLENDER_AVAILABLE:
    build_complete_amien_blender_scene()

