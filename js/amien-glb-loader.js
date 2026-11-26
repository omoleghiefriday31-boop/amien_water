/**
 * AMIEN Luxury Bottled Water — Stage 5 glTF 2.0 Binary (.glb) Parser & Asset Loader
 * Directly loads and parses:
 *  - `/assets/3d/models/amien_bottle_hero_interactive.glb`
 *  - `/assets/3d/models/amien_liquid_typography_3d.glb`
 * Extracting all named mesh primitives (`POSITION`, `NORMAL`, `TEXCOORD_0`, `indices`),
 * scene nodes (including `Bottle_Opening_Pour_Point` and `Pour_Lip_Spout_Edge`),
 * and embedded PNG PBR textures (`amien_label_basecolor.png`, `amien_label_normal.png`, etc.).
 */

export async function parseGLBBuffer(arrayBuffer) {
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

export async function loadAMIEN3DAssets(bottleGlbUrl, liquidGlbUrl) {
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
