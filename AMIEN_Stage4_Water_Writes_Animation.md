# AMIEN — Stage 4: "WATER WRITES AMIEN" 3D Fluid Simulation & Cinematic Motion System

**Document Classification:** Stage 04 — 3D Fluid Simulation, Volumetric Liquid Typography & WebGL/Three.js Motion Architecture  
**Central Creative Concept:** ***WATER WRITES AMIEN***  
**Master Loop Duration:** `12.00 Seconds` (`720 Frames @ 60fps` — Mathematically Seamless `C1`-Continuous Loop)

---

## 1. Water Pouring Simulation & Fluid Physics

1. **Exact Spout Attachment (`Bottle_Opening_Pour_Point`):**
   * The liquid emitter locks directly onto the Stage 3 bottle’s `Bottle_Opening_Pour_Point` transform node (`[0.0, 0.2980, 0.0]` in bottle space; `Ø 20.0 mm` inner bore).
   * When the bottle reaches its `58.0°` heroic pour tilt around its center-of-mass pivot `(-0.250m, +0.165m, 0.000m)`, the world-space pour origin sits at **`(-0.1202m, +0.2461m, 0.0000m)`**.
2. **Hydrodynamic Vena Contracta & Surface Tension:**
   * As the stream exits the `20.0 mm` fire-polished lip, the cross-sectional radius narrows smoothly from `8.2 mm` to `5.2 mm` (*vena contracta* gravitational acceleration) along a 3D `C2`-continuous Catmull-Rom spline.
   * **Rayleigh-Plateau Capillary Undulations:** The 3D tube radius is modulated by a multi-harmonic surface wave (`1.0 + 0.08 * sin(u * 28.0 - uTime * 7.2)`) plus a **`+24%` bulbous surface-tension meniscus head** at the advancing front of every liquid ribbon.
3. **Satellite Micro-Droplets (`Liquid_Satellite_Droplets`):**
   * `48` individual 3D spherical and teardrop surface-tension pearls detach organically along high-curvature inflections of the pouring stream and hover in slow-motion poise around the liquid wordmark.

---

## 2. 3D Volumetric Liquid Typography (`A M I E N`)

Every letter of **AMIEN** in `d:\Amienwater\assets\3d\models\amien_liquid_typography_3d.glb` is engineered as **3D swept variable-radius tubular liquid geometry** (`18` radial sides per tube, `1.12×` elliptical depth in `Z`) with `TEXCOORD_0.x` (`u_flow` in `[0..1]`) encoding stroke progression:

* **`Liquid_Letter_A`:** Slender ascending left water ribbon (`r = 3.0 mm`), beaded apex droplet (`r = 4.2 mm`), weighted descending right liquid column (`r = 5.8 mm`), and the **concave meniscus liquid bridge** (`r = 2.8 mm`).
* **`Liquid_Letter_M`:** Splayed `86°` outer legs and the **suspended central liquid vertex** hovering `12.0 mm` above the baseline.
* **`Liquid_Letter_I`:** Vertical column of water (`r = 5.4 mm`) with upper and lower capillary meniscus flares (`r = 6.2 mm`).
* **`Liquid_Letter_E`:** Primary vertical water spine feeding three delicate horizontal liquid ribbons (`r = 2.8 mm – 3.6 mm`) terminating in rounded surface-tension beads.
* **`Liquid_Letter_N`:** Two slender vertical water stems bridged by a commanding diagonal liquid stream (`r = 5.8 mm`).

---

## 3. Master 12.0-Second Animation Choreography & Timing

| Phase | Time Window | Duration | Bottle & Cap Action | 3D Liquid & Typography Action |
| :--- | :--- | :--- | :--- | :--- |
| **A. Bottle Reveal** | `0.0s – 2.0s` | **2.0s** | Sculptural AMIEN bottle emerges from `#080B10` chiaroscuro shadow; brushed silver cap unthreads (`180°`) and levitates smoothly upward/aside (`0.8s–2.0s`). | Internal water volume (`AMIEN_Internal_Water`) shimmers calmly at upright equilibrium. |
| **B. Bottle Tilt** | `2.0s – 3.5s` | **1.5s** | Uncapped bottle tilts gracefully from `0.0°` to `58.0°` around its center of mass using `cubic-bezier(0.16, 1, 0.3, 1)`. | Internal water meniscus tilts dynamically toward the `Ø 20mm` fire-polished pouring lip (`Pour_Lip_Spout_Edge`). |
| **C. Water Pouring** | `3.5s – 5.5s` | **2.0s** | Bottle holds poised at `58.0°` with a gentle `±1.8°` breathing float. | `Liquid_Stream_Pour` emerges from `Bottle_Opening_Pour_Point`, arching downward and sweeping into the base of letter `A` (`3.5s–4.8s`) as `A` and `M` begin to form. |
| **D–E. AMIEN Liquid Formation & Hold** | `5.5s – 8.5s` | **3.0s** | Bottle shifts subtly from `58.0°` to `52.0°`, framing the floating liquid wordmark from the left. | Staggered 3D liquid inflation completes **A → M → I → E → N** (`4.4s–7.4s`); full 3D liquid **AMIEN** wordmark hovers in luminous clarity (`7.4s–8.5s`) with 48 orbiting micro-droplets and traveling capillary waves. |
| **F–H. Water Return** | `8.5s – 10.5s` | **2.0s** | Bottle tilts back slightly (`52.0° → 32.0°`) to align the mouth rim with the incoming return arc. | Letters `A → M → I → E → N` dissolve progressively from tail to head (`uTail: 0 → 1`, `8.5s–9.85s`), feeding into the overarching `Liquid_Stream_Return` spline that funnels directly back into `Bottle_Opening_Pour_Point` (`8.6s–10.48s`). |
| **I–J. Bottle Reset & Loop** | `10.5s – 12.0s`| **1.5s** | Final droplet enters the bottle mouth (`10.48s`); bottle glides back to `0.0°` upright vertical poise (`10.5s–11.6s`) while the silver cap descends and reseats (`10.8s–11.85s`). | Internal water meniscus settles back to horizontal stillness. State at `t = 12.00s` is `100%` identical to `t = 0.00s`. |

---

## 4. Delivered Stage 4 Assets (`d:\Amienwater\assets\`)

* **3D Volumetric Liquid Typography GLB:** `d:\Amienwater\assets\3d\models\amien_liquid_typography_3d.glb`
* **Custom GLSL Shaders & 12.0s Timeline Engine:** `d:\Amienwater\assets\animation\amien_water_writes_engine.js`
* **Standalone Interactive 60fps Preview Harness:** `d:\Amienwater\assets\animation\preview_water_writes_amien.html`
* **Blender 4.x Mantaflow FLIP Simulation Script:** `d:\Amienwater\assets\3d\blender\build_amien_mantaflow_simulation.py`
* **Sequence Storyboard Renders & Timeline Blueprint:**
  * `d:\Amienwater\assets\3d\renders\amien_animation_timeline_blueprint.svg`
  * `d:\Amienwater\assets\3d\renders\amien_anim_01_pour_emergence.png`
  * `d:\Amienwater\assets\3d\renders\amien_anim_02_liquid_forming.png`
  * `d:\Amienwater\assets\3d\renders\amien_anim_03_liquid_wordmark.png`
  * `d:\Amienwater\assets\3d\renders\amien_anim_04_water_return.png`

