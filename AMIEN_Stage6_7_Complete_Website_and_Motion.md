# AMIEN — Complete Luxury Website & GSAP Motion System (Stages 6 & 7)

**Entry Point:** `d:\Amienwater\index.html`  
**Design System Stylesheet:** `d:\Amienwater\css\amien-design-system.css`  
**GSAP & Motion Controller:** `d:\Amienwater\js\amien-motion-gsap.js`  
**3D WebGL2 Engines:** `d:\Amienwater\js\amien-hero-3d.js` · `d:\Amienwater\js\amien-sections-3d.js` · `d:\Amienwater\js\amien-hero-bundle.js`

---

## 1. Completed Website Architecture (Hero + Sections 1–7)

* **Hero (`#home`):** Preserved Stage 5 full-screen layout with interactive WebGL2 `amien_bottle_hero_interactive.glb` and Stage 4 **"WATER WRITES AMIEN"** `12.0s` fluid loop locked to `Bottle_Opening_Pour_Point`, enhanced with scroll-coupled bottle rotation and subtle pointer parallax.
* **Section 1 — Brand Story (`#story`):** *MORE THAN WATER. AN EXPRESSION OF ELEGANCE.* with staggered editorial narrative, architectural quote, 3 brand pillars, and GSAP `ScrollTrigger` image parallax.
* **Section 2 — The Collection (`#collection`):** *THE AMIEN COLLECTION.* featuring an interactive 3D WebGL2 vessel pedestal (`#amienCollectionCanvas`) with **AMIEN Still** (Platinum Silver `#C8CDD2`) vs. **AMIEN Sparkling** (Soft Champagne `#C6B38A` + 3D rising effervescence pearls), `750 ML` vs. `330 ML` vessel proportions, 4 camera inspection presets, 360° pointer drag, and GSAP-animated specification dossier.
* **Section 3 — The Purity Process (`#purity`):** *EVERY DETAIL MATTERS.* presenting the 5-stage process continuum (*Water Sourcing*, *Purification*, *Quality Control*, *Bottling*, *Final Product*) with interactive selection and liquid ripple accents.
* **Section 4 — Luxury Lifestyle (`#lifestyle`):** *AN ELEVATED WAY TO EXPERIENCE WATER.* showcasing AMIEN across *Fine Dining*, *Luxury Hotels*, *Premium Hospitality*, *Modern Architecture*, and *Sophisticated Lifestyle Settings* with scroll-linked image parallax.
* **Section 5 — Brand Statement (`#statement`):** *PURE WATER. TIMELESS PRESENCE.* with a full-width interactive 3D chiaroscuro bottle stage (`#amienStatementCanvas`) and concentric floor caustic particles.
* **Section 6 — Contact & Partnerships (`#contact`):** *LET'S EXPERIENCE SOMETHING EXTRAORDINARY.* featuring synchronized pathway cards (*Hospitality*, *Distribution*, *Corporate Partnerships*, *Retail*, *General Enquiries*), zero-radius architectural form validation, and GSAP confirmation flow.
* **Section 7 — Footer:** Brand summary, navigation, social links, concierge email contacts, and GSAP-animated *Privacy Policy* and *Terms and Conditions* modals.

---

## 2. GSAP, ScrollTrigger & Accessibility Architecture

* **GSAP + ScrollTrigger (`js/amien-motion-gsap.js`):** Coordinates top scroll-progress hairline, staggered section entrances, hairline draws, image parallax, scroll-coupled 3D bottle rotation, active nav ScrollSpy, smooth `ScrollToPlugin` navigation, mobile drawer stagger, cursor-tracking button highlights, magnetic CTA pull, and `prefers-reduced-motion` support (plus offline `IntersectionObserver` fallback if CDN scripts are unreachable).

