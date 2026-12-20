// Loader for the reconstructed 3D berries (compact GLB: quantised mesh + WebP colour atlas).
import * as THREE from './three.module.min.js';
const cache = {};
let maxAniso = 8;
export function setMaxAnisotropy(n){ if (n > 0) maxAniso = Math.min(16, n); }
export function berryMaterial(tex){
  // Rich, vivid berry colours with crisp glossy chocolate highlights and zero milky wash-out
  const m = new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color(.32, .32, .32), emissive: new THREE.Color(1, 1, 1), emissiveMap: tex, emissiveIntensity: .84,
    roughness: .24, metalness: 0, envMapIntensity: .30 });
  m.toneMapped = false; return m;
}
export function leafMaterial(tex){
  const m = new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color(.36, .36, .36), emissive: new THREE.Color(1, 1, 1), emissiveMap: tex, emissiveIntensity: .78,
    roughness: .52, alphaTest: .45, side: THREE.DoubleSide, envMapIntensity: .22 });
  m.toneMapped = false; return m;
}
// a berry = its body mesh + crossed leaf cards (shared geometry/materials per flavour)
export function makeBerry(b){ const g = new THREE.Group(); b.parts.forEach((p, i) => { const me = new THREE.Mesh(p.geo, p.mat); me.castShadow = i === 0; me.receiveShadow = false; g.add(me); }); return g; }
function parse(buf){
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('not glb');
  const jl = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const bo = 20 + jl + 8, A = json.accessors, m = json.nodes[0].matrix, us = (json.extras && json.extras.uScale) || 1;
  const read = (ai, comps, stride) => {               // -> Float32Array (dequantised)
    const a = A[ai], v = json.bufferViews[a.bufferView], o = bo + (v.byteOffset || 0) + (a.byteOffset || 0), ct = a.componentType;
    const T = ct === 5122 ? Int16Array : ct === 5123 ? Uint16Array : ct === 5120 ? Int8Array : ct === 5121 ? Uint8Array : Float32Array;
    const st = stride || comps, src = new T(buf.slice(o, o + a.count * st * T.BYTES_PER_ELEMENT)), out = new Float32Array(a.count * comps);
    const k = !a.normalized ? 1 : ct === 5122 ? 1 / 32767 : ct === 5123 ? 1 / 65535 : ct === 5120 ? 1 / 127 : ct === 5121 ? 1 / 255 : 1;
    for (let i = 0; i < a.count; i++) for (let c = 0; c < comps; c++) out[i * comps + c] = src[i * st + c] * k;
    return out;
  };
  const prims = json.meshes[0].primitives.map((P, pi) => {
    const g = new THREE.BufferGeometry(), pos = read(P.attributes.POSITION, 3);
    for (let i = 0; i < pos.length; i += 3){ pos[i] = pos[i] * m[0] + m[12]; pos[i + 1] = pos[i + 1] * m[5] + m[13]; pos[i + 2] = pos[i + 2] * m[10] + m[14]; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (P.attributes.NORMAL !== undefined){ const nv = json.bufferViews[A[P.attributes.NORMAL].bufferView]; g.setAttribute('normal', new THREE.BufferAttribute(read(P.attributes.NORMAL, 3, nv.byteStride ? nv.byteStride : 3), 3)); }
    const uv = read(P.attributes.TEXCOORD_0, 2); if (pi === 0) for (let i = 0; i < uv.length; i += 2) uv[i] *= us;
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const ia = A[P.indices], iv = json.bufferViews[ia.bufferView], io = bo + (iv.byteOffset || 0);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(io, io + ia.count * 2)), 1));
    if (!g.attributes.normal) g.computeVertexNormals();
    g.computeBoundingBox(); g.computeBoundingSphere();
    const im = json.images[json.textures[json.materials[P.material].pbrMetallicRoughness.baseColorTexture.index].source], v = json.bufferViews[im.bufferView];
    return { geo: g, img: new Blob([new Uint8Array(buf, bo + (v.byteOffset || 0), v.byteLength)], { type: im.mimeType }), cutout: json.materials[P.material].alphaMode === 'MASK' };
  });
  return { prims, extras: json.extras || {} };
}
// Boost saturation & crispness in-place on the decoded WebP atlas so berries & leaves look vivid and appetizing
function enhanceAtlas(src, isLeaf){
  try {
    const w = src.width, h = src.height; if (!w || !h) return src;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0);
    const id = ctx.getImageData(0, 0, w, h), d = id.data;
    const sat = isLeaf ? 1.42 : 1.34, con = isLeaf ? 1.12 : 1.10, mid = 128;
    for (let i = 0; i < d.length; i += 4){
      if (d[i + 3] < 8) continue;
      let r = d[i], g = d[i + 1], b = d[i + 2];
      // contrast around mid-grey
      r = (r - mid) * con + mid; g = (g - mid) * con + mid; b = (b - mid) * con + mid;
      // saturation boost in luma space
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
      d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
      d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
    ctx.putImageData(id, 0, 0);
    if (src.close) src.close();
    return cv;
  } catch (e) { return src; }
}
async function blobTex(blob, clamp){
  let src;
  if (window.createImageBitmap){ try { src = await createImageBitmap(blob); } catch (e) { src = null; } }
  if (!src){ src = new Image(); src.src = URL.createObjectURL(blob); await src.decode(); }
  src = enhanceAtlas(src, clamp);
  const t = new THREE.Texture(src); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = maxAniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// -> Promise<{ geo, mat, extras }>; shared per flavour (one geometry + one material, reused by every berry of that flavour)
export function loadBerry(url){
  if (!cache[url]) cache[url] = fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(parse).then(async (p) => {
    const parts = await Promise.all(p.prims.map(async (q, i) => { const t = await blobTex(q.img, i > 0); return { geo: q.geo, mat: i === 0 ? berryMaterial(t) : leafMaterial(t) }; }));
    return { parts, geo: parts[0].geo, mat: parts[0].mat, extras: p.extras };
  });
  return cache[url];
}
