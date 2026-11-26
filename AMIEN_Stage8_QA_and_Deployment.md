# AMIEN — Final Production Optimization, QA Report & Deployment Guide (Stage 8)

**Live Local Preview:** `http://localhost:8080`  
**Production Entry Point:** `d:\Amienwater\index.html`  
**Deployment Configuration:** `d:\Amienwater\vercel.json` · `d:\Amienwater\robots.txt` · `d:\Amienwater\sitemap.xml` · `d:\Amienwater\package.json`

---

## 1. Key Stage 8 Optimizations & Fixes

1. **Responsive 3D Framing & Mobile Optimization:**
   * Updated [amien-hero-3d.js](file:///d:/Amienwater/js/amien-hero-3d.js) with aspect-aware FOV distance calculation across desktop (`1024px–2560px+`) and mobile (`360px–1023px`), repositioning the 3D bottle + `"WATER WRITES AMIEN"` liquid typography into the upper half of mobile portrait screens above the editorial text.
   * Adjusted [amien-sections-3d.js](file:///d:/Amienwater/js/amien-sections-3d.js) base camera distances (`0.64m` Collection / `0.68m` Statement) and capped mobile DPR (`1.5`) and particle count (`110`) for smooth performance.
   * Fixed tablet 2-column Lifestyle grid alignment, small-phone HUD flex wrapping (`min-width: 0; flex: 1`), `100%` / `overflow-x: clip` scrollbar prevention, and accessible `.skip-link` in [amien-design-system.css](file:///d:/Amienwater/css/amien-design-system.css).
2. **Asset & Bundle Performance:**
   * Removed eager `1.63 MB` `amien-glb-embedded.js` loading from [index.html](file:///d:/Amienwater/index.html); [amien-glb-loader.js](file:///d:/Amienwater/js/amien-glb-loader.js) now lazy-loads it only on `file://` or fetch failure, while preloading both `.glb` binaries in parallel.
   * Optimized `amien_bottle_hero_interactive.glb` (`587,140` → `508,640` bytes), `amien_liquid_typography_3d.glb` (`635,392` → `472,176` bytes), and 19 PNG textures/renders (`1,625,103` → `1,352,460` bytes lossless).
3. **Accessibility, SEO & Vercel Setup:**
   * Added keyboard `Enter`/`Space` support on Purity cards, modal/drawer focus restoration in [amien-motion-gsap.js](file:///d:/Amienwater/js/amien-motion-gsap.js), Open Graph / Twitter Card / JSON-LD metadata, SVG favicon, [robots.txt](file:///d:/Amienwater/robots.txt), [sitemap.xml](file:///d:/Amienwater/sitemap.xml), [vercel.json](file:///d:/Amienwater/vercel.json), and [package.json](file:///d:/Amienwater/package.json).

---

## 2. Setup & Deployment Commands

* **Local Hosting:** `python -m http.server 8080 --bind 127.0.0.1 --directory d:\Amienwater` → **http://localhost:8080**
* **Rebuild JS Bundle:** `python js/build_hero_bundle.py`
* **Vercel Production Deploy:** `vercel --prod` (static root `.`, preset `Other`)

