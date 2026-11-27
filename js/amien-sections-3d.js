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

  vec3 colCharcoal  = vec3(0.161, 0.184, 0.192); // #292F31
  vec3 colMist      = vec3(0.686, 0.784, 0.824); // #AFC8D2
  vec3 colGlacier   = vec3(0.863, 0.918, 0.941); // #DCEAF0
  vec3 colPorcelain = vec3(0.973, 0.973, 0.961); // #F8F8F5
  vec3 colPlatinum  = vec3(0.784, 0.788, 0.773); // #C8C9C5
  vec3 colChampagne = vec3(0.776, 0.702, 0.541); // #C6B38A

  vec3 accentMetal = mix(colPlatinum, colChampagne, uSparklingMix);
  vec3 accentWater = mix(colMist, colGlacier, 0.45);

  if (uPartType == 2) {
    // Detachable Anodized Cap (Brushed Platinum Mist in Still -> Soft Champagne in Sparkling)
    float brush = sin(vLocalPos.y * 1900.0) * 0.035;
    float specL = pow(max(0.0, dot(N, H_left)), 28.0) * 0.65;
    float specR = pow(max(0.0, dot(N, H_right)), 24.0) * 0.55;
    float specT = pow(max(0.0, dot(N, H_top)), 44.0) * 0.45;
    float diff  = 0.52 + 0.32 * max(0.0, dot(N, L_top));
    float groove = (vLocalPos.y > 0.2793 && vLocalPos.y < 0.2808) ? 0.38 : 1.0;

    vec3 capCol = (accentMetal * (diff + brush) + colPorcelain * (specL + specR + specT)) * groove;
    outColor = vec4(clamp(capCol, 0.0, 1.0), 1.0);
    return;
  }

  if (uPartType == 3) {
    // Direct Ceramic Typography Etched into Light Extra-Flint Glass
    vec4 tex = texture(uLabelTex, vUv);
    if (tex.a < 0.04) discard;
    vec3 inkCol = mix(colCharcoal, vec3(0.42, 0.37, 0.26), uSparklingMix * 0.45);
    outColor = vec4(inkCol, tex.a * 0.88);
    return;
  }

  if (uPartType == 1) {
    // Daylight Internal Water Volume with Subtle Glacier Refraction
    float fresnelW = 0.0204 + 0.9796 * pow(1.0 - NdotV, 4.0);
    float specWL = pow(max(0.0, dot(N, H_left)), 76.0) * 0.85;
    float specWR = pow(max(0.0, dot(N, H_right)), 76.0) * 0.75;
    float meniscus = smoothstep(0.228, 0.2375, vLocalPos.y) * 0.55;
    vec3 waterCol = mix(colGlacier, colMist, fresnelW * 0.75 + meniscus * 0.5);
    waterCol = mix(waterCol, colCharcoal, fresnelW * 0.22);
    waterCol += vec3(1.0) * (specWL + specWR) * 0.45;
    float alphaW = clamp(0.14 + fresnelW * 0.38 + meniscus * 0.22 + (specWL + specWR) * 0.25, 0.0, 0.65);
    outColor = vec4(clamp(waterCol, 0.0, 1.0), alphaW);
    return;
  }

  // Extra-Flint Clear Daylight Glass Vessel (IOR = 1.52)
  float fresnel = 0.0425 + 0.9575 * pow(1.0 - NdotV, 3.8);
  float rimL = pow(max(0.0, dot(N, H_left)), 52.0) * 1.15;
  float rimR = pow(max(0.0, dot(N, H_right)), 46.0) * 1.05;
  float rimT = pow(max(0.0, dot(N, H_top)), 72.0) * 0.75;
  float sil  = pow(1.0 - NdotV, 2.8) * 0.82;

  float puntOptics = 0.0;
  if (vLocalPos.y < 0.028) {
    puntOptics = (1.0 - vLocalPos.y / 0.028) * (0.48 + 0.52 * sin(vLocalPos.x * 160.0 + uTime * 1.6));
  }

  // Subtle dark charcoal edge outline on bright Porcelain background + Glacier specular highlights
  vec3 glassCol = mix(colGlacier, colCharcoal * 0.85, sil * 0.72 + fresnel * 0.42);
  glassCol = mix(glassCol, accentWater, puntOptics * 0.42);
  glassCol += vec3(1.0) * (rimL + rimR + rimT) * 0.55;

  float alphaG = clamp(0.10 + fresnel * 0.58 + sil * 0.52 + (rimL + rimR + rimT) * 0.35 + puntOptics * 0.26, 0.0, 0.88);
  outColor = vec4(clamp(glassCol, 0.0, 1.0), alphaG);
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
      this.progEffervescence = this.compileProgram(VS_EFFERVESCENCE, FS_EFFERVESCENCE);

      const m = this.bottleData.meshesByName;
      this.vaos = {
        glass: this.buildVAO(m.AMIEN_Glass_Vessel),
        water: this.buildVAO(m.AMIEN_Internal_Water),
        cap:   this.buildVAO(m.AMIEN_Silver_Cap),
        label: this.buildVAO(m.AMIEN_Brand_Label),
      };

      // Upload embedded label texture
      this.labelTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.labelTex);
      const img = this.bottleData.images[0] && this.bottleData.images[0].image;
      if (img) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      } else {
        gl.texImage2D(
          gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
          new Uint8Array([245, 248, 250, 255])
        );
      }

      // Build particle seeds for rising effervescence & concentric floor caustics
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

  setExpression(expr) {
    this.targetSparklingMix = expr === 'sparkling' ? 1.0 : 0.0;
    if (!this.reducedMotion) {
      this.targetRotY += Math.PI * 0.5; // Graceful 90-degree showcase turn
    }
    this.pauseDriftUntil = performance.now() + 2600;
  }

  setVesselSize(sizeCode) {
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

    const floatY = this.reducedMotion ? 0.0 : Math.sin(this.time * 1.1) * 0.003;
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

    // 1. Floor Concentric Caustic Particles
    gl.depthMask(false);
    gl.useProgram(this.progEffervescence);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progEffervescence, 'uModelMatrix'), false, modelMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progEffervescence, 'uViewMatrix'), false, viewMat);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.progEffervescence, 'uProjMatrix'), false, projMat);
    gl.uniform1f(gl.getUniformLocation(this.progEffervescence, 'uTime'), this.time);
    gl.uniform1f(gl.getUniformLocation(this.progEffervescence, 'uDpr'), this.dpr);
    gl.uniform1f(gl.getUniformLocation(this.progEffervescence, 'uSparklingMix'), this.sparklingMix);
    gl.uniform1i(gl.getUniformLocation(this.progEffervescence, 'uMode'), 1);
    gl.bindVertexArray(this.seedsVAO.vao);
    gl.drawArrays(gl.POINTS, 0, this.seedsVAO.count);

    // 2. Internal Water Volume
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

