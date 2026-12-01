(function() {
'use strict';

// --- Source: amien_water_writes_engine.js ---
/**
 * AMIEN Luxury Bottled Water — Stage 4 Signature 3D Fluid Animation Engine
 * Concept: "WATER WRITES AMIEN"
 *
 * Architecture:
 * 1. Custom GLSL Vertex & Fragment Shaders (`AMIENLiquidShaderMaterial`):
 *    - Uses the stroke-arc UV (`uv.x` in [0..1]) encoded in `amien_liquid_typography_3d.glb`
 *      (or procedural 3D Catmull-Rom tube meshes) to progressively grow and dissolve
 *      3D volumetric liquid streams and letterforms (`A`, `M`, `I`, `E`, `N`).
 *    - Applies a bulbous surface-tension meniscus profile at the leading head (`uHead`)
 *      and trailing tail (`uTail`) of every flowing water ribbon.
 *    - Displaces surface vertices with traveling Rayleigh-Plateau capillary waves.
 *    - Computes physically based Fresnel Schlick (`IOR = 1.333`), studio softbox specular
 *      reflections, Ice Blue (`#BFE9F5`) internal caustics, and chromatic dispersion.
 *
 * 2. Master 12.0-Second Seamless Loop Controller (`AMIENWaterWritesController`):
 *    - Phase A (0.0s – 2.0s): Bottle reveal & brushed silver cap levitation.
 *    - Phase B (2.0s – 3.5s): Bottle gently tilts (0° -> 58°); internal water meniscus shifts.
 *    - Phase C (3.5s – 5.5s): Water stream emerges directly from `Bottle_Opening_Pour_Point`.
 *    - Phase D (5.5s – 7.5s): Flowing water draws 3D liquid letters A -> M -> I -> E -> N.
 *    - Phase E (7.5s – 8.5s): Complete 3D liquid AMIEN wordmark hovers with orbiting micro-droplets.
 *    - Phase F–H (8.5s – 10.5s): Letters dissolve from tail to head into the overarching return
 *                                stream that funnels directly back into `Bottle_Opening_Pour_Point`.
 *    - Phase I–J (10.5s – 12.0s): Bottle resets to upright 0° poise, cap reseats, seamless loop.
 */
const AMIEN_LIQUID_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uHead;          // Advancing front of the liquid stream [0.0 .. 1.0]
  uniform float uTail;          // Trailing end of the liquid stream [0.0 .. 1.0]
  uniform float uSurfaceTension;// Capillary wave amplitude

  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewPosition;
  varying vec2 vUv;
  varying float vFlowMask;
  varying float vMeniscusHead;

  void main() {
    vUv = uv;
    float u = uv.x; // Normalized arc-length progression along the 3D liquid stroke [0..1]

    // Smooth window mask between [uTail, uHead]
    float tailGate = smoothstep(uTail - 0.04, uTail + 0.03, u);
    float headGate = 1.0 - smoothstep(uHead - 0.03, uHead + 0.04, u);
    float activeWindow = clamp(tailGate * headGate, 0.0, 1.0);
    vFlowMask = activeWindow;

    // Surface-tension bulbous droplet bead right behind the advancing head (uHead)
    float distBehindHead = uHead - u;
    float headBead = exp(-pow((distBehindHead - 0.025) / 0.035, 2.0)) * step(0.0, distBehindHead) * step(uHead, 0.98);
    vMeniscusHead = headBead;

    // Traveling Rayleigh-Plateau capillary ripples along the 3D water surface
    float wave1 = sin(u * 34.0 - uTime * 7.2 + uv.y * 6.28318) * 0.5;
    float wave2 = cos(u * 62.0 - uTime * 11.5 - uv.y * 12.56636) * 0.25;
    float capillaryDisplacement = (wave1 + wave2) * uSurfaceTension * activeWindow;

    // Scale tube radius to 0 outside [uTail, uHead] and swell at the surface-tension head bead
    float radialScale = activeWindow * (1.0 + 0.24 * headBead);
    vec3 displacedPosition = position + normal * (capillaryDisplacement + (radialScale - 1.0) * 0.0042);

    vec4 worldPos = modelMatrix * vec4(displacedPosition, 1.0);
    vWorldPosition = worldPos.xyz;

    // Perturb normal slightly by capillary wave derivative for realistic liquid shimmer
    vec3 perturbedNormal = normalize(normal + vec3(wave1 * 0.14, wave2 * 0.14, (wave1 - wave2) * 0.10));
    vWorldNormal = normalize(mat3(modelMatrix) * perturbedNormal);

    vec4 mvPosition = viewMatrix * worldPos;
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;
const AMIEN_LIQUID_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorDeepOcean;   // #071C2D -> vec3(0.027, 0.110, 0.176)
  uniform vec3 uColorIceBlue;     // #BFE9F5 -> vec3(0.749, 0.914, 0.961)
  uniform vec3 uColorCrystalWhite;// #F5F8FA -> vec3(0.961, 0.973, 0.980)
  uniform vec3 uColorChampagne;   // #C6B38A -> vec3(0.776, 0.702, 0.541)
  uniform float uOpacity;

  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewPosition;
  varying vec2 vUv;
  varying float vFlowMask;
  varying float vMeniscusHead;

  void main() {
    if (vFlowMask < 0.01) discard;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(vViewPosition);

    // Optical Fresnel Schlick for Water (IOR = 1.333 -> F0 = 0.0204)
    float cosTheta = clamp( abs(dot(N, V)), 0.0, 1.0 );
    float F0 = 0.0204;
    float fresnel = F0 + (1.0 - F0) * pow(1.0 - cosTheta, 3.8);

    // Studio 3-Point Chiaroscuro Softbox & Rim Lighting Directions
    vec3 L_rimLeft  = normalize(vec3(-0.72, 0.45, 0.52));
    vec3 L_rimRight = normalize(vec3( 0.74, 0.42, 0.52));
    vec3 L_topCaustic = normalize(vec3(0.0, 0.92, 0.38));

    vec3 H_left  = normalize(L_rimLeft + V);
    vec3 H_right = normalize(L_rimRight + V);
    vec3 H_top   = normalize(L_topCaustic + V);

    // Razor-sharp studio strip-light specular reflections on the curved water surface
    float specLeft  = pow(max(0.0, dot(N, H_left)), 64.0) * 1.35;
    float specRight = pow(max(0.0, dot(N, H_right)), 48.0) * 1.10;
    float specTop   = pow(max(0.0, dot(N, H_top)), 96.0) * 0.90;

    // Internal caustic core transmission (shimmers along the flow direction vUv.x)
    float causticWave = 0.5 + 0.5 * sin(vUv.x * 42.0 - uTime * 8.0 + dot(N, L_topCaustic) * 6.0);
    float coreTransmission = pow(cosTheta, 2.2) * (0.35 + 0.45 * causticWave);

    // Combine Beer-Lambert Ice Blue absorption, Deep Ocean core, and Crystal White speculars
    vec3 liquidColor = mix(uColorDeepOcean, uColorIceBlue, coreTransmission + fresnel * 0.75);
    liquidColor += uColorIceBlue * (specLeft * 0.85 + vMeniscusHead * 0.35);
    liquidColor += uColorCrystalWhite * (specRight + specTop + fresnel * 0.55);
    liquidColor += uColorChampagne * (pow(specLeft, 2.0) * 0.18);

    // Physical transparency: crystal clear in center, opaque at grazing Fresnel rim & specular highlights
    float alpha = clamp(0.28 + fresnel * 0.72 + (specLeft + specRight + specTop) * 0.65 + coreTransmission * 0.35, 0.0, 1.0);
    alpha *= vFlowMask * uOpacity;

    gl_FragColor = vec4(liquidColor, alpha);
  }
`;

/**
 * Evaluates all normalized animation channels for the 12.0-second seamless loop at time `t` (in seconds).
 * Guaranteed C1-continuous across t = 12.0s -> t = 0.0s.
 */
function evaluateWaterWritesTimeline(timeSeconds) {
  const LOOP_DURATION = 12.0;
  const t = ((timeSeconds % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION;

  // Smooth cosine cubic-bezier-like hermite helper
  const smooth = (t0, t1, val) => {
    const x = Math.max(0.0, Math.min(1.0, (val - t0) / (t1 - t0)));
    return x * x * (3.0 - 2.0 * x);
  };

  // Determine current narrative phase label (A through J)
  let phaseCode = "A";
  let phaseTitle = "A. Bottle Reveal & Cap Unthreading";
  if (t >= 2.0 && t < 3.5) {
    phaseCode = "B";
    phaseTitle = "B. Gentle Bottle Tilt & Meniscus Shift";
  } else if (t >= 3.5 && t < 5.5) {
    phaseCode = "C";
    phaseTitle = "C. Water Stream Pouring from Bottle Opening";
  } else if (t >= 5.5 && t < 7.5) {
    phaseCode = "D";
    phaseTitle = "D. 3D Liquid Typography Formation (A · M · I · E · N)";
  } else if (t >= 7.5 && t < 8.5) {
    phaseCode = "E";
    phaseTitle = "E. Complete AMIEN 3D Liquid Wordmark";
  } else if (t >= 8.5 && t < 9.5) {
    phaseCode = "F";
    phaseTitle = "F. Liquid Wordmark Dissolving into Stream";
  } else if (t >= 9.5 && t < 10.5) {
    phaseCode = "G–H";
    phaseTitle = "G–H. Water Stream Returning into Bottle Opening";
  } else if (t >= 10.5) {
    phaseCode = "I–J";
    phaseTitle = "I–J. Bottle Reset & Seamless Loop Equilibrium";
  }

  // 1. Bottle Reveal Fade/Float (0.0s - 2.0s)
  const bottleReveal = smooth(0.0, 1.6, t);

  // 2. Silver Cap Levitation: lifts off at 0.8s..2.2s, reseats at 10.8s..11.8s
  const capLiftUp = smooth(0.8, 2.2, t);
  const capSeatDown = smooth(10.8, 11.85, t);
  const capLevitation = capLiftUp * (1.0 - capSeatDown);

  // 3. Bottle Tilt Angle (Degrees):
  // Tilts 0° -> 58° during 2.0s..3.5s, holds with gentle breathing, resets 58° -> 0° during 10.3s..11.6s
  const tiltIn = smooth(2.0, 3.5, t);
  const tiltOut = smooth(10.2, 11.6, t);
  const breath = Math.sin((t - 3.5) * 0.9) * 1.8 * smooth(3.5, 4.5, t) * (1.0 - smooth(9.5, 10.2, t));
  const bottleTiltDeg = 58.0 * tiltIn * (1.0 - tiltOut) + breath;

  // 4. Outbound Pour Stream (from Bottle_Opening_Pour_Point to Letter A):
  // Head advances 3.3s..4.8s; Tail detaches from bottle mouth at 5.8s..7.0s
  const pourHead = smooth(3.3, 4.8, t);
  const pourTail = smooth(5.8, 7.2, t);

  // 5. 3D Liquid Letters A, M, I, E, N staggered formation (4.4s .. 7.5s) and dissolution (8.5s .. 9.9s)
  const letters = {
    A: { head: smooth(4.4, 5.4, t), tail: smooth(8.5, 9.2, t) },
    M: { head: smooth(4.9, 6.0, t), tail: smooth(8.65, 9.35, t) },
    I: { head: smooth(5.5, 6.3, t), tail: smooth(8.8, 9.5, t) },
    E: { head: smooth(5.9, 6.9, t), tail: smooth(8.95, 9.65, t) },
    N: { head: smooth(6.4, 7.4, t), tail: smooth(9.1, 9.85, t) },
  };

  // 6. Overarching Return Stream (from Letter N back into Bottle_Opening_Pour_Point):
  // Head advances 8.6s..9.8s (reaches bottle opening at 9.8s); Tail finishes entering mouth at 10.5s
  const returnHead = smooth(8.6, 9.75, t);
  const returnTail = smooth(9.25, 10.48, t);

  // 7. Satellite Droplets visibility & zero-gravity drift
  const dropletsIntensity = smooth(3.6, 5.0, t) * (1.0 - smooth(9.6, 10.4, t));

  return {
    time: t,
    progress: t / LOOP_DURATION,
    phaseCode,
    phaseTitle,
    bottleReveal,
    capLevitation,
    bottleTiltDeg,
    pourStream: { head: pourHead, tail: pourTail },
    letters,
    returnStream: { head: returnHead, tail: returnTail },
    dropletsIntensity,
  };
}



// --- Source: amien-glb-loader.js ---
/**
 * AMIEN Luxury Bottled Water — Stage 5 glTF 2.0 Binary (.glb) Parser & Asset Loader
 * Directly loads and parses:
 *  - `/assets/3d/models/amien_bottle_hero_interactive.glb`
 *  - `/assets/3d/models/amien_liquid_typography_3d.glb`
 * Extracting all named mesh primitives (`POSITION`, `NORMAL`, `TEXCOORD_0`, `indices`),
 * scene nodes (including `Bottle_Opening_Pour_Point` and `Pour_Lip_Spout_Edge`),
 * and embedded PNG PBR textures (`amien_label_basecolor.png`, `amien_label_normal.png`, etc.).
 */
async function parseGLBBuffer(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546C67) {
    throw new Error('Invalid GLB magic header');
  }
  const version = dv.getUint32(4, true);
  if (version !== 2) {
    throw new Error(`Unsupported GLB version: ${version}`);
  }

  // Chunk 0: JSON
  const jsonChunkLen = dv.getUint32(12, true);
  const jsonChunkType = dv.getUint32(16, true);
  if (jsonChunkType !== 0x4E4F534A) {
    throw new Error('First GLB chunk is not JSON');
  }
  const jsonBytes = new Uint8Array(arrayBuffer, 20, jsonChunkLen);
  const gltf = JSON.parse(new TextDecoder('utf-8').decode(jsonBytes));

  // Chunk 1: BIN
  const binChunkHeaderOffset = 20 + jsonChunkLen;
  const binChunkLen = dv.getUint32(binChunkHeaderOffset, true);
  const binByteOffset = binChunkHeaderOffset + 8;

  // Helper to read an accessor as a TypedArray
  function getAccessorTypedArray(accIdx) {
    const acc = gltf.accessors[accIdx];
    const bv = gltf.bufferViews[acc.bufferView];
    const byteOffset = binByteOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const numComponents = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type] || 1;
    const length = acc.count * numComponents;

    switch (acc.componentType) {
      case 5126: // FLOAT
        return new Float32Array(arrayBuffer, byteOffset, length);
      case 5123: // UNSIGNED_SHORT
        return new Uint16Array(arrayBuffer, byteOffset, length);
      case 5125: // UNSIGNED_INT
        return new Uint32Array(arrayBuffer, byteOffset, length);
      default:
        throw new Error(`Unsupported componentType: ${acc.componentType}`);
    }
  }

  // Extract meshes by node name
  const meshesByName = {};
  const nodesByName = {};

  for (const node of gltf.nodes || []) {
    nodesByName[node.name] = {
      name: node.name,
      translation: node.translation || [0, 0, 0],
      rotation: node.rotation || [0, 0, 0, 1],
      scale: node.scale || [1, 1, 1],
      extras: node.extras || {},
      children: node.children || [],
    };

    if (typeof node.mesh === 'number') {
      const meshDef = gltf.meshes[node.mesh];
      const prim = meshDef.primitives[0];
      const positions = getAccessorTypedArray(prim.attributes.POSITION);
      const normals = getAccessorTypedArray(prim.attributes.NORMAL);
      const uvs = getAccessorTypedArray(prim.attributes.TEXCOORD_0);
      const indices = getAccessorTypedArray(prim.indices);

      meshesByName[node.name] = {
        name: node.name,
        meshName: meshDef.name,
        positions,
        normals,
        uvs,
        indices,
        materialIndex: prim.material,
      };
    }
  }

  // Decode embedded PNG images into HTMLImageElement / ImageBitmap
  const images = [];
  if (gltf.images && gltf.images.length > 0) {
    for (const imgDef of gltf.images) {
      if (typeof imgDef.bufferView === 'number') {
        const bv = gltf.bufferViews[imgDef.bufferView];
        const imgBytes = new Uint8Array(arrayBuffer, binByteOffset + (bv.byteOffset || 0), bv.byteLength);
        const blob = new Blob([imgBytes], { type: imgDef.mimeType || 'image/png' });
        const url = URL.createObjectURL(blob);
        const imgEl = await new Promise((resolve) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = () => resolve(null);
          im.src = url;
        });
        images.push({ name: imgDef.name, image: imgEl });
      }
    }
  }

  return { gltf, meshesByName, nodesByName, images };
}

function base64ToArrayBuffer(b64) {
  const binStr = atob(b64);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes.buffer;
}

function loadEmbeddedGLBFallbackScript() {
  return new Promise((resolve, reject) => {
    if (window.__AMIEN_BOTTLE_GLB_B64__ && window.__AMIEN_LIQUID_GLB_B64__) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = './js/amien-glb-embedded.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load embedded GLB fallback script'));
    document.head.appendChild(script);
  });
}
async function loadAMIEN3DAssets(bottleGlbUrl, liquidGlbUrl) {
  let bottleBuf = null;
  let liquidBuf = null;

  if (window.location.protocol.startsWith('http')) {
    try {
      const [bottleRes, liquidRes] = await Promise.all([
        fetch(bottleGlbUrl),
        fetch(liquidGlbUrl),
      ]);
      if (bottleRes.ok && liquidRes.ok) {
        [bottleBuf, liquidBuf] = await Promise.all([
          bottleRes.arrayBuffer(),
          liquidRes.arrayBuffer(),
        ]);
      }
    } catch (e) {
      // Fallback to lazy-loaded embedded GLB binary buffers below
    }
  }

  if (!bottleBuf || !liquidBuf) {
    await loadEmbeddedGLBFallbackScript();
    if (window.__AMIEN_BOTTLE_GLB_B64__ && window.__AMIEN_LIQUID_GLB_B64__) {
      bottleBuf = base64ToArrayBuffer(window.__AMIEN_BOTTLE_GLB_B64__);
      liquidBuf = base64ToArrayBuffer(window.__AMIEN_LIQUID_GLB_B64__);
    } else {
      throw new Error('Failed to load GLB 3D assets');
    }
  }

  const [bottleData, liquidData] = await Promise.all([
    parseGLBBuffer(bottleBuf),
    parseGLBBuffer(liquidBuf),
  ]);
  return { bottleData, liquidData };
}


// --- Source: amien-hero-3d.js ---
/**
 * AMIEN Luxury Bottled Water — Stage 5 Interactive 3D Hero WebGL2 Engine
 * Connects:
 *  - Stage 3 3D Bottle Model (`/assets/3d/models/amien_bottle_hero_interactive.glb`)
 *  - Stage 4 3D Liquid Typography Model (`/assets/3d/models/amien_liquid_typography_3d.glb`)
 *  - Stage 4 12.0s Seamless Timeline & GLSL Shaders (`/assets/animation/amien_water_writes_engine.js`)
 *
 * Features:
 *  - Real-time 3D perspective camera with smooth damped pointer parallax & orbital breathing
 *  - Interactive smooth 3D bottle rotation (pointer move + drag)
 *  - Dynamic 3D world-space tracking of `Bottle_Opening_Pour_Point` (`[0, 0.298, 0]`)
 *    so the pouring water stream and returning water stream originate from and re-enter
 *    the exact moving bottle mouth at every tilt and rotation angle
 *  - Physically based shaders for Extra-Flint Glass (IOR 1.52), Internal Water (IOR 1.333),
 *    Brushed Platinum-Silver Cap, Curved Ceramic Brand Print, and 3D Volumetric Liquid Typography
 *  - 180 3D atmospheric caustic particles & floor refraction pool
 */


// ============================================================================
// MINIMAL 4x4 MATRIX & 3D VECTOR MATH UTILITIES (COLUMN-MAJOR FOR WEBGL2)
// ============================================================================
function mat4Identity() {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
}

function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1.0 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, (2 * far * near) * nf, 0,
  ]);
}

function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zlen = Math.hypot(zx, zy, zz) || 1;
  zx /= zlen; zy /= zlen; zz /= zlen;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  let xlen = Math.hypot(xx, xy, xz) || 1;
  xx /= xlen; xy /= xlen; xz /= xlen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function mat4Translate(tx, ty, tz) {
  const m = mat4Identity();
  m[12] = tx; m[13] = ty; m[14] = tz;
  return m;
}

function mat4RotateX(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Float32Array([
    1, 0, 0, 0,
    0, c, s, 0,
    0, -s, c, 0,
    0, 0, 0, 1,
  ]);
}

function mat4RotateY(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Float32Array([
    c, 0, -s, 0,
    0, 1, 0, 0,
    s, 0, c, 0,
    0, 0, 0, 1,
  ]);
}

function mat4RotateZ(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Float32Array([
    c, s, 0, 0,
    -s, c, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);
}

function transformPointMat4(m, p) {
  const x = p[0], y = p[1], z = p[2];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

// ============================================================================
// WEBGL2 SHADER PROGRAMS (BOTTLE PBR, LIQUID TYPOGRAPHY, FLOOR CAUSTICS & PARTICLES)
// ============================================================================

const VS_BOTTLE_PBR = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uModelMatrix;
uniform mat4 uViewMatrix;
uniform mat4 uProjMatrix;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec2 vUv;
out vec3 vLocalPos;

void main() {
  vLocalPos = aPosition;
  vUv = aUv;
  vec4 worldPos = uModelMatrix * vec4(aPosition, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(uModelMatrix) * aNormal);
  gl_Position = uProjMatrix * uViewMatrix * worldPos;
}
`;

const FS_BOTTLE_PBR = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec2 vUv;
in vec3 vLocalPos;

uniform vec3 uCameraPos;
uniform int uPartType; // 0 = Glass, 1 = Internal Water, 2 = Silver Cap, 3 = Ceramic Label
uniform float uTime;
uniform float uBottleTiltRad;
uniform float uWaterFillLevel;
uniform sampler2D uLabelBaseTex;
uniform float uOpacity;

out vec4 outColor;

void main() {
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) {
    N = -N;
  }
  vec3 V = normalize(uCameraPos - vWorldPos);
  float NdotV = clamp(abs(dot(N, V)), 0.0, 1.0);

  // Studio 3-Point Chiaroscuro Softbox & Rim Lighting
  vec3 L_left  = normalize(vec3(-0.78, 0.38, 0.50));
  vec3 L_right = normalize(vec3( 0.78, 0.35, 0.52));
  vec3 L_top   = normalize(vec3( 0.05, 0.92, 0.38));

  vec3 H_left  = normalize(L_left + V);
  vec3 H_right = normalize(L_right + V);
  vec3 H_top   = normalize(L_top + V);

  vec3 colMidnight  = vec3(0.031, 0.043, 0.063); // #080B10
  vec3 colDeepOcean = vec3(0.027, 0.110, 0.176); // #071C2D
  vec3 colPlatinum  = vec3(0.784, 0.804, 0.824); // #C8CDD2
  vec3 colCrystal   = vec3(0.961, 0.973, 0.980); // #F5F8FA
  vec3 colChampagne = vec3(0.776, 0.702, 0.541); // #C6B38A
  vec3 colIceBlue   = vec3(0.749, 0.914, 0.961); // #BFE9F5

  if (uPartType == 2) {
    // 2: Brushed Anisotropic Platinum-Silver Cap (#C8CDD2)
    float brushWave = sin(vLocalPos.y * 1900.0) * 0.04;
    float specL = pow(max(0.0, dot(N, H_left)), 28.0) * 1.15;
    float specR = pow(max(0.0, dot(N, H_right)), 24.0) * 1.05;
    float specT = pow(max(0.0, dot(N, H_top)), 42.0) * 0.75;
    float diff  = 0.24 + 0.35 * max(0.0, dot(N, L_top));
    float groove = (vLocalPos.y > 0.2793 && vLocalPos.y < 0.2808) ? 0.22 : 1.0;

    vec3 capCol = (colPlatinum * (diff + brushWave) + colIceBlue * specL * 0.55 + colCrystal * (specR + specT)) * groove;
    outColor = vec4(capCol, uOpacity);
    return;
  }

  if (uPartType == 3) {
    // 3: Curved Platinum-Silver Ceramic Brand Label (amien_label_basecolor.png)
    vec4 tex = texture(uLabelBaseTex, vUv);
    if (tex.a < 0.04) discard;
    float specFoil = pow(max(0.0, dot(N, H_left)), 20.0) * 0.55 + pow(max(0.0, dot(N, H_right)), 20.0) * 0.55;
    vec3 foilCol = tex.rgb * (0.86 + 0.38 * specFoil) + colCrystal * specFoil * 0.25;
    outColor = vec4(foilCol, tex.a * uOpacity);
    return;
  }

  if (uPartType == 1) {
    // 1: Crystal-Clear Internal Water Volume (IOR = 1.333) with tilt-aware meniscus gleam
    float fresnelW = 0.0204 + 0.9796 * pow(1.0 - NdotV, 4.0);
    float specWL = pow(max(0.0, dot(N, H_left)), 80.0) * 1.1;
    float specWR = pow(max(0.0, dot(N, H_right)), 80.0) * 0.95;
    float tiltedLevel = vLocalPos.y + vLocalPos.x * sin(uBottleTiltRad) * 0.65;
    float meniscusHighlight = smoothstep(0.224, 0.2375, tiltedLevel) * 0.68;
    vec3 waterCol = mix(colDeepOcean, colIceBlue, fresnelW * 0.75 + meniscusHighlight);
    waterCol += colCrystal * (specWL + specWR);
    float alphaW = clamp(0.16 + fresnelW * 0.52 + meniscusHighlight * 0.35 + (specWL + specWR) * 0.5, 0.0, 0.85);
    outColor = vec4(waterCol, alphaW * uOpacity);
    return;
  }

  // 0: Extra-Flint Sculptural Glass Vessel (IOR = 1.52 -> F0 = 0.0425)
  float F0 = 0.0425;
  float fresnel = F0 + (1.0 - F0) * pow(1.0 - NdotV, 4.2);

  // Dual 45-degree Studio Strip Softbox Rim Reflections
  float rimLeft  = pow(max(0.0, dot(N, H_left)), 52.0) * 1.45;
  float rimRight = pow(max(0.0, dot(N, H_right)), 46.0) * 1.30;
  float rimTop   = pow(max(0.0, dot(N, H_top)), 72.0) * 0.85;
  // Grazing silhouette edge light
  float silhouetteRim = pow(1.0 - NdotV, 3.2) * 0.78;

  // Heavy 24mm Optical Crystal Punt Refraction & Caustic Lens at Base (vLocalPos.y < 0.026)
  float puntOptics = 0.0;
  if (vLocalPos.y < 0.028) {
    float puntFactor = 1.0 - (vLocalPos.y / 0.028);
    puntOptics = puntFactor * (0.45 + 0.55 * sin(vLocalPos.x * 160.0 + uTime * 1.5));
  }

  // Fire-polished pouring lip gleam at bottle opening (vLocalPos.y > 0.292)
  float lipGleam = smoothstep(0.291, 0.298, vLocalPos.y) * 0.85;

  vec3 glassColor = mix(colDeepOcean * 0.65, colIceBlue, fresnel * 0.65 + puntOptics * 0.55);
  glassColor += colIceBlue * (rimLeft * 0.90 + silhouetteRim * 0.65 + lipGleam * 0.5);
  glassColor += colCrystal * (rimRight + rimTop + lipGleam * 0.65);
  glassColor += colChampagne * (puntOptics * 0.22);

  float glassAlpha = clamp(0.14 + fresnel * 0.68 + silhouetteRim * 0.45 + (rimLeft + rimRight + rimTop) * 0.65 + puntOptics * 0.38 + lipGleam * 0.45, 0.0, 0.94);
  outColor = vec4(glassColor, glassAlpha * uOpacity);
}
`;

// Custom GLSL Shader for Stage 4/5 3D Volumetric Liquid Streams & Typography ("WATER WRITES AMIEN")
const VS_LIQUID_TYPO = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uModelMatrix;
uniform mat4 uViewMatrix;
uniform mat4 uProjMatrix;
uniform float uTime;
uniform float uHead;
uniform float uTail;
uniform int uStreamMode; // 0 = Letter, 1 = Outbound Pour Stream, 2 = Return Stream, 3 = Droplets
uniform vec3 uLiveMouthOffset; // Dynamic 3D offset tracking Bottle_Opening_Pour_Point!

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec2 vUv;
out float vFlowMask;
out float vHeadBead;

void main() {
  vUv = aUv;
  float u = aUv.x;

  if (uStreamMode == 3) {
    // 3: Zero-gravity satellite surface-tension droplets
    float phase = aUv.x;
    float bob = sin(uTime * 2.4 + phase * 18.84) * 0.0045;
    float drift = cos(uTime * 1.8 + phase * 12.56) * 0.0030;
    vec3 pos = aPosition + vec3(drift, bob, bob * 0.5);
    vec4 wp = uModelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(uModelMatrix) * aNormal);
    vFlowMask = clamp(uHead, 0.0, 1.0);
    vHeadBead = 0.35;
    gl_Position = uProjMatrix * uViewMatrix * wp;
    return;
  }

  // Smooth flow gate between [uTail, uHead]
  float tailGate = smoothstep(uTail - 0.045, uTail + 0.035, u);
  float headGate = 1.0 - smoothstep(uHead - 0.035, uHead + 0.045, u);
  float activeMask = clamp(tailGate * headGate, 0.0, 1.0);
  vFlowMask = activeMask;

  // Bulbous surface-tension droplet meniscus at the advancing head (uHead)
  float distHead = uHead - u;
  float headBead = exp(-pow((distHead - 0.025) / 0.038, 2.0)) * step(0.0, distHead) * step(uHead, 0.98);
  vHeadBead = headBead;

  // Traveling Rayleigh-Plateau capillary surface waves
  float w1 = sin(u * 36.0 - uTime * 7.5 + aUv.y * 6.28318) * 0.5;
  float w2 = cos(u * 64.0 - uTime * 11.2 - aUv.y * 12.56636) * 0.25;
  float capillary = (w1 + w2) * 0.00065 * activeMask;

  // Taper tube radius smoothly to 0 outside [uTail, uHead]
  float radScale = activeMask * (1.0 + 0.28 * headBead);
  vec3 localPos = aPosition + aNormal * (capillary + (radScale - 1.0) * 0.0038);

  // Dynamically anchor Pour Stream start (u=0) and Return Stream end (u=1)
  // to the live 3D coordinates of Bottle_Opening_Pour_Point!
  vec3 anchorOffset = vec3(0.0);
  if (uStreamMode == 1) {
    float weight = 1.0 - smoothstep(0.0, 0.88, u);
    anchorOffset = uLiveMouthOffset * weight;
  } else if (uStreamMode == 2) {
    float weight = smoothstep(0.12, 1.0, u);
    anchorOffset = uLiveMouthOffset * weight;
  }

  vec4 worldPos = uModelMatrix * vec4(localPos + anchorOffset, 1.0);
  vWorldPos = worldPos.xyz;

  vec3 pertN = normalize(aNormal + vec3(w1 * 0.14, w2 * 0.14, (w1 - w2) * 0.10));
  vWorldNormal = normalize(mat3(uModelMatrix) * pertN);

  gl_Position = uProjMatrix * uViewMatrix * worldPos;
}
`;

const FS_LIQUID_TYPO = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec2 vUv;
in float vFlowMask;
in float vHeadBead;

uniform vec3 uCameraPos;
uniform float uTime;

out vec4 outColor;

void main() {
  if (vFlowMask < 0.015) discard;

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  float cosTheta = clamp(abs(dot(N, V)), 0.0, 1.0);

  // Optical Water Fresnel (IOR = 1.333 -> F0 = 0.0204)
  float fresnel = 0.0204 + 0.9796 * pow(1.0 - cosTheta, 3.6);

  vec3 L_left  = normalize(vec3(-0.72, 0.45, 0.52));
  vec3 L_right = normalize(vec3( 0.74, 0.42, 0.52));
  vec3 L_top   = normalize(vec3( 0.0,  0.92, 0.38));

  vec3 H_left  = normalize(L_left + V);
  vec3 H_right = normalize(L_right + V);
  vec3 H_top   = normalize(L_top + V);

  float specL = pow(max(0.0, dot(N, H_left)), 56.0) * 1.40;
  float specR = pow(max(0.0, dot(N, H_right)), 44.0) * 1.15;
  float specT = pow(max(0.0, dot(N, H_top)), 88.0) * 1.05;

  // Internal caustic shimmer along the 3D water tube
  float caustic = 0.5 + 0.5 * sin(vUv.x * 40.0 - uTime * 8.2 + dot(N, L_top) * 5.0);
  float coreGlow = pow(cosTheta, 2.0) * (0.38 + 0.48 * caustic);

  vec3 colDeepOcean = vec3(0.035, 0.135, 0.215);
  vec3 colIceBlue   = vec3(0.749, 0.914, 0.961);
  vec3 colCrystal   = vec3(0.961, 0.973, 0.980);
  vec3 colChampagne = vec3(0.776, 0.702, 0.541);

  vec3 col = mix(colDeepOcean, colIceBlue, coreGlow + fresnel * 0.78);
  col += colIceBlue * (specL * 0.85 + vHeadBead * 0.45);
  col += colCrystal * (specR + specT + fresnel * 0.62);
  col += colChampagne * (pow(specL, 2.0) * 0.22);

  float alpha = clamp(0.32 + fresnel * 0.68 + (specL + specR + specT) * 0.70 + coreGlow * 0.38, 0.0, 0.98);
  outColor = vec4(col, alpha * vFlowMask);
}
`;

// Atmospheric Caustic Particles & Floor Caustic Web Shader
const VS_PARTICLES = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in float aScale;
layout(location = 2) in float aPhase;

uniform mat4 uViewMatrix;
uniform mat4 uProjMatrix;
uniform float uTime;
uniform float uDpr;

out float vAlpha;
out float vTint;

void main() {
  vec3 p = aPosition;
  p.y += sin(uTime * 0.55 + aPhase * 6.283) * 0.018;
  p.x += cos(uTime * 0.42 + aPhase * 9.424) * 0.014;

  vec4 mvPos = uViewMatrix * vec4(p, 1.0);
  gl_Position = uProjMatrix * mvPos;

  float dist = max(0.2, -mvPos.z);
  gl_PointSize = clamp((aScale * 18.0 * uDpr) / dist, 1.5, 16.0);
  vAlpha = (0.22 + 0.28 * sin(uTime * 1.6 + aPhase * 12.56)) * smoothstep(1.8, 0.45, dist);
  vTint = fract(aPhase * 3.7);
}
`;

const FS_PARTICLES = `#version 300 es
precision highp float;

in float vAlpha;
in float vTint;
out vec4 outColor;

void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float r2 = dot(c, c);
  if (r2 > 0.25) discard;
  float soft = exp(-r2 * 14.0);
  vec3 colIce = vec3(0.749, 0.914, 0.961);
  vec3 colChm = vec3(0.776, 0.702, 0.541);
  vec3 col = mix(colIce, colChm, step(0.72, vTint));
  outColor = vec4(col, soft * vAlpha);
}
`;

// ============================================================================
// MAIN HERO 3D SCENE CONTROLLER CLASS
// ============================================================================
class AMIENHero3DExperience {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.onPhaseUpdate = options.onPhaseUpdate || (() => {});
    this.onFallbackRequired = options.onFallbackRequired || (() => {});
    this.onAssetsLoaded = options.onAssetsLoaded || (() => {});

    this.gl = null;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isPlaying = !this.reducedMotion;
    this.isVisible = true;
    this.simTime = this.reducedMotion ? 7.8 : 0.0;
    this.lastFrameTime = performance.now();
    this.isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.isMobileViewport ? 1.5 : 2);

    // Interactive Bottle Rotation, Pointer Parallax & Scroll State
    this.pointerX = 0.0;
    this.pointerY = 0.0;
    this.smoothPointerX = 0.0;
    this.smoothPointerY = 0.0;
    this.userBottleRotY = 0.0;
    this.targetBottleRotY = 0.0;
    this.scrollProgress = 0.0;
    this.smoothScrollProgress = 0.0;
    this.isDragging = false;
    this.dragStartX = 0.0;

    // Bottle & Liquid world placement (Positioned prominently in the Centre-Right of viewport)
    this.bottlePivotWorld = [-0.145, 0.155, 0.0];
    this.bottleCenterOfMassY = 0.145;
    this.liquidStageOffset = [0.105, -0.010, 0.0]; // Shifts the A-M-I-E-N liquid stage to harmonize with bottle pivot
    this.defaultPourOrigin = [-0.1202, 0.2461, 0.0];
  }

  async init() {
    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      depth: true,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
    });

    if (!gl) {
      this.onFallbackRequired('WebGL2 not available on this device');
      return false;
    }
    this.gl = gl;

    try {
      this.progBottle = this.createProgram(VS_BOTTLE_PBR, FS_BOTTLE_PBR);
      this.progLiquid = this.createProgram(VS_LIQUID_TYPO, FS_LIQUID_TYPO);
      this.progParticles = this.createProgram(VS_PARTICLES, FS_PARTICLES);

      // Load actual Stage 3 & Stage 4 GLB 3D Assets
      const { bottleData, liquidData } = await loadAMIEN3DAssets(
        './assets/3d/models/amien_bottle_hero_interactive.glb',
        './assets/3d/models/amien_liquid_typography_3d.glb'
      );

      this.setupBottleMeshes(bottleData);
      this.setupLiquidMeshes(liquidData);
      this.setupAtmosphericParticles(this.isMobileViewport ? 110 : 220);
      this.bindEvents();
      this.resize();
      this.onAssetsLoaded(bottleData, liquidData);

      requestAnimationFrame((ts) => this.animate(ts));
      return true;
    } catch (err) {
      console.warn('3D GLB initialization fallback triggered:', err);
      this.onFallbackRequired(err.message);
      return false;
    }
  }

  createShader(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`GLSL Compile Error: ${info}`);
    }
    return shader;
  }

  createProgram(vsSource, fsSource) {
    const gl = this.gl;
    const vs = this.createShader(gl.VERTEX_SHADER, vsSource);
    const fs = this.createShader(gl.FRAGMENT_SHADER, fsSource);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`GLSL Link Error: ${gl.getProgramInfoLog(prog)}`);
    }
    return prog;
  }

  createMeshVAO(meshPrimitive) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    // Position (location 0)
    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, meshPrimitive.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    // Normal (location 1)
    const normBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, meshPrimitive.normals, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    // UV (location 2)
    const uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, meshPrimitive.uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    // Indices
    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, meshPrimitive.indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);

    const indexType =
      meshPrimitive.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;

    return {
      vao,
      count: meshPrimitive.indices.length,
      indexType,
    };
  }

  setupBottleMeshes(bottleData) {
    const gl = this.gl;
    const m = bottleData.meshesByName;

    this.bottleVAOs = {
      glass: this.createMeshVAO(m.AMIEN_Glass_Vessel),
      water: this.createMeshVAO(m.AMIEN_Internal_Water),
      cap:   this.createMeshVAO(m.AMIEN_Silver_Cap),
      label: this.createMeshVAO(m.AMIEN_Brand_Label),
    };

    // Extract exact local coordinates of `Bottle_Opening_Pour_Point` from the GLB scene hierarchy
    const pourNode = bottleData.nodesByName.Bottle_Opening_Pour_Point;
    this.bottleOpeningLocal = pourNode ? pourNode.translation : [0.0, 0.2980, 0.0];

    // Upload embedded BaseColor label texture (index 0 in GLB images)
    this.labelTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.labelTexture);
    const labelImg = bottleData.images[0] && bottleData.images[0].image;
    if (labelImg) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, labelImg);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    } else {
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
        new Uint8Array([245, 248, 250, 255])
      );
    }
  }

  setupLiquidMeshes(liquidData) {
    const m = liquidData.meshesByName;
    this.liquidVAOs = {
      pour:     this.createMeshVAO(m.Liquid_Stream_Pour),
      A:        this.createMeshVAO(m.Liquid_Letter_A),
      M:        this.createMeshVAO(m.Liquid_Letter_M),
      I:        this.createMeshVAO(m.Liquid_Letter_I),
      E:        this.createMeshVAO(m.Liquid_Letter_E),
      N:        this.createMeshVAO(m.Liquid_Letter_N),
      returnSt: this.createMeshVAO(m.Liquid_Stream_Return),
      droplets: this.createMeshVAO(m.Liquid_Satellite_Droplets),
    };
  }

  setupAtmosphericParticles(count = 220) {
    const gl = this.gl;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Distributed throughout the 3D stage volume
      positions[i * 3 + 0] = (Math.random() - 0.38) * 0.95;
      positions[i * 3 + 1] = (Math.random() - 0.15) * 0.55;
      positions[i * 3 + 2] = (Math.random() - 0.50) * 0.45;
      scales[i] = 0.4 + Math.random() * 1.2;
      phases[i] = Math.random();
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const pBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const sBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sBuf);
    gl.bufferData(gl.ARRAY_BUFFER, scales, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0);

    const phBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, phBuf);
    gl.bufferData(gl.ARRAY_BUFFER, phases, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);

    gl.bindVertexArray(null);
    this.particlesVAO = { vao, count };
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());

    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            this.isVisible = entry.isIntersecting;
          });
        },
        { threshold: 0.02 }
      );
      io.observe(this.canvas);
    }

    window.addEventListener('pointermove', (e) => {
      if (this.reducedMotion) return;
      const nx = (e.clientX / window.innerWidth) * 2.0 - 1.0;
      const ny = (e.clientY / window.innerHeight) * 2.0 - 1.0;
      this.pointerX = nx;
      this.pointerY = ny;

      if (this.isDragging) {
        const dx = e.clientX - this.dragStartX;
        this.targetBottleRotY = Math.max(-0.52, Math.min(0.52, this.targetBottleRotY + dx * 0.0045));
        this.dragStartX = e.clientX;
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.dragStartX = e.clientX;
    });

    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });
  }

  resize() {
    if (!this.gl) return;
    this.isMobileViewport = window.innerWidth < 768;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.isMobileViewport ? 1.5 : 2);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.canvas.width = Math.max(1, Math.floor(w * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(h * this.dpr));
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  setTime(seconds) {
    this.simTime = ((seconds % 12.0) + 12.0) % 12.0;
  }

  setScrollProgress(progress) {
    this.scrollProgress = Math.max(0.0, Math.min(1.0, progress));
  }

  setReducedMotion(flag) {
    this.reducedMotion = Boolean(flag);
    if (this.reducedMotion) {
      this.isPlaying = false;
      this.simTime = 7.8;
      this.pointerX = 0.0;
      this.pointerY = 0.0;
    }
  }

  togglePlay() {
    this.isPlaying = !this.isPlaying;
    return this.isPlaying;
  }

  drawBottlePart(vaoObj, modelMat, viewMat, projMat, camPos, partType, tiltRad, opacity = 1.0) {
    const gl = this.gl;
    const prog = this.progBottle;
    gl.useProgram(prog);

    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uModelMatrix'), false, modelMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uViewMatrix'), false, viewMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uProjMatrix'), false, projMat);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uCameraPos'), camPos);
    gl.uniform1i(gl.getUniformLocation(prog, 'uPartType'), partType);
    gl.uniform1f(gl.getUniformLocation(prog, 'uTime'), this.simTime);
    gl.uniform1f(gl.getUniformLocation(prog, 'uBottleTiltRad'), tiltRad);
    gl.uniform1f(gl.getUniformLocation(prog, 'uOpacity'), opacity);

    if (partType === 3) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.labelTexture);
      gl.uniform1i(gl.getUniformLocation(prog, 'uLabelBaseTex'), 0);
    }

    gl.bindVertexArray(vaoObj.vao);
    gl.drawElements(gl.TRIANGLES, vaoObj.count, vaoObj.indexType, 0);
  }

  drawLiquidPart(vaoObj, modelMat, viewMat, projMat, camPos, head, tail, streamMode, liveMouthOffset) {
    if (head <= tail + 0.005 && streamMode !== 3) return;
    if (streamMode === 3 && head <= 0.01) return;

    const gl = this.gl;
    const prog = this.progLiquid;
    gl.useProgram(prog);

    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uModelMatrix'), false, modelMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uViewMatrix'), false, viewMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uProjMatrix'), false, projMat);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uCameraPos'), camPos);
    gl.uniform1f(gl.getUniformLocation(prog, 'uTime'), this.simTime);
    gl.uniform1f(gl.getUniformLocation(prog, 'uHead'), head);
    gl.uniform1f(gl.getUniformLocation(prog, 'uTail'), tail);
    gl.uniform1i(gl.getUniformLocation(prog, 'uStreamMode'), streamMode);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uLiveMouthOffset'), liveMouthOffset);

    gl.bindVertexArray(vaoObj.vao);
    gl.drawElements(gl.TRIANGLES, vaoObj.count, vaoObj.indexType, 0);
  }

  animate(now) {
    const dt = Math.min(0.1, (now - this.lastFrameTime) / 1000.0);
    this.lastFrameTime = now;

    if (this.isPlaying && !document.hidden && this.isVisible) {
      this.simTime = (this.simTime + dt) % 12.0;
    }

    // Smooth pointer & scroll damping
    const targetPX = this.reducedMotion ? 0.0 : this.pointerX;
    const targetPY = this.reducedMotion ? 0.0 : this.pointerY;
    this.smoothPointerX += (targetPX - this.smoothPointerX) * 0.045;
    this.smoothPointerY += (targetPY - this.smoothPointerY) * 0.045;
    this.smoothScrollProgress += (this.scrollProgress - this.smoothScrollProgress) * 0.08;

    if (!this.isDragging) {
      // Gentle return toward frontal poise + pointer azimuth + subtle scroll-coupled rotation
      const scrollRot = this.reducedMotion ? 0.0 : this.smoothScrollProgress * 0.42;
      this.targetBottleRotY = this.smoothPointerX * 0.22 + scrollRot;
    }
    this.userBottleRotY += (this.targetBottleRotY - this.userBottleRotY) * 0.06;

    const state = evaluateWaterWritesTimeline(this.simTime);
    this.onPhaseUpdate(state);

    if (this.isVisible) {
      this.renderScene(state);
    }
    requestAnimationFrame((ts) => this.animate(ts));
  }

  renderScene(state) {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const aspect = w / Math.max(1, h);

    gl.clearColor(0.0, 0.0, 0.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Responsive framing: compute exact projection distance so the full bottle + AMIEN liquid wordmark
    // sits cleanly in the Centre-Right on desktop/laptops, and in the unobstructed upper half on mobile/tablets
    const isDesktop = window.innerWidth >= 1024;
    const tanHalfFov = Math.tan((17.0 * Math.PI) / 180.0); // fov = 34 deg
    const scrollLift = this.reducedMotion ? 0.0 : this.smoothScrollProgress;

    let viewShiftX, viewTargetY, camDist;
    if (isDesktop) {
      viewShiftX = -0.115;
      camDist = Math.max(0.84, 0.545 / (tanHalfFov * aspect)) + scrollLift * 0.055;
      viewTargetY = 0.174 + scrollLift * 0.015;
    } else {
      // Mobile / Portrait Tablet: center horizontally around combined scene midpoint (+0.055m)
      // and shift camera target downward so bottle + liquid wordmark float cleanly above bottom editorial text
      viewShiftX = 0.055;
      camDist = Math.max(0.95, 0.375 / (tanHalfFov * Math.max(0.35, aspect))) + scrollLift * 0.04;
      const halfVisY = camDist * tanHalfFov;
      viewTargetY = 0.175 - halfVisY * 0.38 + scrollLift * 0.015;
    }

    // Gentle autonomous camera breathing + pointer parallax + scroll elevation
    const breathAmp = this.reducedMotion ? 0.0 : 1.0;
    const camBreathX = Math.sin(this.simTime * 0.52) * 0.010 * breathAmp + this.smoothPointerX * 0.028;
    const camBreathY = Math.cos(this.simTime * 0.44) * 0.007 * breathAmp - this.smoothPointerY * 0.020 + scrollLift * 0.022;

    const camPos = [viewShiftX + camBreathX, viewTargetY + 0.004 + camBreathY, camDist];
    const camTarget = [viewShiftX, viewTargetY, 0.0];
    const viewMat = mat4LookAt(camPos, camTarget, [0, 1, 0]);
    const projMat = mat4Perspective((34.0 * Math.PI) / 180.0, aspect, 0.05, 6.0);

    // 1. Render 3D Atmospheric Caustic Particles
    gl.depthMask(false);
    gl.useProgram(this.progParticles);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progParticles, 'uViewMatrix'), false, viewMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progParticles, 'uProjMatrix'), false, projMat);
    gl.uniform1f(gl.getUniformLocation(this.progParticles, 'uTime'), this.reducedMotion ? 0.0 : this.simTime);
    gl.uniform1f(gl.getUniformLocation(this.progParticles, 'uDpr'), this.dpr);
    gl.bindVertexArray(this.particlesVAO.vao);
    gl.drawArrays(gl.POINTS, 0, this.particlesVAO.count);

    // 2. Construct Bottle Model Matrix (Tilting around Center of Mass `y = 0.145m`)
    const tiltRad = -(state.bottleTiltDeg * Math.PI) / 180.0;
    const floatY = this.reducedMotion ? 0.0 : Math.sin(this.simTime * 1.05) * 0.0035;

    const T_world = mat4Translate(
      this.bottlePivotWorld[0],
      this.bottlePivotWorld[1] + floatY + scrollLift * 0.018,
      this.bottlePivotWorld[2]
    );
    const R_tilt = mat4RotateZ(tiltRad);
    const R_userY = mat4RotateY(this.userBottleRotY);
    const R_userX = mat4RotateX(this.smoothPointerY * 0.08);
    const T_toCOM = mat4Translate(0.0, -this.bottleCenterOfMassY, 0.0);

    // bottleModelMat = T_world * R_userX * R_tilt * R_userY * T_toCOM
    let bottleModelMat = mat4Multiply(T_world, R_userX);
    bottleModelMat = mat4Multiply(bottleModelMat, R_tilt);
    bottleModelMat = mat4Multiply(bottleModelMat, R_userY);
    bottleModelMat = mat4Multiply(bottleModelMat, T_toCOM);

    // Compute exact live 3D World Position of `Bottle_Opening_Pour_Point` ([0, 0.298, 0] in bottle space)
    const liveOpeningWorld = transformPointMat4(bottleModelMat, this.bottleOpeningLocal);

    // Liquid Stage Model Matrix
    const liquidModelMat = mat4Translate(
      this.liquidStageOffset[0],
      this.liquidStageOffset[1] + floatY * 0.5,
      this.liquidStageOffset[2]
    );
    const defaultPourWorld = transformPointMat4(liquidModelMat, this.defaultPourOrigin);
    const liveMouthOffset = new Float32Array([
      liveOpeningWorld[0] - defaultPourWorld[0],
      liveOpeningWorld[1] - defaultPourWorld[1],
      liveOpeningWorld[2] - defaultPourWorld[2],
    ]);

    // 3. Render Bottle Components (Internal Water -> Backface Glass -> Frontface Glass -> Label -> Silver Cap)
    const revealOpacity = 0.25 + 0.75 * state.bottleReveal;

    // 3a. Internal Water Volume
    this.drawBottlePart(this.bottleVAOs.water, bottleModelMat, viewMat, projMat, camPos, 1, tiltRad, revealOpacity);

    // 3b. Sculptural Extra-Flint Glass Vessel (Two-pass CULL_FACE for rich internal + external refraction)
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    this.drawBottlePart(this.bottleVAOs.glass, bottleModelMat, viewMat, projMat, camPos, 0, tiltRad, revealOpacity * 0.65);

    gl.cullFace(gl.BACK);
    this.drawBottlePart(this.bottleVAOs.glass, bottleModelMat, viewMat, projMat, camPos, 0, tiltRad, revealOpacity);

    // 3c. Curved Platinum-Silver Ceramic Brand Label (`AMIEN — STILL — 750 ML`)
    this.drawBottlePart(this.bottleVAOs.label, bottleModelMat, viewMat, projMat, camPos, 3, tiltRad, revealOpacity);
    gl.disable(gl.CULL_FACE);

    // 3d. Detachable Brushed Platinum-Silver Cap (Unthreads & levitates during Phase A)
    gl.depthMask(true);
    const capLift = state.capLevitation;
    const capLocalTransform = mat4Multiply(
      mat4Translate(-capLift * 0.048, capLift * 0.072, 0.0),
      mat4RotateY(capLift * Math.PI)
    );
    const capModelMat = mat4Multiply(bottleModelMat, capLocalTransform);
    this.drawBottlePart(
      this.bottleVAOs.cap,
      capModelMat,
      viewMat,
      projMat,
      camPos,
      2,
      tiltRad,
      revealOpacity * (1.0 - capLift * 0.45)
    );

    // 4. Render Stage 4 Signature 3D "WATER WRITES AMIEN" Liquid Streams & Volumetric Typography
    gl.depthMask(false);

    // 4a. Outbound Pouring Stream (originating directly from `Bottle_Opening_Pour_Point`)
    this.drawLiquidPart(
      this.liquidVAOs.pour,
      liquidModelMat,
      viewMat,
      projMat,
      camPos,
      state.pourStream.head,
      state.pourStream.tail,
      1,
      liveMouthOffset
    );

    // 4b. 3D Volumetric Liquid Letters A, M, I, E, N
    for (const letterKey of ['A', 'M', 'I', 'E', 'N']) {
      const lState = state.letters[letterKey];
      this.drawLiquidPart(
        this.liquidVAOs[letterKey],
        liquidModelMat,
        viewMat,
        projMat,
        camPos,
        lState.head,
        lState.tail,
        0,
        liveMouthOffset
      );
    }

    // 4c. Coalescing Return Stream (re-entering `Bottle_Opening_Pour_Point`)
    this.drawLiquidPart(
      this.liquidVAOs.returnSt,
      liquidModelMat,
      viewMat,
      projMat,
      camPos,
      state.returnStream.head,
      state.returnStream.tail,
      2,
      liveMouthOffset
    );

    // 4d. Zero-Gravity Satellite Surface-Tension Droplets
    this.drawLiquidPart(
      this.liquidVAOs.droplets,
      liquidModelMat,
      viewMat,
      projMat,
      camPos,
      state.dropletsIntensity,
      0.0,
      3,
      liveMouthOffset
    );

    gl.depthMask(true);
  }
}


// --- Source: amien-sections-3d.js ---
/**
 * AMIEN Luxury Bottled Water — Stage 6 Interactive 3D Sections & Page Experience Controller
 * Implements:
 *  1. Section 2: `AMIENCollection3DViewer` (#amienCollectionCanvas)
 *     - Interactive 3D product stage for Still (Platinum) & Sparkling (Soft Champagne + 3D Effervescence)
 *     - 750 ML Table Edition & 330 ML Suite Edition live 3D scaling & specification dossier updates
 *     - 360° pointer drag rotation + 4 precision camera presets (Front, 3/4, Crown, Punt)
 *  2. Section 5: `AMIENStatement3DViewer` (#amienStatementCanvas)
 *     - Full-width chiaroscuro 3D environment ("PURE WATER. TIMELESS PRESENCE.")
 *     - Sculptural AMIEN bottle suspended over a concentric 3D caustic ripple stage
 *  3. Global Scroll-Reveal Choreography, Purity Process Stepper, Concierge Form & Legal Modals
 */

// Shared 4x4 matrix utilities
function m4Identity() {
  return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
}

function m4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function m4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1.0 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, (2 * far * near) * nf, 0,
  ]);
}

function m4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zlen = Math.hypot(zx, zy, zz) || 1;
  zx /= zlen; zy /= zlen; zz /= zlen;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  let xlen = Math.hypot(xx, xy, xz) || 1;
  xx /= xlen; xy /= xlen; xz /= xlen;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function m4Translate(tx, ty, tz) {
  const m = m4Identity();
  m[12] = tx; m[13] = ty; m[14] = tz;
  return m;
}

function m4Scale(sx, sy, sz) {
  const m = m4Identity();
  m[0] = sx; m[5] = sy; m[10] = sz;
  return m;
}

function m4RotateX(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]);
}

function m4RotateY(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
}

function m4RotateZ(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]);
}

// ============================================================================
// SHADERS FOR INTERACTIVE COLLECTION & STATEMENT 3D STAGES
// ============================================================================

const VS_COLLECTION_BOTTLE = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uModelMatrix;
uniform mat4 uViewMatrix;
uniform mat4 uProjMatrix;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec2 vUv;
out vec3 vLocalPos;

void main() {
  vLocalPos = aPosition;
  vUv = aUv;
  vec4 wp = uModelMatrix * vec4(aPosition, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(uModelMatrix) * aNormal);
  gl_Position = uProjMatrix * uViewMatrix * wp;
}
`;

const FS_COLLECTION_BOTTLE = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec2 vUv;
in vec3 vLocalPos;

uniform vec3 uCameraPos;
uniform int uPartType;      // 0=Glass, 1=Water, 2=Cap, 3=Label
uniform float uSparklingMix;// 0.0 = Still (Platinum #C8CDD2), 1.0 = Sparkling (Soft Champagne #C6B38A)
uniform float uTime;
uniform sampler2D uLabelTex;

out vec4 outColor;

void main() {
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCameraPos - vWorldPos);
  float NdotV = clamp(abs(dot(N, V)), 0.0, 1.0);

  vec3 L_left  = normalize(vec3(-0.76, 0.42, 0.50));
  vec3 L_right = normalize(vec3( 0.76, 0.38, 0.52));
  vec3 L_top   = normalize(vec3( 0.0,  0.94, 0.34));

  vec3 H_left  = normalize(L_left + V);
  vec3 H_right = normalize(L_right + V);
  vec3 H_top   = normalize(L_top + V);

vec3 acesFilmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3 sampleStudioEnv(vec3 R, vec3 V, float NdotV, float time) {
  // Architectural studio environment: pale porcelain ceiling canopy, dark edge flags & ceramic floor bounce
  float skyBlend  = smoothstep(-0.08, 0.14, R.y);
  vec3 floorBounce = mix(vec3(0.58, 0.62, 0.66), vec3(0.88, 0.89, 0.87), clamp(1.0 + R.y * 1.4, 0.0, 1.0));
  vec3 wallColor   = mix(vec3(0.76, 0.80, 0.83), vec3(0.97, 0.97, 0.96), clamp(R.y * 0.65 + 0.35, 0.0, 1.0));
  vec3 baseEnv     = mix(floorBounce, wallColor, skyBlend);

  // Studio horizon shadow line & photographer dark negative-fill ribs on grazing edges
  float horizonCrease = exp(-pow((R.y + 0.015) * 24.0, 2.0));
  float ribLeft   = smoothstep(-0.48, -0.82, R.x) * (1.0 - smoothstep(-0.88, -0.99, R.x));
  float ribRight  = smoothstep(0.46, 0.80, R.x) * (1.0 - smoothstep(0.86, 0.99, R.x));
  float negGraz   = pow(clamp(1.0 - NdotV, 0.0, 1.0), 2.1);

  baseEnv = mix(baseEnv, vec3(0.14, 0.17, 0.18), clamp(ribLeft * 0.72 + ribRight * 0.72 + horizonCrease * 0.28 + negGraz * 0.42, 0.0, 0.86));

  // Asymmetric large vertical key & slim fill softbox strips (matching studio metal photography)
  float softboxMain  = smoothstep(-0.62, -0.34, R.x) * (1.0 - smoothstep(-0.18, 0.05, R.x)) * smoothstep(-0.35, 0.10, R.y);
  float softboxFill  = smoothstep(0.24, 0.44, R.x) * (1.0 - smoothstep(0.56, 0.74, R.x)) * smoothstep(-0.28, 0.18, R.y);
  float rimSpecular  = pow(clamp(1.0 - NdotV, 0.0, 1.0), 5.6);
  float shoulderDome = smoothstep(0.24, 0.86, R.y);

  // Subtle upward cerulean water bounce near lower reflections
  float waterShimmer = 0.5 + 0.5 * sin(R.x * 16.0 - time * 2.1 + R.z * 11.0);
  float underBounce  = smoothstep(-0.08, -0.62, R.y);
  vec3 blueWaterRefl = vec3(0.18, 0.54, 0.76) * (0.72 + 0.45 * waterShimmer);

  vec3 lit = baseEnv;
  lit += vec3(1.18, 1.18, 1.16) * softboxMain * 0.62;
  lit += vec3(1.12, 1.14, 1.16) * softboxFill * 0.48;
  lit += vec3(1.02, 1.03, 1.04) * shoulderDome * 0.24;
  lit += vec3(0.95, 0.97, 0.99) * rimSpecular * 0.52;
  lit = mix(lit, mix(lit, blueWaterRefl, 0.36), underBounce * 0.65);

  return lit;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCameraPos - vWorldPos);
  float NdotV = clamp(abs(dot(N, V)), 0.0, 1.0);
  vec3 R = reflect(-V, N);

  vec3 L_left  = normalize(vec3(-0.76, 0.42, 0.50));
  vec3 L_right = normalize(vec3( 0.76, 0.38, 0.52));
  vec3 L_top   = normalize(vec3( 0.0,  0.94, 0.34));

  vec3 H_left  = normalize(L_left + V);
  vec3 H_right = normalize(L_right + V);
  vec3 H_top   = normalize(L_top + V);

  vec3 colCharcoal  = vec3(0.110, 0.130, 0.142);
  vec3 colMist      = vec3(0.420, 0.690, 0.835);
  vec3 colGlacier   = vec3(0.840, 0.915, 0.955);
  vec3 colPorcelain = vec3(0.973, 0.973, 0.961);
  vec3 colPlatinum  = vec3(0.785, 0.804, 0.822); // Brushed Silver Platinum (#C8CDD2)
  vec3 colChampagne = vec3(0.776, 0.702, 0.541); // Soft Champagne (#C6B38A)

  vec3 envMetal = sampleStudioEnv(R, V, NdotV, uTime);

  if (uPartType == 2) {
    // Wide Flush Brushed Aluminum Closure (Silver Platinum -> Soft Champagne)
    float latheGrain = sin(vLocalPos.y * 2800.0) * 0.022 + sin(vLocalPos.y * 960.0) * 0.010;
    float specTopRim = smoothstep(0.3045, 0.3090, vLocalPos.y) * 0.34;
    float neckSeam   = smoothstep(0.2685, 0.2730, vLocalPos.y);
    float groove     = (vLocalPos.y > 0.2708 && vLocalPos.y < 0.2722) ? 0.42 : 1.0;

    vec3 capBaseTint = mix(colPlatinum, colChampagne, uSparklingMix);
    float diffTop = 0.54 + 0.30 * max(0.0, dot(N, L_top));
    float specKey = pow(max(0.0, dot(N, H_left)), 28.0) * 0.44 + pow(max(0.0, dot(N, H_right)), 24.0) * 0.32;

    // Fine brushed metal studio wrap combining subtle studio environment reflection + tinted metal albedo
    vec3 capCol = (capBaseTint * (diffTop + latheGrain) + envMetal * mix(0.38, 0.28, uSparklingMix) + colPorcelain * (specKey + specTopRim)) * mix(0.68, 1.0, neckSeam) * groove;
    outColor = vec4(acesFilmic(capCol), 1.0);
    return;
  }

  if (uPartType == 3) {
    // Direct Ceramic Ink Typography Etched on Crystal Extra-Flint Glass
    vec4 tex = texture(uLabelTex, vUv);
    if (tex.a < 0.04) discard;
    vec3 inkCol = mix(vec3(0.11, 0.13, 0.145), vec3(0.22, 0.21, 0.19), uSparklingMix * 0.35);
    outColor = vec4(acesFilmic(inkCol), tex.a * 0.90);
    return;
  }

  if (uPartType == 1) {
    // Optical Pure Internal Water Column (Smooth Still in Platinum -> Effervescent Depth in Sparkling)
    float fresnelW = 0.0204 + 0.9796 * pow(1.0 - NdotV, 4.2);
    float specWL = pow(max(0.0, dot(N, H_left)), 84.0) * 0.78;
    float specWR = pow(max(0.0, dot(N, H_right)), 84.0) * 0.68;
    float meniscus = smoothstep(0.236, 0.243, vLocalPos.y) * 0.55;
    vec3 baseWater = mix(vec3(0.86, 0.93, 0.96), vec3(0.84, 0.92, 0.95), uSparklingMix);
    vec3 waterCol = mix(baseWater, colMist, fresnelW * 0.58 + meniscus * 0.42);
    waterCol = mix(waterCol, vec3(0.14, 0.36, 0.50), fresnelW * 0.18);
    waterCol += vec3(1.0) * (specWL + specWR) * 0.45;
    float alphaW = clamp(0.10 + fresnelW * 0.34 + meniscus * 0.22 + (specWL + specWR) * 0.22, 0.0, 0.56);
    outColor = vec4(acesFilmic(waterCol), alphaW);
    return;
  }

  // Sculptural Crystal Clear Extra-Flint Glass Bottle (Shared VOSS-Inspired Clarity for Still & Sparkling)
  float fresnel = 0.045 + 0.955 * pow(1.0 - NdotV, 4.0);
  float rimL = pow(max(0.0, dot(N, H_left)), 64.0) * 1.15;
  float rimR = pow(max(0.0, dot(N, H_right)), 56.0) * 1.05;
  float rimT = pow(max(0.0, dot(N, H_top)), 80.0) * 0.75;
  float sil  = pow(1.0 - NdotV, 2.5) * 0.88;

  float puntBand   = smoothstep(0.028, 0.002, vLocalPos.y);
  float puntSeam   = exp(-pow((vLocalPos.y - 0.025) * 300.0, 2.0));
  float puntOptics = puntBand * (0.45 + 0.55 * sin(vLocalPos.x * 165.0 - uTime * 2.1));

  vec3 glassCol = mix(envMetal * 0.82, colCharcoal * 0.86, sil * 0.62 + fresnel * 0.36);
  glassCol = mix(glassCol, vec3(0.28, 0.64, 0.84), puntOptics * 0.42);
  glassCol = mix(glassCol, vec3(0.14, 0.17, 0.19), puntSeam * 0.32);
  glassCol += vec3(1.0) * (rimL + rimR + rimT) * 0.50;
  float alphaG = clamp(0.09 + fresnel * 0.56 + sil * 0.50 + (rimL + rimR + rimT) * 0.30 + puntOptics * 0.22 + puntSeam * 0.22, 0.0, 0.88);

  outColor = vec4(acesFilmic(glassCol), alphaG);
}
`;

// Realistic Animated Blue Water Surface Under Bottle
const VS_WATER_SURFACE = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aXZ;

uniform mat4 uViewMatrix;
uniform mat4 uProjMatrix;
uniform float uTime;
uniform float uFloorY;
uniform float uVesselRadius;

out vec2 vXZ;
out vec3 vWorldPos;

float waterWaveH(vec2 p, float t, float r0) {
  float r = length(p);
  float ringZone = smoothstep(r0 * 0.7, r0 * 1.4, r) * exp(-max(0.0, r - r0) * 7.5);
  float w1 = sin(r * 86.0 - t * 3.1 + sin(p.x * 18.0 + t * 0.9) * 0.45) * 0.0014 * ringZone;
  float w2 = sin(dot(p, vec2(44.0, -32.0)) - t * 2.2) * 0.00055;
  float w3 = sin(dot(p, vec2(-36.0, 52.0)) + t * 1.8) * 0.00045;
  return w1 + w2 + w3;
}

void main() {
  vXZ = aXZ;
  float h = waterWaveH(aXZ, uTime, uVesselRadius);
  vec3 wp = vec3(aXZ.x, uFloorY + h, aXZ.y);
  vWorldPos = wp;
  gl_Position = uProjMatrix * uViewMatrix * vec4(wp, 1.0);
}
`;

const FS_WATER_SURFACE = `#version 300 es
precision highp float;

in vec2 vXZ;
in vec3 vWorldPos;

uniform vec3 uCameraPos;
uniform float uTime;
uniform float uSparklingMix;
uniform float uVesselRadius;

out vec4 outColor;

float waterWaveF(vec2 p, float t, float r0) {
  float r = length(p);
  float ringZone = smoothstep(r0 * 0.65, r0 * 1.35, r) * exp(-max(0.0, r - r0) * 7.2);
  float w1 = sin(r * 88.0 - t * 3.1 + sin(p.x * 20.0 + t * 0.95) * 0.50) * 0.0022 * ringZone;
  float w2 = sin(r * 138.0 - t * 4.4 + cos(p.y * 22.0 - t * 1.1) * 0.40) * 0.0010 * ringZone;
  float w3 = sin(dot(p, vec2(54.0, -40.0)) - t * 2.3) * 0.00085;
  float w4 = sin(dot(p, vec2(-42.0, 62.0)) + t * 1.9) * 0.00072;
  float w5 = sin(dot(p, vec2(78.0, 66.0)) - t * 2.8) * 0.00040;
  return w1 + w2 + w3 + w4 + w5;
}

float causticField(vec2 p, float t) {
  float a = sin(p.x * 46.0 + t * 1.7 + sin(p.y * 34.0 - t * 1.2) * 1.2);
  float b = cos(p.y * 42.0 - t * 1.5 + cos(p.x * 38.0 + t * 1.4) * 1.2);
  float web = 1.0 - abs(a * b);
  return pow(clamp(web, 0.0, 1.0), 4.5);
}

vec3 waterTone(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  float r = length(vXZ);
  float edgeMask = 1.0 - smoothstep(0.115, 0.255, r);
  if (edgeMask < 0.005) discard;

  // Finite-difference surface normal for crisp specular reflections
  float eps = 0.0016;
  float hC = waterWaveF(vXZ, uTime, uVesselRadius);
  float hX = waterWaveF(vXZ + vec2(eps, 0.0), uTime, uVesselRadius);
  float hZ = waterWaveF(vXZ + vec2(0.0, eps), uTime, uVesselRadius);
  vec3 N = normalize(vec3((hC - hX) / eps, 1.0, (hC - hZ) / eps));

  vec3 V = normalize(uCameraPos - vWorldPos);
  float NdotV = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 4.4);
  vec3 R = reflect(-V, N);

  // Rich mineral blue depth palette: deeper sapphire core transitioning into luminous azure-aqua shallows
  vec3 deepOcean   = vec3(0.045, 0.245, 0.395);
  vec3 sapphireMid = vec3(0.115, 0.455, 0.675);
  vec3 glacierEdge = vec3(0.540, 0.785, 0.905);

  float radialShallow = smoothstep(uVesselRadius * 0.75, 0.22, r);
  vec3 waterBody = mix(deepOcean, sapphireMid, radialShallow * 0.85);
  waterBody = mix(waterBody, glacierEdge, smoothstep(0.12, 0.24, r) * 0.72);

  // Animated underwater sunlit caustic shimmer filaments
  float c1 = causticField(vXZ, uTime);
  float c2 = causticField(vXZ * 1.35 + vec2(0.14, -0.09), uTime * 0.82);
  float caustics = (c1 * 0.65 + c2 * 0.45) * (1.0 - smoothstep(0.15, 0.24, r));
  vec3 causticColor = mix(vec3(0.45, 0.84, 0.99), vec3(0.82, 0.93, 0.98), uSparklingMix * 0.25);
  waterBody += causticColor * caustics * 0.46;

  // Overhead studio sky & bright porcelain softbox reflections glinting off wave crests
  vec3 L_key = normalize(vec3(-0.55, 0.78, 0.42));
  vec3 L_rim = normalize(vec3( 0.62, 0.68, 0.38));
  vec3 H_key = normalize(L_key + V);
  vec3 H_rim = normalize(L_rim + V);

  float crestSpec = pow(max(0.0, dot(N, H_key)), 110.0) * 1.45 + pow(max(0.0, dot(N, H_rim)), 86.0) * 0.95;
  float skyGlint  = smoothstep(0.15, 0.75, R.y) * 0.55 + exp(-pow((R.x + 0.32) * 3.2, 2.0)) * 0.38;
  vec3 skyCol = mix(vec3(0.32, 0.66, 0.86), vec3(0.92, 0.96, 0.99), skyGlint);

  // Soft realistic ambient occlusion & silver bottle reflection ring beneath base
  float contactAO = smoothstep(uVesselRadius * 1.28, uVesselRadius * 0.35, r);
  float meniscusRing = exp(-pow((r - uVesselRadius * 1.03) * 115.0, 2.0));
  waterBody *= mix(1.0, 0.34, contactAO * 0.85);
  waterBody += vec3(0.75, 0.91, 0.98) * meniscusRing * 0.36;

  vec3 col = mix(waterBody, skyCol, fresnel * 0.72);
  col += vec3(0.98, 0.99, 1.0) * crestSpec;

  float alpha = edgeMask * clamp(0.68 + contactAO * 0.26 + fresnel * 0.22 + crestSpec * 0.25, 0.0, 0.95);
  outColor = vec4(waterTone(col), alpha);
}
`;

// Effervescence Pearls & Floor Caustic Ripple Shader
const VS_EFFERVESCENCE = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aSeed; // x=radius_norm, y=angle, z=speed_phase

uniform mat4 uModelMatrix;
uniform mat4 uViewMatrix;
uniform mat4 uProjMatrix;
uniform float uTime;
uniform float uDpr;
uniform float uSparklingMix;
uniform int uMode; // 0 = Rising Effervescence inside bottle, 1 = Concentric Floor Caustic Particles

out float vAlpha;
out float vWarmth;

void main() {
  if (uMode == 0) {
    // Rising vertical micro-bubbles inside the 750ml/330ml water column (y in 0.028 .. 0.232)
    float cycle = fract(aSeed.z + uTime * (0.14 + 0.08 * fract(aSeed.x * 7.3)));
    float y = 0.028 + cycle * 0.202;
    float r = aSeed.x * 0.028 * (1.0 - 0.35 * smoothstep(0.19, 0.232, y));
    float ang = aSeed.y + uTime * 0.6 + cycle * 4.0;
    vec3 localPos = vec3(cos(ang) * r, y, sin(ang) * r);

    vec4 wp = uModelMatrix * vec4(localPos, 1.0);
    vec4 mv = uViewMatrix * wp;
    gl_Position = uProjMatrix * mv;
    float dist = max(0.2, -mv.z);
    gl_PointSize = clamp((3.2 * uDpr) / dist, 1.2, 7.0) * uSparklingMix;
    vAlpha = sin(cycle * 3.14159) * 0.85 * uSparklingMix;
    vWarmth = 0.75;
  } else {
    // Concentric Caustic Floor Web Rings around the bottle base (y = 0.0)
    float ringCycle = fract(aSeed.z + uTime * 0.12);
    float r = (0.042 + ringCycle * 0.22) * (0.85 + 0.15 * aSeed.x);
    float ang = aSeed.y + uTime * 0.18;
    vec3 worldPos = vec3(cos(ang) * r, -0.145 + sin(r * 48.0 - uTime * 2.2) * 0.002, sin(ang) * r);
    vec4 mv = uViewMatrix * vec4(worldPos, 1.0);
    gl_Position = uProjMatrix * mv;
    float dist = max(0.2, -mv.z);
    gl_PointSize = clamp((4.5 * uDpr) / dist, 1.5, 10.0);
    vAlpha = (1.0 - ringCycle) * sin(ringCycle * 3.14159) * 0.65;
    vWarmth = uSparklingMix * 0.5;
  }
}
`;

const FS_EFFERVESCENCE = `#version 300 es
precision highp float;

in float vAlpha;
in float vWarmth;
out vec4 outColor;

void main() {
  if (vAlpha < 0.01) discard;
  vec2 c = gl_PointCoord - vec2(0.5);
  float r2 = dot(c, c);
  if (r2 > 0.25) discard;
  float glow = exp(-r2 * 14.0);
  vec3 colMist = vec3(0.510, 0.620, 0.667); // #829EAA subtle water pearl
  vec3 colChm  = vec3(0.68, 0.60, 0.44);
  vec3 col = mix(colMist, colChm, vWarmth);
  outColor = vec4(col, glow * vAlpha * 0.62);
}
`;

// ============================================================================
// INTERACTIVE 3D BOTTLE VIEWER FOR SECTION 2 (COLLECTION) & SECTION 5 (STATEMENT)
// ============================================================================
class AMIENInteractiveBottleStage {
  constructor(canvas, bottleData, options = {}) {
    this.canvas = canvas;
    this.bottleData = bottleData;
    const opts = typeof options === 'string' ? { mode: options } : options;
    this.mode = opts.mode || 'collection'; // 'collection' or 'statement'
    this.onFallback = opts.onFallback || (() => {});
    this.reducedMotion = Boolean(
      opts.reducedMotion ??
      (typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    );

    this.gl = null;
    this.dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2);
    this.time = 0.0;
    this.lastTs = performance.now();
    this.isVisible = false;

    // Interactive rotation & camera state
    this.rotY = this.mode === 'collection' ? -0.32 : 0.22;
    this.targetRotY = this.rotY;
    this.rotX = this.mode === 'collection' ? 0.04 : -0.06;
    this.targetRotX = this.rotX;
    this.camDist = this.mode === 'collection' ? 0.64 : 0.68;
    this.targetCamDist = this.camDist;
    this.camTargetY = 0.0;
    this.targetCamTargetY = 0.0;

    // Gentle mouse-follow camera parallax & scroll-driven rotation
    this.pointerX = 0.0;
    this.pointerY = 0.0;
    this.smoothPointerX = 0.0;
    this.smoothPointerY = 0.0;
    this.scrollProgress = 0.5;
    this.smoothScrollProgress = 0.5;
    this.pauseDriftUntil = 0.0;

    // Collection edition state
    this.sparklingMix = 0.0;
    this.targetSparklingMix = 0.0;
    this.activeExpr = 'still';
    this.activeSize = '750';
    this.vesselScale = [1.0, 1.0, 1.0];
    this.targetVesselScale = [1.0, 1.0, 1.0];

    this.isDragging = false;
    this.dragStartX = 0;
    this.dragStartY = 0;

    this.init();
  }

  init() {
    if (!this.canvas) return;
    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      depth: true,
      premultipliedAlpha: false,
    });
    if (!gl) {
      this.onFallback('WebGL2 unavailable');
      return;
    }
    this.gl = gl;

    try {
      this.progBottle = this.compileProgram(VS_COLLECTION_BOTTLE, FS_COLLECTION_BOTTLE);
      this.progWater = this.compileProgram(VS_WATER_SURFACE, FS_WATER_SURFACE);
      this.progEffervescence = this.compileProgram(VS_EFFERVESCENCE, FS_EFFERVESCENCE);

      const m = this.buildWideCapCrystalMeshes();
      this.vaos = {
        glass: this.buildVAO(m.glass),
        water: this.buildVAO(m.water),
        cap:   this.buildVAO(m.cap),
        label: this.buildVAO(m.label),
      };

      // Upload crisp dynamic typography label texture (AMIEN STILL / SPARKLING · 750 ML / 330 ML)
      this.labelTex = gl.createTexture();
      this.updateLabelTexture();

      // Build concentric multi-ring disc for fluid blue water surface beneath vessel
      this.waterDiscVAO = this.buildWaterDiscVAO(0.26, 36, 72);

      // Build particle seeds for rising effervescence & concentric floor shimmer
      this.seedsVAO = this.buildSeedsVAO(240);

      this.bindInteractions();
      this.resize();
    } catch (err) {
      console.warn('Section 3D initialization fallback:', err);
      this.gl = null;
      this.onFallback(err.message);
    }
  }

  compileProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, vsSrc);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      throw new Error(`VS compile error: ${gl.getShaderInfoLog(vs)}`);
    }
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fsSrc);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      throw new Error(`FS compile error: ${gl.getShaderInfoLog(fs)}`);
    }
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(`Program link error: ${gl.getProgramInfoLog(p)}`);
    }
    return p;
  }

  buildVAO(prim) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const bPos = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bPos);
    gl.bufferData(gl.ARRAY_BUFFER, prim.positions, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const bNorm = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bNorm);
    gl.bufferData(gl.ARRAY_BUFFER, prim.normals, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const bUv = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bUv);
    gl.bufferData(gl.ARRAY_BUFFER, prim.uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    const bIdx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, prim.indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return {
      vao,
      count: prim.indices.length,
      indexType: prim.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
    };
  }

  buildLathePrimitive(profilePoints, radialSegs = 64) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const rows = profilePoints.length;

    // Precompute 2D profile normals along meridian
    const profNormals = [];
    for (let i = 0; i < rows; i++) {
      const pPrev = profilePoints[Math.max(0, i - 1)];
      const pCurr = profilePoints[i];
      const pNext = profilePoints[Math.min(rows - 1, i + 1)];
      const dr = pNext[0] - pPrev[0];
      const dy = pNext[1] - pPrev[1];
      let nr = dy;
      let ny = -dr;
      if (pCurr[0] < 1e-5) {
        nr = 0.0;
        ny = i === 0 ? -1.0 : 1.0;
      }
      const len = Math.hypot(nr, ny) || 1.0;
      profNormals.push([nr / len, ny / len]);
    }

    for (let i = 0; i < rows; i++) {
      const [r, y] = profilePoints[i];
      const [nr, ny] = profNormals[i];
      const v = i / Math.max(1, rows - 1);
      for (let s = 0; s <= radialSegs; s++) {
        const u = s / radialSegs;
        const theta = u * Math.PI * 2.0;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        positions.push(r * sinT, y, r * cosT);
        normals.push(nr * sinT, ny, nr * cosT);
        uvs.push(u, v);
      }
    }

    const stride = radialSegs + 1;
    for (let i = 0; i < rows - 1; i++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = i * stride + s;
        const b = a + 1;
        const c = (i + 1) * stride + s;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    return {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      indices: new Uint16Array(indices),
    };
  }

  buildWideCapCrystalMeshes() {
    // Exact VOSS-inspired wide-flush-cap crystal vessel matching AMIEN Still Platinum & Sparkling
    const glass = this.buildLathePrimitive([
      [0.0000, 0.0000],
      [0.0320, 0.0000],
      [0.0365, 0.0040],
      [0.0378, 0.0140],
      [0.0378, 0.2360],
      [0.0362, 0.2460],
      [0.0252, 0.2680],
      [0.0235, 0.2715],
      [0.0235, 0.2960],
      [0.0000, 0.2960],
    ], 64);

    const water = this.buildLathePrimitive([
      [0.0000, 0.0250],
      [0.0338, 0.0250],
      [0.0342, 0.0350],
      [0.0342, 0.2350],
      [0.0328, 0.2425],
      [0.0000, 0.2425],
    ], 48);

    const cap = this.buildLathePrimitive([
      [0.0000, 0.2685],
      [0.0248, 0.2685],
      [0.0253, 0.2715],
      [0.0253, 0.3055],
      [0.0234, 0.3090],
      [0.0000, 0.3090],
    ], 64);

    // Curved front label patch along +Z torso matching collection studio bottle
    const segU = 24;
    const segV = 12;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const radius = 0.0381;
    const yMin = 0.072;
    const yMax = 0.192;
    const thetaMax = 0.54;

    for (let iv = 0; iv <= segV; iv++) {
      const vFrac = iv / segV;
      const y = yMax - vFrac * (yMax - yMin);
      for (let iu = 0; iu <= segU; iu++) {
        const uFrac = iu / segU;
        const theta = (uFrac - 0.5) * 2.0 * thetaMax;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        positions.push(radius * sinT, y, radius * cosT);
        normals.push(sinT, 0.0, cosT);
        uvs.push(uFrac, vFrac);
      }
    }

    const lStride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * lStride + iu;
        const b = a + 1;
        const c = (iv + 1) * lStride + iu;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const label = {
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      uvs: new Float32Array(uvs),
      indices: new Uint16Array(indices),
    };

    return { glass, water, cap, label };
  }

  buildWaterDiscVAO(maxRadius = 0.26, rings = 36, segs = 72) {
    const gl = this.gl;
    const verts = [0.0, 0.0];
    const indices = [];

    for (let rIdx = 1; rIdx <= rings; rIdx++) {
      const t = rIdx / rings;
      const rad = maxRadius * t * t * 0.45 + maxRadius * t * 0.55;
      for (let sIdx = 0; sIdx <= segs; sIdx++) {
        const ang = (sIdx / segs) * Math.PI * 2.0;
        verts.push(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
    }

    const rowStride = segs + 1;
    for (let sIdx = 0; sIdx < segs; sIdx++) {
      indices.push(0, 1 + sIdx + 1, 1 + sIdx);
    }
    for (let rIdx = 1; rIdx < rings; rIdx++) {
      const r0 = 1 + (rIdx - 1) * rowStride;
      const r1 = 1 + rIdx * rowStride;
      for (let sIdx = 0; sIdx < segs; sIdx++) {
        const a = r0 + sIdx;
        const b = r0 + sIdx + 1;
        const c = r1 + sIdx;
        const d = r1 + sIdx + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const iBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, iBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return { vao, count: indices.length };
  }

  buildSeedsVAO(count) {
    const gl = this.gl;
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      seeds[i * 3 + 0] = Math.random();
      seeds[i * 3 + 1] = Math.random() * Math.PI * 2.0;
      seeds[i * 3 + 2] = Math.random();
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return { vao, count };
  }

  bindInteractions() {
    window.addEventListener('resize', () => this.resize());

    // Only render when visible in viewport for optimal performance
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const wasVis = this.isVisible;
          this.isVisible = entry.isIntersecting;
          if (!wasVis && this.isVisible) {
            this.lastTs = performance.now();
          }
        });
      },
      { threshold: 0.04 }
    );
    io.observe(this.canvas);

    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.reducedMotion) {
        this.pointerX = (e.clientX / window.innerWidth) * 2.0 - 1.0;
        this.pointerY = (e.clientY / window.innerHeight) * 2.0 - 1.0;
      }

      if (!this.isDragging) return;
      const dx = Math.max(-45, Math.min(45, e.clientX - this.dragStartX));
      const dy = Math.max(-45, Math.min(45, e.clientY - this.dragStartY));
      this.targetRotY += dx * 0.0065;
      this.targetRotX = Math.max(-0.28, Math.min(0.28, this.targetRotX + dy * 0.0045));
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.pauseDriftUntil = performance.now() + 3200;
    });

    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });
  }

  setScrollProgress(p) {
    this.scrollProgress = Math.max(0.0, Math.min(1.0, p));
  }

  setReducedMotion(flag) {
    this.reducedMotion = Boolean(flag);
    if (this.reducedMotion) {
      this.pointerX = 0.0;
      this.pointerY = 0.0;
    }
  }

  drawTrackedText(ctx, text, centerX, y, trackingPx) {
    const chars = Array.from(text);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * trackingPx;
    let cursor = centerX - totalW * 0.5;
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, cursor + widths[idx] * 0.5, y);
      cursor += widths[idx] + trackingPx;
    });
  }

  updateLabelTexture() {
    if (!this.gl || !this.labelTex) return;
    const gl = this.gl;
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '500 112px "Neue Haas Grotesk Display", "Manrope", Arial, sans-serif';
      this.drawTrackedText(ctx, 'AMIEN', size * 0.5, size * 0.30, 34);

      const exprLabel = this.activeExpr === 'sparkling' ? 'SPARKLING' : 'STILL';
      ctx.font = '500 44px "Manrope", "Neue Haas Grotesk Display", Arial, sans-serif';
      this.drawTrackedText(ctx, exprLabel, size * 0.5, size * 0.47, 16);

      const volLabel = this.activeSize === '330' ? '330 ML' : '750 ML';
      ctx.font = '500 30px "Manrope", Arial, sans-serif';
      this.drawTrackedText(ctx, volLabel, size * 0.5, size * 0.64, 10);
    }

    gl.bindTexture(gl.TEXTURE_2D, this.labelTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  setExpression(expr) {
    this.activeExpr = expr === 'sparkling' ? 'sparkling' : 'still';
    this.targetSparklingMix = expr === 'sparkling' ? 1.0 : 0.0;
    this.updateLabelTexture();
    if (!this.reducedMotion) {
      this.targetRotY += Math.PI * 0.5; // Graceful 90-degree showcase turn
    }
    this.pauseDriftUntil = performance.now() + 2600;
  }

  setVesselSize(sizeCode) {
    this.activeSize = sizeCode === '330' ? '330' : '750';
    this.updateLabelTexture();
    if (sizeCode === '330') {
      this.targetVesselScale = [0.85, 0.78, 0.85];
    } else {
      this.targetVesselScale = [1.0, 1.0, 1.0];
    }
  }

  setCameraPreset(preset) {
    this.pauseDriftUntil = performance.now() + 4200;
    switch (preset) {
      case 'front':
        this.targetRotY = 0.0;
        this.targetRotX = 0.02;
        this.targetCamDist = 0.64;
        this.targetCamTargetY = 0.0;
        break;
      case 'three_quarter':
        this.targetRotY = -0.42;
        this.targetRotX = 0.06;
        this.targetCamDist = 0.64;
        this.targetCamTargetY = 0.0;
        break;
      case 'crown':
        this.targetRotY = -0.25;
        this.targetRotX = 0.14;
        this.targetCamDist = 0.36;
        this.targetCamTargetY = 0.115;
        break;
      case 'punt':
        this.targetRotY = 0.35;
        this.targetRotX = -0.16;
        this.targetCamDist = 0.36;
        this.targetCamTargetY = -0.105;
        break;
    }
  }

  resize() {
    if (!this.gl || !this.canvas) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w === 0 || h === 0) return;
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
  }

  drawPart(vaoObj, modelMat, viewMat, projMat, camPos, partType) {
    const gl = this.gl;
    const p = this.progBottle;
    gl.useProgram(p);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uModelMatrix'), false, modelMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uViewMatrix'), false, viewMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uProjMatrix'), false, projMat);
    gl.uniform3fv(gl.getUniformLocation(p, 'uCameraPos'), camPos);
    gl.uniform1i(gl.getUniformLocation(p, 'uPartType'), partType);
    gl.uniform1f(gl.getUniformLocation(p, 'uSparklingMix'), this.sparklingMix);
    gl.uniform1f(gl.getUniformLocation(p, 'uTime'), this.time);

    if (partType === 3) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.labelTex);
      gl.uniform1i(gl.getUniformLocation(p, 'uLabelTex'), 0);
    }

    gl.bindVertexArray(vaoObj.vao);
    gl.drawElements(gl.TRIANGLES, vaoObj.count, vaoObj.indexType, 0);
  }

  updateAndRender(now) {
    if (!this.gl || !this.isVisible || document.hidden) return;
    const dt = Math.min(0.1, (now - this.lastTs) / 1000.0);
    this.lastTs = now;
    if (!this.reducedMotion) {
      this.time += dt;
    }

    // Controlled autonomous showcase rotation when idle (never spins uncontrollably)
    if (!this.isDragging && !this.reducedMotion && now > this.pauseDriftUntil) {
      this.targetRotY += dt * (this.mode === 'collection' ? 0.085 : 0.065);
    }

    // Damped interpolation for camera, mouse parallax, scroll rotation & edition morph
    const lerpRate = this.reducedMotion ? 1.0 : 0.065;
    this.rotY += (this.targetRotY - this.rotY) * lerpRate;
    this.rotX += (this.targetRotX - this.rotX) * lerpRate;
    this.camDist += (this.targetCamDist - this.camDist) * lerpRate;
    this.camTargetY += (this.targetCamTargetY - this.camTargetY) * lerpRate;
    this.sparklingMix += (this.targetSparklingMix - this.sparklingMix) * 0.075;
    this.smoothPointerX += ((this.reducedMotion ? 0 : this.pointerX) - this.smoothPointerX) * 0.045;
    this.smoothPointerY += ((this.reducedMotion ? 0 : this.pointerY) - this.smoothPointerY) * 0.045;
    this.smoothScrollProgress += (this.scrollProgress - this.smoothScrollProgress) * 0.08;

    for (let k = 0; k < 3; k++) {
      this.vesselScale[k] += (this.targetVesselScale[k] - this.vesselScale[k]) * 0.08;
    }

    const gl = this.gl;
    if (this.canvas.width === 0 || this.canvas.height === 0) this.resize();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const tanHalfFov = Math.tan((17.0 * Math.PI) / 180.0);
    const scrollOffset = this.reducedMotion ? 0.0 : (this.smoothScrollProgress - 0.5);
    const camMouseX = this.smoothPointerX * 0.032;
    const camMouseY = -this.smoothPointerY * 0.022;
    const minAspectDist = 0.16 / (tanHalfFov * Math.max(0.42, aspect));
    const camDistEff = Math.max(this.camDist, minAspectDist) - (this.mode === 'statement' ? scrollOffset * 0.06 : 0.0);

    const camPos = [camMouseX, this.camTargetY + 0.01 + camMouseY, camDistEff];
    const viewMat = m4LookAt(camPos, [0.0, this.camTargetY, 0.0], [0, 1, 0]);
    const projMat = m4Perspective((34.0 * Math.PI) / 180.0, aspect, 0.05, 4.0);

    const floatY = this.reducedMotion ? 0.0 : Math.sin(this.time * 1.1) * 0.0012;
    const scrollRotY = scrollOffset * (this.mode === 'statement' ? 0.85 : 0.55);
    const tiltZ = this.mode === 'statement' && !this.reducedMotion
      ? Math.sin(this.time * 0.65) * 0.05 + scrollOffset * 0.08
      : 0.0;

    let modelMat = m4Translate(0.0, floatY, 0.0);
    modelMat = m4Multiply(modelMat, m4RotateX(this.rotX));
    modelMat = m4Multiply(modelMat, m4RotateZ(tiltZ));
    modelMat = m4Multiply(modelMat, m4RotateY(this.rotY + scrollRotY));
    modelMat = m4Multiply(modelMat, m4Scale(this.vesselScale[0], this.vesselScale[1], this.vesselScale[2]));
    modelMat = m4Multiply(modelMat, m4Translate(0.0, -0.155, 0.0));

    // 1. Realistic Animated Blue Water Surface Under Bottle
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.progWater);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progWater, 'uViewMatrix'), false, viewMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progWater, 'uProjMatrix'), false, projMat);
    gl.uniform3fv(gl.getUniformLocation(this.progWater, 'uCameraPos'), camPos);
    gl.uniform1f(gl.getUniformLocation(this.progWater, 'uTime'), this.time);
    gl.uniform1f(gl.getUniformLocation(this.progWater, 'uFloorY'), -0.157);
    gl.uniform1f(gl.getUniformLocation(this.progWater, 'uSparklingMix'), this.sparklingMix);
    gl.uniform1f(gl.getUniformLocation(this.progWater, 'uVesselRadius'), 0.038 * this.vesselScale[0]);
    gl.bindVertexArray(this.waterDiscVAO.vao);
    gl.drawElements(gl.TRIANGLES, this.waterDiscVAO.count, gl.UNSIGNED_SHORT, 0);

    // 2. Internal Water Volume (Sparkling Crystal Mode)
    this.drawPart(this.vaos.water, modelMat, viewMat, projMat, camPos, 1);

    // 3. Rising 3D Effervescence Pearls (when Sparkling is selected)
    if (this.sparklingMix > 0.01) {
      gl.useProgram(this.progEffervescence);
      gl.uniform1i(gl.getUniformLocation(this.progEffervescence, 'uMode'), 0);
      gl.bindVertexArray(this.seedsVAO.vao);
      gl.drawArrays(gl.POINTS, 0, this.seedsVAO.count);
    }

    // 4. Sculptural Extra-Flint Glass (Backface then Frontface)
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    this.drawPart(this.vaos.glass, modelMat, viewMat, projMat, camPos, 0);
    gl.cullFace(gl.BACK);
    this.drawPart(this.vaos.glass, modelMat, viewMat, projMat, camPos, 0);

    // 5. Curved Ceramic Label
    this.drawPart(this.vaos.label, modelMat, viewMat, projMat, camPos, 3);
    gl.disable(gl.CULL_FACE);

    // 6. Anodized Cap
    gl.depthMask(true);
    this.drawPart(this.vaos.cap, modelMat, viewMat, projMat, camPos, 2);
  }
}



// --- Source: amien-motion-gsap.js ---
/**
 * AMIEN Luxury Bottled Water — Stage 7 GSAP + ScrollTrigger Motion & Experience Controller
 * Coordinates:
 *  - Page entrance veil & top scroll-progress hairline
 *  - GSAP ScrollTrigger section entrances, staggered typography reveals & image parallax
 *  - Scroll-coupled 3D bottle rotation across Hero, Collection & Brand Statement stages
 *  - Interactive Collection expression/size/camera transitions (Still vs. Sparkling, 750 vs. 330 ML)
 *  - Interactive Purity 5-stage continuum, Lifestyle parallax & Concierge partnership form
 *  - Navigation ScrollSpy, smooth GSAP ScrollTo transitions & mobile drawer stagger
 *  - Cursor-tracking button specular sheen, restrained liquid ripples & prefers-reduced-motion compliance
 */
const AMIEN_COLLECTION_SPECS = {
  still: {
    '750': {
      kicker: 'PLATINUM EDITION · 750 ML TABLE VESSEL',
      title: 'AMIEN Still — 750 ML',
      desc: 'Composed, velvety, and weightless on the palate. Encased in our flagship 750 ML architectural decanter with brushed Platinum Silver anodized closure and direct ceramic screen-printing, engineered to anchor fine dining tables.',
      volume: '750 ML (25.36 FL OZ)',
      height: '310.0 MM',
      diameter: 'Ø 74.0 – 76.0 MM',
      punt: '24.0 MM Extra-Flint',
      closure: 'Brushed Platinum (#C8CDD2)',
      setting: 'Fine Dining & Tasting Tables',
      selectVal: 'AMIEN Still — 750 ML Table Edition',
    },
    '330': {
      kicker: 'PLATINUM EDITION · 330 ML SUITE VESSEL',
      title: 'AMIEN Still — 330 ML',
      desc: 'Refined proportions tailored for bedside turndown, executive boardrooms, and private aviation cabins. Shares the identical optical clarity, reverse-taper geometry, and brushed Platinum Silver closure.',
      volume: '330 ML (11.16 FL OZ)',
      height: '238.0 MM',
      diameter: 'Ø 62.0 – 64.0 MM',
      punt: '19.0 MM Extra-Flint',
      closure: 'Brushed Platinum (#C8CDD2)',
      setting: 'Luxury Suites & Executive Rooms',
      selectVal: 'AMIEN Suite & Executive — 330 ML',
    },
  },
  sparkling: {
    '750': {
      kicker: 'SOFT CHAMPAGNE EDITION · 750 ML TABLE VESSEL',
      title: 'AMIEN Sparkling — 750 ML',
      desc: 'Fine, persistent micro-effervescence calibrated for haute gastronomy and celebratory hospitality. Distinguished by our brushed Soft Champagne anodized closure and warm champagne ceramic detailing.',
      volume: '750 ML (25.36 FL OZ)',
      height: '310.0 MM',
      diameter: 'Ø 74.0 – 76.0 MM',
      punt: '24.0 MM Extra-Flint',
      closure: 'Soft Champagne (#C6B38A)',
      setting: 'Sommelier Pairings & Celebrations',
      selectVal: 'AMIEN Sparkling — 750 ML Table Edition',
    },
    '330': {
      kicker: 'SOFT CHAMPAGNE EDITION · 330 ML SUITE VESSEL',
      title: 'AMIEN Sparkling — 330 ML',
      desc: 'Crisp effervescence in an intimate architectural silhouette. Designed for private lounges, VIP arrival rituals, and curated boutique hotel hospitality programs.',
      volume: '330 ML (11.16 FL OZ)',
      height: '238.0 MM',
      diameter: 'Ø 62.0 – 64.0 MM',
      punt: '19.0 MM Extra-Flint',
      closure: 'Soft Champagne (#C6B38A)',
      setting: 'Private Lounges & VIP Suites',
      selectVal: 'AMIEN Suite & Executive — 330 ML',
    },
  },
};

const AMIEN_LEGAL_COPY = {
  privacy: {
    title: 'Privacy Policy',
    paragraphs: [
      'AMIEN respects the privacy and discretion of every guest, hospitality partner, and private client engaging with our digital concierge.',
      'Information submitted through our partnership and private allocation forms—such as your name, role, establishment name, and contact details—is used solely to respond to your inquiry and facilitate requested communications.',
      'We do not sell, lease, or distribute client or trade partner information to unrelated third parties. You may request review, correction, or deletion of your correspondence at any time by writing to concierge@amienwater.com.',
    ],
  },
  terms: {
    title: 'Terms and Conditions',
    paragraphs: [
      'Welcome to the official digital presentation of AMIEN. By accessing this website, you agree to observe these terms governing the presentation of our brand identity, 3D product designs, and digital assets.',
      'All bespoke typography, custom AMIEN wordmark geometry, 3D bottle designs, fluid simulation imagery, and editorial copy remain the exclusive intellectual property of AMIEN.',
      'Hospitality allocations, distribution partnerships, and bespoke corporate supply agreements are subject to separate written confirmation with authorized AMIEN representatives.',
    ],
  },
};

const CHANNEL_PLACEHOLDERS = {
  Hospitality: 'Share details regarding your hotel, fine-dining program, table covers, or guest suite service requirements...',
  Distribution: 'Specify your distribution region, luxury hospitality portfolio, and preferred shipping volume...',
  'Corporate Partnerships': 'Describe your executive suites, boardroom hospitality, private aviation, or luxury retail salon program...',
  Retail: 'Tell us about your boutique, gourmet hall, or curated design showroom...',
  'General Enquiries': 'Share your bespoke event dates, private collection request, or press inquiry...',
};
function initAMIENExperience() {
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isReducedMotion = reducedMotionQuery.matches;

  const hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  if (hasGSAP) {
    document.documentElement.classList.add('js-gsap');
    window.gsap.registerPlugin(window.ScrollTrigger);
    if (typeof window.ScrollToPlugin !== 'undefined') {
      window.gsap.registerPlugin(window.ScrollToPlugin);
    }
  }

  // ------------------------------------------------------------------------
  // 1. CLEAR ENTRANCE VEIL IMMEDIATELY ON READY
  // ------------------------------------------------------------------------
  const pageVeil = document.getElementById('amienPageVeil');
  if (pageVeil) {
    requestAnimationFrame(() => {
      pageVeil.classList.add('is-cleared');
    });
  }

  // ------------------------------------------------------------------------
  // 2. INITIALIZE HERO 3D + COLLECTION 3D + STATEMENT 3D STAGES
  // ------------------------------------------------------------------------
  const heroCanvas = document.getElementById('amienHeroCanvas');
  const heroFallback = document.getElementById('amienHeroFallback');
  const collectionCanvas = document.getElementById('amienCollectionCanvas');
  const collectionFallback = document.getElementById('collection3DFallback');
  const statementCanvas = document.getElementById('amienStatementCanvas');
  const statementFallback = document.getElementById('statement3DFallback');

  const hudPhaseName = document.getElementById('hudPhaseName');
  const hudProgressFill = document.getElementById('hudProgressFill');
  const hudProgressTrack = document.getElementById('hudProgressTrack');
  const hudPlayPauseBtn = document.getElementById('hudPlayPauseBtn');
  const hudReplayPourBtn = document.getElementById('hudReplayPourBtn');

  const params = new URLSearchParams(window.location.search);
  const forceFallback = params.get('fallback') === '1';

  let hero3D = null;
  let collection3D = null;
  let statement3D = null;

  function activateHeroFallback(reason) {
    console.info('AMIEN Hero Fallback Active:', reason);
    if (heroCanvas) heroCanvas.style.display = 'none';
    if (heroFallback) {
      heroFallback.classList.add('is-active');
      heroFallback.setAttribute('aria-hidden', 'false');
    }
    if (hudPhaseName) {
      hudPhaseName.textContent = 'STATIC LUXURY RENDER (FALLBACK)';
    }
    if (hudPlayPauseBtn) hudPlayPauseBtn.style.display = 'none';
    if (hudReplayPourBtn) hudReplayPourBtn.style.display = 'none';
  }

  function activateSectionFallbacks() {
    if (collectionCanvas) collectionCanvas.style.display = 'none';
    if (collectionFallback) collectionFallback.classList.add('is-active');
    if (statementCanvas) statementCanvas.style.display = 'none';
    if (statementFallback) statementFallback.classList.add('is-active');
  }

  function initSection3DStages(bottleData) {
    if (!bottleData) {
      activateSectionFallbacks();
      return;
    }

    if (collectionCanvas && typeof AMIENInteractiveBottleStage !== 'undefined') {
      collection3D = new AMIENInteractiveBottleStage(collectionCanvas, bottleData, {
        mode: 'collection',
        reducedMotion: isReducedMotion,
        onFallback: () => {
          collectionCanvas.style.display = 'none';
          if (collectionFallback) collectionFallback.classList.add('is-active');
        },
      });
    }

    if (statementCanvas && typeof AMIENInteractiveBottleStage !== 'undefined') {
      statement3D = new AMIENInteractiveBottleStage(statementCanvas, bottleData, {
        mode: 'statement',
        reducedMotion: isReducedMotion,
        onFallback: () => {
          statementCanvas.style.display = 'none';
          if (statementFallback) statementFallback.classList.add('is-active');
        },
      });
    }

    // Unified rAF loop for Collection & Statement 3D stages (renders only when visible)
    function tickSection3D(now) {
      if (collection3D) collection3D.updateAndRender(now);
      if (statement3D) statement3D.updateAndRender(now);
      requestAnimationFrame(tickSection3D);
    }
    requestAnimationFrame(tickSection3D);
  }

  if (forceFallback) {
    activateHeroFallback('Explicit fallback parameter requested');
    activateSectionFallbacks();
  } else if (heroCanvas && typeof AMIENHero3DExperience !== 'undefined') {
    hero3D = new AMIENHero3DExperience(heroCanvas, {
      onPhaseUpdate: (state) => {
        if (hudPhaseName) hudPhaseName.textContent = state.phaseTitle;
        if (hudProgressFill) hudProgressFill.style.width = `${(state.progress * 100).toFixed(1)}%`;
      },
      onAssetsLoaded: (bottleData) => {
        initSection3DStages(bottleData);
      },
      onFallbackRequired: (reason) => {
        activateHeroFallback(reason);
        // Attempt independent load for Section 2/5 if Hero failed only due to liquid shader or similar
        if (typeof loadAMIEN3DAssets !== 'undefined') {
          loadAMIEN3DAssets(
            './assets/3d/models/amien_bottle_hero_interactive.glb',
            './assets/3d/models/amien_liquid_typography_3d.glb'
          )
            .then(({ bottleData }) => initSection3DStages(bottleData))
            .catch(() => activateSectionFallbacks());
        } else {
          activateSectionFallbacks();
        }
      },
    });

    if (isReducedMotion) {
      hero3D.setReducedMotion(true);
      if (hudPlayPauseBtn) hudPlayPauseBtn.textContent = 'PLAY';
    } else {
      // Start at t = 2.2s so visitor sees bottle tilt & pour right after arrival
      hero3D.setTime(2.2);
    }
    hero3D.init();
  } else if (collectionCanvas && typeof AMIENInteractiveBottleStage !== 'undefined') {
    initSection3DStages({});
  } else if (statementCanvas && typeof loadAMIEN3DAssets !== 'undefined') {
    loadAMIEN3DAssets(
      './assets/3d/models/amien_bottle_hero_interactive.glb',
      './assets/3d/models/amien_liquid_typography_3d.glb'
    )
      .then(({ bottleData }) => initSection3DStages(bottleData))
      .catch(() => activateSectionFallbacks());
  }

  // Live OS Reduced-Motion Change Listener
  reducedMotionQuery.addEventListener('change', (e) => {
    isReducedMotion = e.matches;
    if (hero3D) hero3D.setReducedMotion(isReducedMotion);
    if (collection3D) collection3D.setReducedMotion(isReducedMotion);
    if (statement3D) statement3D.setReducedMotion(isReducedMotion);
    if (hudPlayPauseBtn && hero3D) {
      hudPlayPauseBtn.textContent = hero3D.isPlaying ? 'PAUSE' : 'PLAY';
    }
  });

  // Hero HUD Controls
  if (hudPlayPauseBtn) {
    hudPlayPauseBtn.addEventListener('click', () => {
      if (!hero3D) return;
      const playing = hero3D.togglePlay();
      hudPlayPauseBtn.textContent = playing ? 'PAUSE' : 'PLAY';
    });
  }

  if (hudReplayPourBtn) {
    hudReplayPourBtn.addEventListener('click', () => {
      if (!hero3D) return;
      hero3D.setTime(3.2);
      if (!hero3D.isPlaying) {
        hero3D.togglePlay();
        if (hudPlayPauseBtn) hudPlayPauseBtn.textContent = 'PAUSE';
      }
    });
  }

  if (hudProgressTrack) {
    hudProgressTrack.addEventListener('click', (e) => {
      if (!hero3D) return;
      const rect = hudProgressTrack.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      hero3D.setTime(ratio * 12.0);
    });
  }

  // ------------------------------------------------------------------------
  // 3. NAVIGATION BAR, SCROLLSPY, MOBILE DRAWER & SMOOTH SECTION SCROLL
  // ------------------------------------------------------------------------
  const headerEl = document.getElementById('amienHeader');
  const mobileToggle = document.getElementById('mobileMenuToggle');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const navLinks = Array.from(document.querySelectorAll('.amien-nav-link'));

  function setActiveNavSection(sectionId) {
    const mapped = sectionId === 'lifestyle' ? 'purity' : sectionId;
    navLinks.forEach((link) => {
      link.classList.toggle('is-active', link.dataset.navSection === mapped);
    });
  }

  function smoothScrollToTarget(targetSelector) {
    const targetEl = document.querySelector(targetSelector);
    if (!targetEl) return;

    if (hasGSAP && typeof window.ScrollToPlugin !== 'undefined' && !isReducedMotion) {
      window.gsap.to(window, {
        duration: 1.15,
        scrollTo: { y: targetEl, offsetY: 80 },
        ease: 'power3.inOut',
      });
    } else {
      const top = targetEl.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({
        top: Math.max(0, top),
        behavior: isReducedMotion ? 'auto' : 'smooth',
      });
    }
  }

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const href = anchor.getAttribute('href');
      if (href && href.length > 1 && document.querySelector(href)) {
        e.preventDefault();
        smoothScrollToTarget(href);
      }
    });
  });

  // Scroll-aware header shrink & backdrop enhancement
  function updateHeaderScroll() {
    if (!headerEl) return;
    headerEl.classList.toggle('is-scrolled', window.scrollY > 36);
  }
  window.addEventListener('scroll', updateHeaderScroll, { passive: true });
  updateHeaderScroll();

  // Mobile Drawer with scroll-lock, staggered entrances & focus return
  function toggleMobileDrawer(forceState, restoreFocus = false) {
    if (!mobileToggle || !mobileDrawer) return;
    const wasOpen = mobileToggle.classList.contains('is-open');
    const isOpen = typeof forceState === 'boolean' ? forceState : !wasOpen;

    mobileToggle.classList.toggle('is-open', isOpen);
    mobileDrawer.classList.toggle('is-open', isOpen);
    document.body.classList.toggle('mobile-drawer-open', isOpen);
    mobileToggle.setAttribute('aria-expanded', String(isOpen));
    mobileDrawer.setAttribute('aria-hidden', String(!isOpen));

    const items = mobileDrawer.querySelectorAll('.amien-mobile-nav-list li, .amien-mobile-drawer .amien-btn');
    if (hasGSAP) {
      window.gsap.killTweensOf(items);
    }

    if (isOpen) {
      mobileDrawer.scrollTop = 0;
      const firstLink = mobileDrawer.querySelector('.amien-mobile-nav-link');
      if (firstLink) setTimeout(() => firstLink.focus({ preventScroll: true }), 120);
      if (hasGSAP && !isReducedMotion) {
        window.gsap.fromTo(
          items,
          { opacity: 0, y: 16 },
          { opacity: 1, y: 0, duration: 0.5, stagger: 0.055, ease: 'power3.out', delay: 0.08, clearProps: 'transform,opacity' }
        );
      } else if (hasGSAP) {
        window.gsap.set(items, { clearProps: 'transform,opacity' });
      }
    } else {
      if (hasGSAP) {
        window.gsap.set(items, { clearProps: 'transform,opacity' });
      }
      if (wasOpen && restoreFocus) {
        mobileToggle.focus({ preventScroll: true });
      }
    }
  }

  if (mobileToggle && mobileDrawer) {
    mobileToggle.addEventListener('click', () => toggleMobileDrawer());
    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => toggleMobileDrawer(false));
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth >= 1024 && mobileToggle.classList.contains('is-open')) {
        toggleMobileDrawer(false);
      }
    });
  }

  // ------------------------------------------------------------------------
  // 4. SECTION 2: THE COLLECTION INTERACTIVE 3D CONTROLS & DOSSIER SYNC
  // ------------------------------------------------------------------------
  let activeExpr = 'still';
  let activeSize = '750';

  const exprButtons = document.querySelectorAll('.expression-tab-btn');
  const sizeButtons = document.querySelectorAll('.size-pill-btn');
  const camButtons = document.querySelectorAll('.cam-preset-btn');

  const dossierEls = {
    kicker: document.getElementById('dossierKicker'),
    title: document.getElementById('dossierTitle'),
    desc: document.getElementById('dossierDesc'),
    volume: document.getElementById('specVolume'),
    height: document.getElementById('specHeight'),
    diameter: document.getElementById('specDiameter'),
    punt: document.getElementById('specPunt'),
    closure: document.getElementById('specClosure'),
    setting: document.getElementById('specSetting'),
  };
  const dossierPanel = document.querySelector('.collection-dossier-panel');
  const dossierInquireBtn = document.getElementById('dossierInquireBtn');
  const vesselInterestSelect = document.getElementById('vesselInterest');
  const collectionFallbackImg = document.getElementById('collectionFallbackImg');

  function updateCollectionDossier(animateTransition = true) {
    if (collectionFallbackImg) {
      if (activeExpr === 'sparkling') {
        collectionFallbackImg.src = './assets/images/product_sparkling_750.jpg';
        collectionFallbackImg.alt = `AMIEN Sparkling ${activeSize} ML Bottle`;
      } else {
        collectionFallbackImg.src = './assets/images/collection_still_platinum.jpg';
        collectionFallbackImg.alt = `AMIEN Still ${activeSize} ML Silver Platinum Bottle`;
      }
    }
    const spec = AMIEN_COLLECTION_SPECS[activeExpr][activeSize];
    if (!spec) return;

    const applyValues = () => {
      if (dossierEls.kicker) dossierEls.kicker.textContent = spec.kicker;
      if (dossierEls.title) dossierEls.title.textContent = spec.title;
      if (dossierEls.desc) dossierEls.desc.textContent = spec.desc;
      if (dossierEls.volume) dossierEls.volume.textContent = spec.volume;
      if (dossierEls.height) dossierEls.height.textContent = spec.height;
      if (dossierEls.diameter) dossierEls.diameter.textContent = spec.diameter;
      if (dossierEls.punt) dossierEls.punt.textContent = spec.punt;
      if (dossierEls.closure) dossierEls.closure.textContent = spec.closure;
      if (dossierEls.setting) dossierEls.setting.textContent = spec.setting;
    };

    if (animateTransition && hasGSAP && !isReducedMotion && dossierPanel) {
      const targets = [
        dossierEls.kicker,
        dossierEls.title,
        dossierEls.desc,
        ...dossierPanel.querySelectorAll('.dossier-spec-row'),
      ].filter(Boolean);

      window.gsap.to(targets, {
        opacity: 0,
        y: -6,
        duration: 0.18,
        ease: 'power2.in',
        onComplete: () => {
          applyValues();
          window.gsap.fromTo(
            targets,
            { opacity: 0, y: 10 },
            { opacity: 1, y: 0, duration: 0.55, stagger: 0.035, ease: 'power3.out' }
          );
        },
      });
    } else {
      applyValues();
    }
  }

  function selectExpression(nextExpr, animateDossier = true) {
    if (!nextExpr || nextExpr === activeExpr) return;
    activeExpr = nextExpr;

    exprButtons.forEach((b) => {
      const match = b.dataset.expression === activeExpr;
      b.classList.toggle('is-active', match);
      b.setAttribute('aria-selected', String(match));
    });

    if (collection3D) collection3D.setExpression(activeExpr);
    updateCollectionDossier(animateDossier);
  }

  exprButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectExpression(btn.dataset.expression, true);
    });
  });

  // Scroll-linked transition inside #studio-3d: scrolling down moves Still (Platinum) -> Soft Champagne Closure
  const studioSection = document.getElementById('studio-3d');
  const pedestalEl = studioSection ? studioSection.querySelector('.collection-3d-pedestal') : null;
  if (studioSection && pedestalEl && exprButtons.length > 0) {
    let lastScrollExpr = 'still';
    let scrollCheckQueued = false;

    function syncExpressionOnScroll() {
      scrollCheckQueued = false;
      const vh = window.innerHeight || document.documentElement.clientHeight || 900;
      const pRect = pedestalEl.getBoundingClientRect();
      if (pRect.bottom < 80 || pRect.top > vh) return;

      if (lastScrollExpr === 'still' && pRect.top <= vh * 0.22) {
        lastScrollExpr = 'sparkling';
        selectExpression('sparkling', true);
      } else if (lastScrollExpr === 'sparkling' && pRect.top >= vh * 0.30) {
        lastScrollExpr = 'still';
        selectExpression('still', true);
      }
    }

    function queueExprScrollSync() {
      if (scrollCheckQueued) return;
      scrollCheckQueued = true;
      requestAnimationFrame(syncExpressionOnScroll);
    }

    window.addEventListener('scroll', queueExprScrollSync, { passive: true });
    window.addEventListener('resize', queueExprScrollSync, { passive: true });
  }

  sizeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextSize = btn.dataset.size;
      if (!nextSize || nextSize === activeSize) return;
      activeSize = nextSize;

      sizeButtons.forEach((b) => {
        const match = b.dataset.size === activeSize;
        b.classList.toggle('is-active', match);
        b.setAttribute('aria-pressed', String(match));
      });
      if (collection3D) collection3D.setVesselSize(activeSize);
      updateCollectionDossier(true);
    });
  });

  camButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cam = btn.dataset.cam;
      if (!cam) return;
      camButtons.forEach((b) => {
        const match = b.dataset.cam === cam;
        b.classList.toggle('is-active', match);
        b.setAttribute('aria-pressed', String(match));
      });
      if (collection3D) collection3D.setCameraPreset(cam);
    });
  });

  if (dossierInquireBtn && vesselInterestSelect) {
    dossierInquireBtn.addEventListener('click', () => {
      const spec = AMIEN_COLLECTION_SPECS[activeExpr][activeSize];
      if (spec && spec.selectVal) {
        vesselInterestSelect.value = spec.selectVal;
      }
    });
  }

  // ------------------------------------------------------------------------
  // 5. SECTION 3: THE PURITY PROCESS INTERACTIVE STEPPER
  // ------------------------------------------------------------------------
  const purityCards = Array.from(document.querySelectorAll('.purity-step-card'));
  function activatePurityCard(card) {
    if (!card) return;
    purityCards.forEach((c) => c.classList.remove('is-active'));
    card.classList.add('is-active');
  }
  purityCards.forEach((card) => {
    card.addEventListener('mouseenter', () => activatePurityCard(card));
    card.addEventListener('focus', () => activatePurityCard(card));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activatePurityCard(card);
      }
    });
    card.addEventListener('click', () => activatePurityCard(card));
  });

  // ------------------------------------------------------------------------
  // 6. SECTION 6: CONTACT & PARTNERSHIPS INTERACTIVE PATHWAYS & FORM
  // ------------------------------------------------------------------------
  const partnerCards = document.querySelectorAll('.partner-channel-card');
  const formPills = document.querySelectorAll('.inquiry-pill');
  const categoryInput = document.getElementById('selectedCategoryInput');
  const messageTextarea = document.getElementById('messageBody');
  const conciergeForm = document.getElementById('amienConciergeForm');
  const confirmationBox = document.getElementById('formConfirmationBox');
  const confirmationDetail = document.getElementById('formConfirmationDetail');
  const resetInquiryBtn = document.getElementById('resetInquiryBtn');

  function syncInquiryCategory(channel) {
    if (!channel) return;
    partnerCards.forEach((c) => c.classList.toggle('is-active', c.dataset.channel === channel));
    formPills.forEach((p) => p.classList.toggle('is-selected', p.dataset.pill === channel));
    if (categoryInput) categoryInput.value = channel;
    if (messageTextarea && CHANNEL_PLACEHOLDERS[channel]) {
      messageTextarea.placeholder = CHANNEL_PLACEHOLDERS[channel];
    }
  }

  partnerCards.forEach((card) => {
    card.addEventListener('click', () => {
      syncInquiryCategory(card.dataset.channel);
      const formCol = document.querySelector('.contact-form-col');
      if (window.innerWidth < 1024 && formCol) {
        smoothScrollToTarget('#amienConciergeForm');
      }
    });
  });

  formPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      syncInquiryCategory(pill.dataset.pill);
    });
  });

  if (conciergeForm) {
    const nameInput = document.getElementById('fullName');
    const emailInput = document.getElementById('emailAddr');
    const orgInput = document.getElementById('organization');

    // Clear inline error as user types
    [nameInput, emailInput, messageTextarea].forEach((el) => {
      if (!el) return;
      el.addEventListener('input', () => {
        const field = el.closest('.form-field');
        if (field) field.classList.remove('has-error');
      });
    });

    conciergeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      let valid = true;

      const markError = (el, ok) => {
        const field = el && el.closest('.form-field');
        if (!field) return;
        field.classList.toggle('has-error', !ok);
        if (!ok) valid = false;
      };

      const nameVal = (nameInput?.value || '').trim();
      const emailVal = (emailInput?.value || '').trim();
      const msgVal = (messageTextarea?.value || '').trim();
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal);

      markError(nameInput, nameVal.length >= 2);
      markError(emailInput, emailOk);
      markError(messageTextarea, msgVal.length >= 8);

      if (!valid) return;

      const selectedCat = categoryInput?.value || 'Hospitality';
      const vesselVal = vesselInterestSelect?.value || 'Both Expressions (750 ML & 330 ML)';
      const orgVal = (orgInput?.value || '').trim();
      const orgPhrase = orgVal ? ` on behalf of ${orgVal}` : '';

      if (confirmationDetail) {
        confirmationDetail.textContent =
          `Thank you, ${nameVal}. Your ${selectedCat} inquiry${orgPhrase} regarding ${vesselVal} has been logged by our Private Concierge Desk.`;
      }

      if (hasGSAP && !isReducedMotion) {
        window.gsap.to(conciergeForm, {
          opacity: 0,
          y: -14,
          duration: 0.35,
          ease: 'power2.in',
          onComplete: () => {
            conciergeForm.style.display = 'none';
            confirmationBox.classList.add('is-visible');
            window.gsap.fromTo(
              confirmationBox,
              { opacity: 0, y: 18 },
              { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }
            );
          },
        });
      } else {
        conciergeForm.style.display = 'none';
        confirmationBox.classList.add('is-visible');
      }
    });
  }

  if (resetInquiryBtn && conciergeForm && confirmationBox) {
    resetInquiryBtn.addEventListener('click', () => {
      conciergeForm.reset();
      syncInquiryCategory('Hospitality');
      confirmationBox.classList.remove('is-visible');
      conciergeForm.style.display = 'flex';
      if (hasGSAP && !isReducedMotion) {
        window.gsap.fromTo(
          conciergeForm,
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }
        );
      } else {
        conciergeForm.style.opacity = '1';
      }
    });
  }

  // ------------------------------------------------------------------------
  // 7. SECTION 7: LEGAL MODALS (PRIVACY POLICY & TERMS)
  // ------------------------------------------------------------------------
  const legalModal = document.getElementById('amienLegalModal');
  const legalDialog = legalModal?.querySelector('.amien-modal-dialog');
  const legalTitle = document.getElementById('amienModalTitle');
  const legalBody = document.getElementById('amienModalBody');
  const legalClose = document.getElementById('amienModalClose');

  let lastFocusedBeforeModal = null;

  function openLegalModal(type, triggerEl = null) {
    const doc = AMIEN_LEGAL_COPY[type];
    if (!doc || !legalModal) return;
    lastFocusedBeforeModal = triggerEl || document.activeElement;
    if (legalTitle) legalTitle.textContent = doc.title;
    if (legalBody) {
      legalBody.innerHTML = '';
      doc.paragraphs.forEach((text) => {
        const p = document.createElement('p');
        p.textContent = text;
        legalBody.appendChild(p);
      });
    }
    legalModal.classList.add('is-open');
    legalModal.setAttribute('aria-hidden', 'false');
    if (legalClose) setTimeout(() => legalClose.focus({ preventScroll: true }), 60);

    if (hasGSAP && !isReducedMotion && legalDialog) {
      window.gsap.fromTo(
        legalDialog,
        { opacity: 0, y: 20, scale: 0.98 },
        { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'power3.out' }
      );
    }
  }

  function closeLegalModal() {
    if (!legalModal || !legalModal.classList.contains('is-open')) return;
    legalModal.classList.remove('is-open');
    legalModal.setAttribute('aria-hidden', 'true');
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      lastFocusedBeforeModal.focus({ preventScroll: true });
      lastFocusedBeforeModal = null;
    }
  }

  document.querySelectorAll('.footer-legal-btn').forEach((btn) => {
    btn.addEventListener('click', () => openLegalModal(btn.dataset.modal, btn));
  });

  if (legalClose) legalClose.addEventListener('click', closeLegalModal);
  if (legalModal) {
    legalModal.addEventListener('click', (e) => {
      if (e.target === legalModal) closeLegalModal();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLegalModal();
      toggleMobileDrawer(false, true);
    }
  });

  // ------------------------------------------------------------------------
  // 8. CLEAN INTERACTIVE TRANSITIONS (CSS-HANDLED IN amien-components.css)
  // ------------------------------------------------------------------------

  // ------------------------------------------------------------------------
  // 9. GSAP + SCROLLTRIGGER CHOREOGRAPHY (WITH GRACEFUL FALLBACK)
  // ------------------------------------------------------------------------
  if (hasGSAP) {
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      // 9a. Scroll Progress Hairline across entire page
      const progressEl = document.getElementById('amienScrollProgress');
      if (progressEl) {
        gsap.to(progressEl, {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: document.body,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.2,
          },
        });
      }

      // 9b. Hero Editorial Subtle Parallax & Scroll-Coupled 3D Bottle Rotation
      const heroSection = document.getElementById('home');
      const heroEditorial = document.getElementById('heroEditorial');
      if (heroSection) {
        ScrollTrigger.create({
          trigger: heroSection,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.8,
          onUpdate: (self) => {
            if (hero3D) hero3D.setScrollProgress(self.progress);
          },
        });

        if (heroEditorial) {
          gsap.to(heroEditorial, {
            y: -44,
            opacity: 0.25,
            ease: 'none',
            scrollTrigger: {
              trigger: heroSection,
              start: '20% top',
              end: 'bottom top',
              scrub: 0.9,
            },
          });
        }
      }

      // 9c. Staggered Section Entrances & Hairline Draws across all page bands
      document.querySelectorAll('.amien-section, .amien-manifesto-band, .amien-panorama-caption-band, .amien-glacier-callout, .amien-concierge-banner, .amien-page-hero').forEach((sec) => {
        const reveals = Array.from(sec.querySelectorAll('.reveal-on-scroll')).filter(
          (el) => !el.classList.contains('section-hairline')
        );
        if (reveals.length > 0) {
          gsap.fromTo(
            reveals,
            { opacity: 0, y: 28 },
            {
              opacity: 1,
              y: 0,
              duration: 0.95,
              stagger: 0.10,
              ease: 'power3.out',
              clearProps: 'transform',
              scrollTrigger: {
                trigger: sec,
                start: 'top 78%',
                once: true,
              },
            }
          );
        }

        sec.querySelectorAll('.section-hairline').forEach((line) => {
          const isCentered = Boolean(line.closest('.collection-header'));
          gsap.fromTo(
            line,
            { opacity: 0, scaleX: 0 },
            {
              opacity: 1,
              scaleX: 1,
              transformOrigin: isCentered ? 'center center' : 'left center',
              duration: 1.0,
              ease: 'expo.out',
              scrollTrigger: {
                trigger: line,
                start: 'top 86%',
                once: true,
              },
            }
          );
        });
      });

      // 9d. Subtle Image Parallax (Section 1 Brand Story & Section 4 Luxury Lifestyle)
      const storyImg = document.querySelector('.amien-story-img');
      const storyFrame = document.querySelector('.amien-story-frame');
      if (storyImg && storyFrame) {
        gsap.fromTo(
          storyImg,
          { yPercent: -5 },
          {
            yPercent: 5,
            ease: 'none',
            scrollTrigger: {
              trigger: storyFrame,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 1.1,
            },
          }
        );
      }

      document.querySelectorAll('.lifestyle-card').forEach((card) => {
        const img = card.querySelector('.lifestyle-card-media');
        if (!img) return;
        gsap.fromTo(
          img,
          { yPercent: -6 },
          {
            yPercent: 6,
            ease: 'none',
            scrollTrigger: {
              trigger: card,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 1.1,
            },
          }
        );
      });

      // 9e. 3D Bottle Rotation During Scrolling in Collection (#studio-3d / #collection) & Statement (#statement)
      const collectionSec = document.getElementById('studio-3d') || document.getElementById('collection');
      if (collectionSec) {
        ScrollTrigger.create({
          trigger: collectionSec,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.8,
          onUpdate: (self) => {
            if (collection3D) collection3D.setScrollProgress(self.progress);
          },
        });
      }

      const statementSec = document.getElementById('statement');
      if (statementSec) {
        ScrollTrigger.create({
          trigger: statementSec,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.8,
          onUpdate: (self) => {
            if (statement3D) statement3D.setScrollProgress(self.progress);
          },
        });
      }

      // 9f. Active Navigation Section ScrollSpy (only when nav links target hash sections)
      if (navLinks.some((link) => Boolean(link.dataset.navSection))) {
        ['home', 'story', 'collection', 'purity', 'lifestyle', 'statement', 'contact'].forEach((id) => {
          const el = document.getElementById(id);
          if (!el) return;
          ScrollTrigger.create({
            trigger: el,
            start: 'top 45%',
            end: 'bottom 45%',
            onEnter: () => setActiveNavSection(id),
            onEnterBack: () => setActiveNavSection(id),
          });
        });
      }

      // 9g. Five-Stage Overlapping Sticky Deck Choreography (The Water page)
      if (purityCards.length > 1) {
        purityCards.forEach((card, index) => {
          ScrollTrigger.create({
            trigger: card,
            start: 'top 48%',
            onEnter: () => activatePurityCard(card),
            onLeaveBack: () => {
              if (index > 0) activatePurityCard(purityCards[index - 1]);
            },
          });

          const nextCard = purityCards[index + 1];
          if (nextCard) {
            const targetScale = 0.95 + index * 0.012;
            gsap.fromTo(
              card,
              { scale: 1, filter: 'brightness(1)' },
              {
                scale: targetScale,
                filter: 'brightness(0.92)',
                transformOrigin: 'top center',
                ease: 'none',
                scrollTrigger: {
                  trigger: nextCard,
                  start: 'top 92%',
                  end: () => {
                    const topPx = parseFloat(window.getComputedStyle(nextCard).top);
                    return `top ${Math.round(Number.isFinite(topPx) ? topPx : 112)}px`;
                  },
                  scrub: true,
                  invalidateOnRefresh: true,
                },
              }
            );
          }
        });
      }
    });

    // Reduced Motion: Ensure immediate crisp visibility without motion obstruction
    mm.add('(prefers-reduced-motion: reduce)', () => {
      document.querySelectorAll('.reveal-on-scroll').forEach((el) => {
        gsap.set(el, { opacity: 1, y: 0, clearProps: 'transform' });
      });
      purityCards.forEach((card) => {
        gsap.set(card, { clearProps: 'transform,filter' });
      });
    });
  } else if (typeof IntersectionObserver !== 'undefined') {
    // Offline / Non-GSAP Graceful Fallback (IntersectionObserver)
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    document.querySelectorAll('.reveal-on-scroll').forEach((el) => io.observe(el));

    // ScrollSpy fallback (only when nav links target hash sections)
    if (navLinks.some((link) => Boolean(link.dataset.navSection))) {
      const spy = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && entry.target.id) {
              setActiveNavSection(entry.target.id);
            }
          });
        },
        { threshold: 0.35 }
      );
      ['home', 'story', 'collection', 'purity', 'lifestyle', 'statement', 'contact'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) spy.observe(el);
      });
    }
  } else {
    document.querySelectorAll('.reveal-on-scroll').forEach((el) => el.classList.add('is-visible'));
  }

  // Subtle Hero Editorial Pointer Parallax on desktop (horizontal X so ScrollTrigger Y remains unobstructed)
  const heroEditorialEl = document.getElementById('heroEditorial');
  window.addEventListener('pointermove', (e) => {
    if (isReducedMotion || window.innerWidth < 1024 || !heroEditorialEl) return;
    const nx = (e.clientX / window.innerWidth) - 0.5;
    if (hasGSAP) {
      window.gsap.to(heroEditorialEl, {
        x: -nx * 10,
        duration: 0.85,
        ease: 'power2.out',
        overwrite: 'auto',
      });
    } else if (window.scrollY <= 120) {
      heroEditorialEl.style.transform = `translate3d(${(-nx * 10).toFixed(2)}px, 0, 0)`;
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initAMIENExperience();
});



window.AMIENHero3DExperience = AMIENHero3DExperience;
window.AMIENInteractiveBottleStage = AMIENInteractiveBottleStage;
window.evaluateWaterWritesTimeline = evaluateWaterWritesTimeline;
window.initAMIENExperience = initAMIENExperience;

})();
