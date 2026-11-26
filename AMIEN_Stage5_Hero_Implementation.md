# AMIEN — Stage 5: Immersive 3D Website Hero Section Implementation

**Document Classification:** Stage 05 — Production Frontend, UI/UX & 3D WebGL2 Hero Architecture  
**Entry Point:** `d:\Amienwater\index.html`  
**Design System Stylesheet:** `d:\Amienwater\css\amien-design-system.css`  
**3D WebGL2 & GLB Engine:** `d:\Amienwater\js\amien-hero-3d.js` · `d:\Amienwater\js\amien-glb-loader.js` · `d:\Amienwater\js\amien-hero-bundle.js`

---

## 1. Visual Architecture & Full-Viewport Hero Layout

* **Full-Viewport Stage (`100vw × 100dvh`):** Anchored in the approved Stage 2 **Midnight Black (`#080B10`)** and **Deep Ocean Blue (`#071C2D`)** radial chiaroscuro stage (`radial-gradient(ellipse 68% 64% at 67% 46%, rgba(7, 28, 45, 0.92) 0%, rgba(8, 11, 16, 0.96) 66%, #05070A 100%)`), framed by subtle `1px` architectural guide hairlines (`rgba(200, 205, 210, 0.05)`).
* **Left Editorial Zone (Columns 1–5 on Desktop):**
  * **Eyebrow:** `THE AMIEN EXPERIENCE`
  * **Headline:** `PURE ELEGANCE.` / `PERFECTED BY NATURE.`
  * **Supporting Copy:** *“Discover a refined expression of purity. AMIEN brings an extraordinary perspective to the simple experience of drinking water.”*
  * **Primary CTA:** `EXPLORE AMIEN`
  * **Secondary CTA:** `DISCOVER OUR STORY`
* **Centre-Right 3D Stage (Columns 6–12 on Desktop):**
  * Positions the interactive 3D **AMIEN** bottle (`amien_bottle_hero_interactive.glb`) and the 3D volumetric **"WATER WRITES AMIEN"** fluid simulation (`amien_liquid_typography_3d.glb`) prominently in the centre-right of the viewport.

---

## 2. Minimalist Luxury Navigation Bar

* **Logo:** Bespoke inline SVG **AMIEN** wordmark (*The Crystalline Apex* with concave meniscus crossbar on `A` and suspended central vertex on `M`).
* **Links:** `Home`, `Our Story`, `Collection`, `Our Purity`, `Contact`.
* **Action:** Subtle `DISCOVER` button with pulsing Ice Blue (`#BFE9F5`) indicator dot + responsive mobile drawer.

---

## 3. Real-Time 3D Environment & Signature Fluid Animation Connection

1. **Stage 3 Bottle Asset (`assets/3d/models/amien_bottle_hero_interactive.glb`):**
   * Renders `AMIEN_Glass_Vessel` (`IOR = 1.52`), `AMIEN_Internal_Water` (`IOR = 1.333`), `AMIEN_Silver_Cap`, and `AMIEN_Brand_Label` (using embedded `amien_label_basecolor.png`).
2. **Stage 4 Liquid Typography Asset (`assets/3d/models/amien_liquid_typography_3d.glb`):**
   * Renders `Liquid_Stream_Pour`, `Liquid_Letter_A..N`, `Liquid_Stream_Return`, and `Liquid_Satellite_Droplets` with custom GLSL capillary wave and surface-tension meniscus shaders.
3. **Live 3D World-Space Mouth Tracking (`Bottle_Opening_Pour_Point`):**
   * Dynamically transforms `Bottle_Opening_Pour_Point` (`[0.0, 0.2980, 0.0]`) through the active `bottleModelMatrix` on every frame so the pouring water stream and returning water stream stay physically locked to the moving bottle opening during both the `0° → 58°` pour tilt and interactive user rotation.

