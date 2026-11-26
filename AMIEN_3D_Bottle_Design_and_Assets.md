# AMIEN — Official 3D Product Bottle, Packaging & Asset Engineering

**Document Classification:** Stage 03 — Industrial 3D Design, PBR Shader Specification & WebGL/GLTF Asset Manifest  
**Brand:** AMIEN  
**Vessel Edition:** `750 ML Table Edition — Still (Platinum Silver)`  
**Primary Tagline:** *PURE ELEGANCE. BEYOND EXPECTATION.*

---

## 1. Bottle Concept: *The Architectural Decanter Column*

To separate **AMIEN** from ordinary cylindrical or bulbous supermarket bottles, the vessel is engineered as an **architectural glass monolith** inspired by neoclassical columns, crystal spirits decanters, and contemporary gallery sculpture:

* **Reverse-Taper Monumental Stance:** Rather than narrowing as it rises, the main cylinder expands imperceptibly by `+2.0 mm` from the base (`Ø 74.0 mm`) to the high shoulder (`Ø 76.0 mm` at `202 mm` height). This subtle architectural entasis gives the bottle unmistakable authority and visual poise on a fine-dining table.
* **Optical Extra-Flint Glass (`IOR 1.52`):** Zero green iron-oxide tint. Light passes through the vessel with diamond-grade clarity, terminating at a massive **`24.0 mm` solid crystal punt (base)** with a sculpted `14.0 mm` concave parabolic dome that acts as an optical lens, projecting shimmering caustic webs onto the tabletop.
* **Flush Anodized Platinum-Silver Closure:** A precision-milled `30.0 mm` diameter × `38.0 mm` tall brushed platinum-silver closure (`#C8CDD2` / `#D4D9DE`) sits flush with the elongated neck profile, divided only by a `1.2 mm` recessed dark tamper-evident micro-groove and crowned with a `0.8 mm` diamond-cut top chamfer embossed with the **AMIEN Monogram Seal (`A`)**.

---

## 2. Product Geometry & Dimensional Architecture

Every component of the AMIEN 3D model is built to `1:1` real-world metric scale (`1 glTF unit = 1.0 meter`) with clean, quad-dominant revolution topology and analytical smooth vertex normals:

| Component Node Name | Height Range (`Y` Axis) | Outer / Inner Diameter | Wall / Feature Thickness | Architectural Details |
| :--- | :--- | :--- | :--- | :--- |
| **`AMIEN_Glass_Vessel`** | `0.000 m – 0.298 m` | `Ø 74.0 mm` (base) → `Ø 76.0 mm` (shoulder) | `3.8 mm` wall / `24.0 mm` base punt | Closed manifold solid with both outer and inner glass walls for real double-surface refraction. |
| **`Bottle_Opening_Pour_Point`** | **`Y = +0.2980 m`** | **Inner Bore: `Ø 20.0 mm`** (`r = 0.010 m`) / Outer Rim: `Ø 28.5 mm` | `2.125 mm` fire-polished torus lip | Dedicated 3D transform node at the exact mouth center `(0, 0.298, 0)` with child spout node `Pour_Lip_Spout_Edge` at `(0, 0.298, 0.011)`. |
| **`AMIEN_Internal_Water`** | `0.0242 m – 0.2378 m` | `Ø 66.1 mm` → `Ø 30.4 mm` at neck base | `750 ML` volume (`0.15 mm` dielectric inset) | Top liquid surface features a physically accurate **`+1.8 mm` concave capillary meniscus** where water meets the inner glass wall. |
| **`AMIEN_Silver_Cap`** | `0.2720 m – 0.3100 m` | `Ø 30.0 mm` (`r = 0.0150 m`) | `0.7 mm` wall + internal seal ceiling | Separate detachable node for unthreading/lifting animation; includes `0.8 mm` top chamfer and recessed groove at `Y = 0.280 m`. |
| **`AMIEN_Brand_Label`** | `0.0680 m – 0.1840 m` | `r = 0.03812 m` (`+0.12 mm` shell offset) | `76°` frontal arc (`-0.58` to `+0.58 rad`) | Conforms seamlessly to the tapered cylinder front face (`+Z`) with `[0..1]` non-distorted UVs. |

---

## 3. Physically Based Materials (PBR) & Texture System

The exported `.glb` and `.gltf` models implement official **glTF 2.0 PBR Extensions** (`KHR_materials_transmission`, `KHR_materials_ior`, `KHR_materials_volume`, `KHR_materials_clearcoat`, `KHR_materials_specular`) natively supported by **Three.js (`GLTFLoader` / `MeshPhysicalMaterial`)** and **React Three Fiber**:

| Material Name | Base Color (RGBA) | Metallic | Roughness | IOR | Transmission | Volume / Special Extensions |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`MAT_AMIEN_ExtraFlint_Glass`** | `[0.97, 0.99, 1.0, 1.0]` | `0.00` | `0.025` | **`1.520`** | **`0.965`** | `thicknessFactor: 0.024`, `attenuationDistance: 0.45`, `attenuationColor: #BFE9F5`, `clearcoatFactor: 0.40` |
| **`MAT_AMIEN_Crystal_Water`** | `[0.96, 0.99, 1.0, 1.0]` | `0.00` | `0.008` | **`1.333`** | **`0.992`** | `thicknessFactor: 0.068`, `attenuationDistance: 1.25`, `attenuationColor: #D9F5FC` |
| **`MAT_AMIEN_Brushed_Platinum_Cap`**| `[0.83, 0.85, 0.87, 1.0]` | **`0.96`** | `0.220` | `1.500` | `0.000` | Anisotropic brushed roughness map + embossed `A` monogram crown normal map + `clearcoatFactor: 0.35` |
| **`MAT_AMIEN_Platinum_Ceramic_Print`**| `amien_label_basecolor.png`| **`0.90`** | `0.180` | `1.500` | `0.000` | `alphaMode: BLEND`, `0.08 mm` raised ceramic screen-print normal map (`amien_label_normal.png`) |

---

## 4. Delivered 3D Files, Textures & Studio Renders (`d:\Amienwater\assets\3d\`)

* **Master High-Res PBR GLB Model:** `d:\Amienwater\assets\3d\models\amien_bottle_pbr.glb`
* **Interactive Website Hero GLB Model:** `d:\Amienwater\assets\3d\models\amien_bottle_hero_interactive.glb`
* **Inspectable glTF 2.0 + Binary Buffer:** `d:\Amienwater\assets\3d\models\amien_bottle.gltf` & `amien_bottle.bin`
* **Wavefront OBJ + MTL:** `d:\Amienwater\assets\3d\models\amien_bottle.obj` & `amien_bottle.mtl`
* **Editable Blender Source & Parametric Script:** `d:\Amienwater\assets\3d\blender\amien_bottle_source.blend` & `build_amien_bottle_blender.py`
* **PBR Texture Maps:**
  * `d:\Amienwater\assets\3d\textures\amien_label_basecolor.png`
  * `d:\Amienwater\assets\3d\textures\amien_label_metallic_roughness.png`
  * `d:\Amienwater\assets\3d\textures\amien_label_normal.png`
  * `d:\Amienwater\assets\3d\textures\amien_cap_brushed_roughness.png`
  * `d:\Amienwater\assets\3d\textures\amien_cap_top_normal.png`
  * `d:\Amienwater\assets\3d\textures\amien_studio_env_reflection.png`
* **Product Renders & CAD Blueprint:**
  * `d:\Amienwater\assets\3d\renders\amien_bottle_cad_blueprint.svg`
  * `d:\Amienwater\assets\3d\renders\amien_render_01_front.png`
  * `d:\Amienwater\assets\3d\renders\amien_render_02_side.png`
  * `d:\Amienwater\assets\3d\renders\amien_render_03_three_quarter.png`
  * `d:\Amienwater\assets\3d\renders\amien_render_04_hero_pour.png`

