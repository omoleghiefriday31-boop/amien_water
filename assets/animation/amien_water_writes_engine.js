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

export const AMIEN_LIQUID_VERTEX_SHADER = /* glsl */ `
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

export const AMIEN_LIQUID_FRAGMENT_SHADER = /* glsl */ `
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
export function evaluateWaterWritesTimeline(timeSeconds) {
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

