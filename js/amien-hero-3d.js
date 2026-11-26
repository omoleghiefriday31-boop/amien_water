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

import { loadAMIEN3DAssets } from './amien-glb-loader.js';
import { evaluateWaterWritesTimeline } from '../assets/animation/amien_water_writes_engine.js';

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

export class AMIENHero3DExperience {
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
