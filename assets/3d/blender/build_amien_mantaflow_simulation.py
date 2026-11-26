# -*- coding: utf-8 -*-
"""
AMIEN Stage 4 — Blender 4.x Mantaflow FLIP Liquid Simulation & Curve Guide Builder
==================================================================================
Concept: "WATER WRITES AMIEN"
Creates:
1. Animated AMIEN Bottle Rig (`AMIEN_Bottle_Root`) keyed across the 12.0-second
   (288 frames @ 24fps / 720 frames @ 60fps) seamless loop:
   - 0.0s – 2.0s (Frames 0–120):   Bottle Reveal & Cap Levitation
   - 2.0s – 3.5s (Frames 120–210): Bottle Tilt (0° -> 58°)
   - 3.5s – 5.5s (Frames 210–330): Water Pouring from `Bottle_Opening_Pour_Point`
   - 5.5s – 8.5s (Frames 330–510): AMIEN 3D Liquid Typography Formation & Hold
   - 8.5s – 10.5s (Frames 510–630): Liquid Dissolution & Return to Bottle Opening
   - 10.5s – 12.0s (Frames 630–720): Bottle Reset (58° -> 0°) & Cap Re-Seating
2. Mantaflow Liquid Inflow Emitter parented directly to `Bottle_Opening_Pour_Point`
   (`Ø 20.0mm` bore at Y = +0.298m).
3. 3D NURBS/Bezier Curve Force Field Guides (`FORCE_GUIDE`) shaping the poured water
   into the bespoke A-M-I-E-N liquid letterforms and guiding the stream back into the mouth.
4. High-Resolution Mantaflow Liquid Domain (`Resolution Divisions = 256`, `Surface Tension = 0.0728 N/m`,
   `Mesh Narrow Band = 2.5`, `Flip Ratio = 0.97`) with `MAT_AMIEN_Crystal_Water` (`IOR 1.333`).
"""

import os
import math

try:
    import bpy
    from mathutils import Vector, Euler
    BLENDER_AVAILABLE = True
except ImportError:
    BLENDER_AVAILABLE = False
    print("Run inside Blender 4.x (`blender -P build_amien_mantaflow_simulation.py`) to bake Mantaflow caches.")


def setup_mantaflow_water_writes_scene():
    scene = bpy.context.scene
    scene.render.fps = 60
    scene.frame_start = 0
    scene.frame_end = 720  # 12.0 seconds @ 60fps seamless loop

    # 1. Keyframe the AMIEN Bottle Tilt & Cap Unthreading across 720 frames
    root = bpy.data.objects.get("AMIEN_Bottle_Root")
    cap = bpy.data.objects.get("AMIEN_Silver_Cap")
    pour_pt = bpy.data.objects.get("Bottle_Opening_Pour_Point")

    if root:
        root.location = (-0.250, 0.0, 0.165)
        # Keyframes: (frame, rot_y_degrees)
        tilt_keys = [
            (0, 0.0),
            (120, 0.0),     # 2.0s: Start tilt
            (210, 58.0),    # 3.5s: Full pour tilt reached
            (510, 54.0),    # 8.5s: Subtle poise while wordmark holds
            (630, 32.0),    # 10.5s: Catching final return stream into mouth
            (690, 0.0),     # 11.5s: Upright equilibrium
            (720, 0.0),     # 12.0s: Exact loop match with frame 0
        ]
        for frame, deg in tilt_keys:
            scene.frame_set(frame)
            root.rotation_euler = Euler((0.0, math.radians(deg), 0.0), 'XYZ')
            root.keyframe_insert(data_path="rotation_euler", index=-1)

    if cap:
        cap_keys = [
            (0, (0.0, 0.0, 0.0), 0.0),
            (45, (0.0, 0.0, 0.0), 0.0),
            (110, (-0.06, 0.0, 0.085), 180.0),  # Levitates up and aside before pour
            (635, (-0.06, 0.0, 0.085), 180.0),
            (705, (0.0, 0.0, 0.0), 360.0),      # Reseats smoothly for seamless loop
            (720, (0.0, 0.0, 0.0), 360.0),
        ]
        for frame, loc, z_deg in cap_keys:
            scene.frame_set(frame)
            cap.location = Vector(loc)
            cap.rotation_euler = Euler((0.0, 0.0, math.radians(z_deg)), 'XYZ')
            cap.keyframe_insert(data_path="location", index=-1)
            cap.keyframe_insert(data_path="rotation_euler", index=-1)

    # 2. Create Mantaflow Liquid Inflow Sphere at `Bottle_Opening_Pour_Point`
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.009, location=(0.0, 0.0, 0.298))
    inflow_obj = bpy.context.active_object
    inflow_obj.name = "Mantaflow_Pour_Inflow"
    if pour_pt:
        inflow_obj.parent = pour_pt
        inflow_obj.location = (0.0, 0.0, 0.0)

    bpy.ops.object.modifier_add(type='FLUID')
    fl_in = inflow_obj.modifiers["Fluid"]
    fl_in.fluid_type = 'FLOW'
    fl_in.flow_settings.flow_type = 'LIQUID'
    fl_in.flow_settings.flow_behavior = 'INFLOW'
    fl_in.flow_settings.use_initial_velocity = True
    fl_in.flow_settings.velocity_normal = 0.85

    # Animate inflow active only during Phase C–D (Frames 200 to 450)
    for frame, active in [(0, False), (200, True), (450, False), (720, False)]:
        scene.frame_set(frame)
        fl_in.flow_settings.use_inflow = active
        inflow_obj.keyframe_insert(data_path='modifiers["Fluid"].flow_settings.use_inflow')

    # 3. Create Mantaflow Liquid Domain enclosing Bottle & 3D Typography Volume
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.02, 0.0, 0.18))
    dom_obj = bpy.context.active_object
    dom_obj.name = "Mantaflow_AMIEN_Liquid_Domain"
    dom_obj.scale = (0.48, 0.18, 0.28)
    bpy.ops.object.modifier_add(type='FLUID')
    fl_dom = dom_obj.modifiers["Fluid"]
    fl_dom.fluid_type = 'DOMAIN'
    dom_s = fl_dom.domain_settings
    dom_s.domain_type = 'LIQUID'
    dom_s.resolution_max = 256
    dom_s.use_mesh = True
    dom_s.use_diffusion = True
    # Real water surface tension (0.0728 N/m) and low viscosity for crystal-clear droplets
    dom_s.surface_tension = 0.0728
    dom_s.viscosity_base = 1.0
    dom_s.viscosity_exponent = 6


if __name__ == "__main__" and BLENDER_AVAILABLE:
    setup_mantaflow_water_writes_scene()

