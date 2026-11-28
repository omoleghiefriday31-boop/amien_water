#!/usr/bin/env python3
r"""
Builds:
1. `d:\Amienwater\js\amien-glb-embedded.js` — Embedded base64 GLB buffers for `amien_bottle_hero_interactive.glb`
   and `amien_liquid_typography_3d.glb`
2. `d:\Amienwater\js\amien-hero-bundle.js` — Universal browser bundle (compatible with both HTTP servers and file://)
   including Hero 3D, Interactive Section 3D Stages, and Stage 7 GSAP + ScrollTrigger Motion Engine.
"""

import os
import re
import base64

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS_DIR = os.path.join(ROOT, "js")

bottle_glb_path = os.path.join(ROOT, "assets", "3d", "models", "amien_bottle_hero_interactive.glb")
liquid_glb_path = os.path.join(ROOT, "assets", "3d", "models", "amien_liquid_typography_3d.glb")

with open(bottle_glb_path, "rb") as f:
    bottle_b64 = base64.b64encode(f.read()).decode("ascii")

with open(liquid_glb_path, "rb") as f:
    liquid_b64 = base64.b64encode(f.read()).decode("ascii")

embedded_js_path = os.path.join(JS_DIR, "amien-glb-embedded.js")
with open(embedded_js_path, "w", encoding="utf-8") as f:
    f.write("// Auto-generated binary GLB cache for zero-CORS file:// and instant offline loading\n")
    f.write(f'window.__AMIEN_BOTTLE_GLB_B64__ = "{bottle_b64}";\n')
    f.write(f'window.__AMIEN_LIQUID_GLB_B64__ = "{liquid_b64}";\n')


def strip_esm(code):
    code = re.sub(r"^\s*import\s+[\s\S]*?from\s+['\"].*?['\"];?\s*$", "", code, flags=re.MULTILINE)
    code = re.sub(r"^\s*export\s+(const|function|async\s+function|class)\s+", r"\1 ", code, flags=re.MULTILINE)
    return code


sources = [
    os.path.join(ROOT, "assets", "animation", "amien_water_writes_engine.js"),
    os.path.join(JS_DIR, "amien-glb-loader.js"),
    os.path.join(JS_DIR, "amien-hero-3d.js"),
    os.path.join(JS_DIR, "amien-sections-3d.js"),
    os.path.join(JS_DIR, "amien-motion-gsap.js"),
]

parts = []
for src in sources:
    with open(src, "r", encoding="utf-8") as f:
        parts.append(f"// --- Source: {os.path.basename(src)} ---\n" + strip_esm(f.read()))

exports_global = """
window.AMIENHero3DExperience = AMIENHero3DExperience;
window.AMIENInteractiveBottleStage = AMIENInteractiveBottleStage;
window.evaluateWaterWritesTimeline = evaluateWaterWritesTimeline;
window.initAMIENExperience = initAMIENExperience;
"""

bundle_path = os.path.join(JS_DIR, "amien-hero-bundle.js")
with open(bundle_path, "w", encoding="utf-8") as f:
    f.write("(function() {\n'use strict';\n\n")
    f.write("\n\n".join(parts))
    f.write("\n\n" + exports_global + "\n})();\n")

print("Generated amien-hero-bundle.js successfully.")
