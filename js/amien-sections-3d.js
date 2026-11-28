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

import { loadAMIEN3DAssets } from './amien-glb-loader.js';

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

export class AMIENInteractiveBottleStage {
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

