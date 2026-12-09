// Procedural 3D gift boxes for the «Собери набор» builder. Loaded lazily (only when the cart opens).
import * as THREE from './three.module.min.js';
import { RoomEnvironment } from './RoomEnvironment.js';
import { loadBerry, makeBerry } from './berry3d.js';
const MESH = (id) => new URL('../berries/' + id + '.glb', import.meta.url).href;

export const BOXES = {
  window:     { name: 'Белая с окошком',  shape: 'rect',    w: 2.5, d: 2.5, h: .6, tissueC: '#f4b3c9', lidH: .1,  out: '#f6f5f2', inn: '#fbfaf7', lidC: '#f7f6f3', lid: 'hinge', win: true },
  whitebox:   { name: 'Белая классика',   shape: 'rect',    w: 2.5, d: 2.5, h: .42, tissueC: '#f4b3c9', lidH: .42, out: '#f8f7f4', inn: '#fdfcfa', lidC: '#f9f8f5', lid: 'lift' },
  round:      { name: 'Круглая шляпная',  shape: 'circle',  w: 2.5, d: 2.5, h: .8, tissueC: '#8d6450', tissueRise: 1.22, pearls: true, lidH: .3,  out: '#e8dccb', inn: '#efe5d7', lidC: '#eadfcf', lid: 'lift' },
  oval:       { name: 'Розовая овальная', shape: 'ellipse', w: 3.0, d: 2.0, h: .72, tissueC: '#f7d3de', tissueRise: 1.05, lidH: .3,  out: '#f3a7b9', inn: '#f7c3cf', lidC: '#f2a3b6', lid: 'lift', ribbon: true, pattern: true },
  pinkheart:  { name: 'Розовое сердце',   shape: 'heart',   w: 2.8, d: 2.5, h: .62, tissueC: '#f9d7e3', lidH: .3,  out: '#ec5f97', inn: '#f39abb', lidC: '#ee6a9f', lid: 'lift' },
  whiteheart: { name: 'Белое сердце',     shape: 'heart',   w: 2.8, d: 2.5, h: .62, tissueC: '#f4b3c9', lidH: .3,  out: '#f7f6f4', inn: '#fbfbfa', lidC: '#f8f7f5', lid: 'lift', tissue: true }
};

/* ---------- 2D outlines (shape space: x right, y = towards the back) ---------- */
function heartPts(n, w, d){
  const p = [];
  for (let i = 0; i < n; i++){
    const t = i / n * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    p.push([x, y]);
  }
  let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9; p.forEach(([x, y]) => { mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y); });
  const cy = (mny + mxy) / 2;
  return p.map(([x, y]) => [x / (mxx - mnx) * w, (y - cy) / (mxy - mny) * d]);
}
function outline(B, off, n = 160){            // off > 0 grows the outline, < 0 insets it
  const w = B.w / 2 + off, d = B.d / 2 + off, p = [];
  if (B.shape === 'circle' || B.shape === 'ellipse'){ for (let i = 0; i < n; i++){ const t = i / n * Math.PI * 2; p.push([Math.cos(t) * w, Math.sin(t) * d]); } }
  else if (B.shape === 'rect'){
    const r = Math.max(.01, .05 + off * .5), k = 10, c = [[w - r, d - r, 0], [-w + r, d - r, 1], [-w + r, -d + r, 2], [w - r, -d + r, 3]];
    c.forEach(([cx, cy, q]) => { for (let i = 0; i <= k; i++){ const t = (q + i / k) * Math.PI / 2; p.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } });
  } else {
    const s = heartPts(n, B.w, B.d), sx = (B.w + 2 * off) / B.w, sy = (B.d + 2 * off) / B.d;
    s.forEach(([x, y]) => p.push([x * sx, y * sy]));
  }
  return p;
}
function toShape(pts, holePts){
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  if (holePts) s.holes.push(new THREE.Path(holePts.slice().reverse().map(([x, y]) => new THREE.Vector2(x, y))));
  return s;
}
function inside(pts, x, y){ let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++){ const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function extrude(shape, depth, bevel = .012){
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * .8, bevelSegments: 2, curveSegments: 48, steps: 1 });
  g.rotateX(-Math.PI / 2); return g;               // shape XY -> ground XZ (shape y = back = -z), extrusion -> +Y
}
function flat(shape){ const g = new THREE.ShapeGeometry(shape, 48); g.rotateX(-Math.PI / 2); return g; }
function paper(color, rough = .88){ return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, envMapIntensity: .55 }); }

/* ---------- textures ---------- */
function patternTex(){                         // our own minimalist berry pattern (no third-party branding)
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#f2a3b6'; x.fillRect(0, 0, 256, 256);
  const dot = (cx, cy, s) => { x.save(); x.translate(cx, cy); x.scale(s, s);
    x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.moveTo(0, 12); x.bezierCurveTo(-9, 8, -12, 0, -11, -4); x.bezierCurveTo(-10, -9, -4, -10, 0, -7); x.bezierCurveTo(4, -10, 10, -9, 11, -4); x.bezierCurveTo(12, 0, 9, 8, 0, 12); x.fill();
    x.fillStyle = '#bfe6ff'; x.beginPath(); x.ellipse(0, -9, 2, 4, 0, 0, 7); x.fill(); x.restore(); };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) dot(32 + i * 64 + (j % 2) * 32, 32 + j * 64, .9);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.3, 1.3); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function blobTex(){ const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(60,10,30,.55)'); g.addColorStop(1, 'rgba(60,10,30,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; }

/* ---------- 3D berry impostors: every berry shows the frame of its own 360° turntable that matches the view angle ---------- */
function impMat(){
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uS: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 }, uO: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform vec2 uA, uB, uS; uniform float uT, uO; varying vec2 vUv;\n' +
      'void main(){ vec2 q = (vec2(.004) + vec2(vUv.x, 1.0 - vUv.y) * .992) * uS; vec4 a = texture2D(map, uA + q), b = texture2D(map, uB + q);\n' +
      '  float al = mix(a.a, b.a, uT); if (al < .06) discard; vec3 c = (a.rgb * a.a * (1.0 - uT) + b.rgb * b.a * uT) / max(al, 1e-3);\n' +
      '  gl_FragColor = vec4(c, al * uO);\n  #include <colorspace_fragment>\n}',
    transparent: true, depthWrite: true, side: THREE.DoubleSide
  });
}

/* ---------- fluted paper cup (тарталетка) ---------- */
let CUPG = null;
function cupGeo(){
  if (CUPG) return CUPG;
  const g = new THREE.CylinderGeometry(1, .74, 1, 96, 3, true); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++){ const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), r = 1 + .055 * Math.cos(a * 30) * (y + .5 + .25); p.setXYZ(i, x * r, y + .5, z * r); }
  g.computeVertexNormals(); CUPG = g; return g;
}
const CUPM = new THREE.MeshStandardMaterial({ color: '#fffaf7', roughness: .62, side: THREE.DoubleSide, envMapIntensity: .8 });
const CUPB = new THREE.CircleGeometry(.76, 48).rotateX(-Math.PI / 2);

/* ---------- box model ---------- */
function buildBox(B){
  const g = new THREE.Group(), T = .04;
  const outer = outline(B, 0), inner = outline(B, -T);
  const outM = paper(B.out), inM = paper(B.inn, .92);
  const wall = new THREE.Mesh(extrude(toShape(outer, inner), B.h), [outM, outM]); wall.castShadow = true; wall.receiveShadow = true; g.add(wall);
  // inner face colour: a thin inner liner
  const liner = new THREE.Mesh(extrude(toShape(outline(B, -T * .98), outline(B, -T - .004)), B.h - .01, 0), inM); liner.receiveShadow = true; g.add(liner);
  const floor = new THREE.Mesh(flat(toShape(outline(B, -T * .5))), inM); floor.position.y = .015; floor.receiveShadow = true; g.add(floor);
  const base = new THREE.Mesh(flat(toShape(outer)), outM); base.rotation.x = Math.PI; base.position.y = .001; g.add(base);
  if (B.ribbon){
    const band = new THREE.Mesh(extrude(toShape(outline(B, .014), outline(B, -.004)), .24, .006), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .32, metalness: .05, envMapIntensity: 1 }));
    band.position.y = .12; band.castShadow = true; g.add(band);
  }
  if (B.tissueC) g.add(tissue(B, inner));
  // lid
  const lid = new THREE.Group(), lidIn = new THREE.Group(); lid.add(lidIn);
  const lo = outline(B, .03), li = outline(B, .03 - T);
  const lidM = paper(B.lidC), lidInM = paper(B.inn, .92);
  if (B.win){
    // hinged flat lid with a clear window and a short front flap
    const hole = outline({ ...B, w: B.w * .62, d: B.d * .62, shape: 'rect' }, 0);
    const top = new THREE.Mesh(extrude(toShape(lo, hole), .025, .006), lidM); top.castShadow = true; lidIn.add(top);
    const pane = new THREE.Mesh(flat(toShape(outline({ ...B, w: B.w * .64, d: B.d * .64, shape: 'rect' }, 0))), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .05, metalness: 0, transparent: true, opacity: .16, envMapIntensity: 1.6, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }));
    pane.position.y = .012; lidIn.add(pane);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(B.w + .06, B.lidH, .02), lidM); flap.position.set(0, -B.lidH / 2, B.d / 2 + .03); flap.castShadow = true; lidIn.add(flap);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(.02, B.lidH * .8, B.d * .9), lidM); sideL.position.set(-B.w / 2 - .03, -B.lidH * .4, 0); lidIn.add(sideL);
    const sideR = sideL.clone(); sideR.position.x *= -1; lidIn.add(sideR);
    lidIn.position.set(0, 0, B.d / 2 + .03);          // pivot on the back edge
    lid.position.set(0, B.h + .012, -B.d / 2 - .03);
    lidIn.position.z = B.d / 2 + .03;
  } else {
    const rim = new THREE.Mesh(extrude(toShape(lo, li), B.lidH, .01), [lidM, lidM]); rim.castShadow = true; rim.position.y = -B.lidH; lidIn.add(rim);
    const capM = B.pattern ? new THREE.MeshStandardMaterial({ map: patternTex(), roughness: .85, envMapIntensity: .55 }) : lidM;
    const cap = new THREE.Mesh(extrude(toShape(lo), .03, .012), [capM, lidM]); cap.castShadow = true; lidIn.add(cap);
    const under = new THREE.Mesh(flat(toShape(li)), lidInM); under.rotation.x = Math.PI; under.position.y = -.002; lidIn.add(under);
    if (B.ribbon){ const lb = new THREE.Mesh(extrude(toShape(outline(B, .044), outline(B, .028)), .05, .004), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .32, envMapIntensity: 1 })); lb.position.y = -B.lidH + .01; lidIn.add(lb); }
    lid.position.set(0, B.h + .02, 0);
  }
  g.add(lid);
  return { group: g, lid, B };
}
function tissue(B, inner){
  // crumpled tissue paper: a radial sheet (smooth edge along the walls) with soft folds rising up the walls
  const edge = outline(B, -.045, 128), NA = edge.length, NR = 22, cx = 0, cy = B.shape === 'heart' ? B.d * .04 : 0, pos = [], idx = [];
  for (let r = 0; r <= NR; r++){
    const k = r / NR, e = Math.max(0, (k - .86) / .14), rise = (e * e * (3 - 2 * e)) * B.h * .9 * (B.tissueRise || 1);
    for (let i = 0; i < NA; i++){
      const [ex, ey] = edge[i], an = i / NA * Math.PI * 2;
      const x = cx + (ex - cx) * k, y = cy + (ey - cy) * k;
      const fold = (.05 * Math.sin(an * 13 + k * 4.0) + .03 * Math.sin(an * 29 - k * 7) + .018 * Math.sin(x * 21 + y * 15)) * (.12 + e * 1.1);
      const inw = e * .06 * (.5 + .5 * Math.sin(an * 13 + 1.3));                   // folds bulge inwards a little
      pos.push(x - (ex - cx) * inw * .15, .03 + rise + fold, -(y - (ey - cy) * inw * .15));
    }
  }
  for (let r = 0; r < NR; r++) for (let i = 0; i < NA; i++){
    const a = r * NA + i, b = r * NA + (i + 1) % NA, c = a + NA, d = b + NA; idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: B.tissueC || '#ffffff', roughness: .66, side: THREE.DoubleSide, envMapIntensity: .9 }));
  m.receiveShadow = true; m.castShadow = false; m.userData.tissue = true; return m;
}

/* ---------- berry arrangement ---------- */
function polyArea(P){ let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return Math.abs(a) / 2; }
function clampIn(P, p){                         // move a point back inside the polygon (nearest point on the edge)
  if (inside(P, p[0], p[1])) return;
  let best = 1e9, bx = p[0], by = p[1];
  for (let i = 0, j = P.length - 1; i < P.length; j = i++){
    const ax = P[j][0], ay = P[j][1], ex = P[i][0] - ax, ey = P[i][1] - ay, L = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - ay) * ey) / L)), qx = ax + ex * t, qy = ay + ey * t, d = (qx - p[0]) ** 2 + (qy - p[1]) ** 2;
    if (d < best){ best = d; bx = qx; by = qy; }
  }
  p[0] = bx; p[1] = by;
}
// spread n cups evenly over the whole floor (like berries packed edge to edge in the reference photo)
function relax(B, init, n){
  const A0 = polyArea(outline(B, -.05));
  let s = Math.sqrt(A0 / (n * .866)), P = outline(B, -.05 - s * .5);
  s = Math.min(.95, Math.sqrt(polyArea(P) / (n * .866)) * 1.16); P = outline(B, -.05 - s * .46);
  const pts = init.map(q => [q[0], q[1]]);
  if (n === 1){ pts[0] = [0, B.shape === 'heart' ? B.d * .06 : 0]; return { pts, s: Math.min(s, .8) }; }
  for (let it = 0; it < 220; it++){
    const k = it < 150 ? .5 : .25;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++){
      const a = pts[i], b = pts[j]; let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
      if (d < 1e-4){ dx = .01 * (i - j); dy = .01; d = Math.hypot(dx, dy); }
      if (d < s){ const m = (s - d) / d * k * .5; a[0] -= dx * m; a[1] -= dy * m; b[0] += dx * m; b[1] += dy * m; }
    }
    pts.forEach(p => clampIn(P, p));
  }
  let md = 1e9; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) md = Math.min(md, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]));
  pts.sort((p, q) => q[1] - p[1]);
  return { pts, s: Math.max(.2, Math.min(s, md * 1.04)) };
}

export function arrange(B, n){
  if (!n) return { pts: [], s: .6 };
  const inPts = outline(B, -.12), hex = B.shape !== 'rect';
  const cx = 0, cy = B.shape === 'heart' ? B.d * .06 : 0;
  for (let s = .9; s > .08; s *= .975){
    const c = [], r = s * .3, dy = hex ? s * .866 : s;
    for (let y = -B.d; y <= B.d; y += dy){
      const row = Math.round(y / dy), ox = hex && row % 2 ? s / 2 : 0;
      for (let x = -B.w + ox; x <= B.w; x += s){
        let ok = inside(inPts, x, y); for (let a = 0; ok && a < 6; a++) ok = inside(inPts, x + Math.cos(a) * r, y + Math.sin(a) * r);
        if (ok) c.push([x, y]);
      }
    }
    if (c.length >= n){
      c.sort((p, q) => Math.hypot(p[0] - cx, p[1] - cy) - Math.hypot(q[0] - cx, q[1] - cy));
      const sel = c.slice(0, n);
      return relax(B, sel, n);
    }
  }
  return { pts: [], s: .1 };
}

/* ---------- the viewer ---------- */
export function createViewer(canvas, opts = {}){
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(renderer), .04).texture; pm.dispose();
  const cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
  scene.add(new THREE.HemisphereLight('#ffffff', '#ffd6ec', .55));
  const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(2.6, 6, 3.2); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = sun.shadow.camera.bottom = -3.2; sun.shadow.camera.right = sun.shadow.camera.top = 3.2; sun.shadow.radius = 6; sun.shadow.bias = -.0008; sun.shadow.normalBias = .02; scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: .16 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const root = new THREE.Group(); scene.add(root);
  const loader = new THREE.TextureLoader(), texCache = {}, blob = blobTex();
  const sheetTex = (url, cb) => { let t = texCache[url]; if (t){ if (t.userData.ok) cb(t); else t.userData.cbs.push(cb); return t; }
    t = texCache[url] = new THREE.Texture(); t.userData = { ok: false, cbs: [cb] }; t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    const im = new Image(); im.decoding = 'async'; im.onload = () => { t.image = im; t.needsUpdate = true; t.userData.ok = true; t.userData.cbs.forEach(f => f(t)); t.userData.cbs = []; dirty = 2; }; im.src = url; return t; };
  const tex = (url) => texCache[url] || (texCache[url] = loader.load(url, () => { dirty = 2; }, undefined, () => {}), texCache[url].colorSpace = THREE.SRGBColorSpace, texCache[url].anisotropy = 4, texCache[url]);
  const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), FLAT = PLANE; let SEQ = 0; const _v = new THREE.Vector3();
  let box = null, boxId = null, berries = [], lidOpen = 1, lidT = 1, rotY = -.35, rotV = 0, tiltX = 0, drag = null, dirty = 2, items = [], lastInput = -9, running = false, tPrev = 0, Tm = 0, swap = 1;
  const PITCH = 1.12;                                  // ~59° looking down, like a photo of an open gift box
  function fit(){
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300; renderer.setSize(w, h, false); cam.aspect = w / h;
    const B = box ? box.B : BOXES.pinkheart; let pts = [];
    if (box){
      const keepT = lidT, keepR = rotY; lidT = 1; rotY = 0; applyLid(); root.updateMatrixWorld(true);
      const rr = root.rotation.y, rx = root.rotation.x, sc = root.scale.x; root.rotation.set(0, 0, 0); root.scale.setScalar(1); root.updateMatrixWorld(true);
      const bb = new THREE.Box3(); box.group.children.forEach(c => { if (c !== box.lid) bb.expandByObject(c); });
      const lb = new THREE.Box3().setFromObject(box.lid); lidT = keepT; rotY = keepR; applyLid(); root.rotation.set(rx, rr, 0); root.scale.setScalar(sc); root.updateMatrixWorld(true);
      const add = (b3, angs, top) => angs.forEach(an => { const ca = Math.cos(an), sa = Math.sin(an);
        [b3.min.x, b3.max.x].forEach(x => [b3.min.z, b3.max.z].forEach(z => [b3.min.y, b3.max.y + top].forEach(y => pts.push(new THREE.Vector3(x * ca + z * sa, y, -x * sa + z * ca))))); });
      const all = []; for (let a = 0; a < 16; a++) all.push(a / 16 * Math.PI * 2);
      const rad = Math.hypot(Math.max(-bb.min.x, bb.max.x), Math.max(-bb.min.z, bb.max.z)) * .93;     // corners of square boxes swing a bit outside the frame — fine
      all.forEach(an => [bb.min.y, bb.max.y + .2].forEach(y => pts.push(new THREE.Vector3(Math.cos(an) * rad, y, Math.sin(an) * rad))));
      lb.max.y = lb.min.y + (lb.max.y - lb.min.y) * .3; add(lb, [0], 0);          // the leaning lid may run off the top edge: the berries get the frame
    } else pts = [new THREE.Vector3(-1.5, 0, -1.5), new THREE.Vector3(1.5, 1.5, 1.5)];
    let ymin = 1e9, ymax = -1e9; pts.forEach(p => { ymin = Math.min(ymin, p.y); ymax = Math.max(ymax, p.y); });
    const cy = ymin + (ymax - ymin) * .38, tgt = new THREE.Vector3(0, cy, 0);
    let lo = 1, hi = 60;
    for (let k = 0; k < 26; k++){
      const d = (lo + hi) / 2; cam.position.set(0, cy + d * Math.sin(PITCH), d * Math.cos(PITCH)); cam.lookAt(tgt); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      let ok = true; for (const p of pts){ const q = p.clone().project(cam); if (Math.abs(q.x) > .9 || Math.abs(q.y) > .86 || q.z > 1){ ok = false; break; } }
      if (ok) hi = d; else lo = d;
    }
    cam.position.set(0, cy + hi * Math.sin(PITCH), hi * Math.cos(PITCH)); cam.lookAt(tgt); cam.updateProjectionMatrix(); dirty = 2;
  }
  function disposeObj(o){ o.traverse(m => { if (m.geometry) m.geometry.dispose(); const mm = Array.isArray(m.material) ? m.material : (m.material ? [m.material] : []); mm.forEach(x => { if (x.map && !Object.values(texCache).includes(x.map) && x.map !== blob) x.map.dispose(); x.dispose(); }); }); }
  function setBox(id, c){
    c = c || cap; if (id === boxId && c === cap) return; const changed = id !== boxId; boxId = id; cap = c;
    if (!changed){ slotG.forEach(g => root.remove(g)); slotG = []; layoutBerries(false); return; }
    slotG.forEach(g => root.remove(g)); slotG = []; if (pearlsM){ root.remove(pearlsM); pearlsM = null; }
    if (box){ const old = box.group; root.remove(old); disposeObj(old); }
    box = buildBox(BOXES[id]); root.add(box.group); swap = 0; fit(); layoutBerries(false); applyLid(); dirty = 2;
  }
  function rnd(k){ const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function leafDir(B, x, y, k){                     // leaf tops point up/outward, tips towards the centre/bottom (like the reference photo)
    let ax = 0, ay = B.shape === 'heart' ? -B.d * .55 : (B.shape === 'rect' ? -B.d * 1.6 : 0);
    let dx = x - ax, dy = y - ay; if (Math.hypot(dx, dy) < .15){ dx = 0; dy = 1; }
    return Math.atan2(dx, dy) * 1.25 + (rnd(k) - .5) * 1.7;   // angle from "towards the back", clockwise
  }
  /* ---------- fixed places per box ----------
     slot: x, y (shape space, y = back), th (where the leaves point, clockwise from the back), a (90° = lying, 0 = upright),
     roll (spin about the berry's own axis; small, so the decorated side stays on top), L (berry length incl. leaves), cr (cup radius) */
  function makeSlots(B, cap){
    const S = [];
    if (B.shape === 'rect'){                          // strict grid, every row the same way: tips forward, leaves to the back
      const n = Math.ceil(Math.sqrt(cap)), inner = B.w - .2, sp = inner / n;
      for (let r = 0; r < n; r++) for (let c = 0; c < n && S.length < cap; c++){
        const k = S.length; S.push({ x: -inner / 2 + sp * (c + .5), y: inner / 2 - sp * (r + .5) + sp * .12, th: (rnd(k + 11) - .5) * .14, a: 1.2 + rnd(k + 5) * .12, roll: (rnd(k + 2) - .5) * .4, L: sp * 1.3, cr: sp * .44 });
      }
    } else if (B.shape === 'circle'){                 // concentric rings, tilted outwards, decorated faces up
      const n1 = cap > 7 ? Math.round((cap - 1) * .36) : cap - 1, n2 = cap - 1 - n1, R = B.w / 2 - .1;
      const sp = Math.min(2 * Math.PI * R * .72 / Math.max(n2, 1), 2 * Math.PI * R * .36 / Math.max(n1, 1));
      S.push({ x: 0, y: 0, th: 0, a: .45, roll: 0, L: sp * 1.42, cr: sp * .46 });
      for (let i = 0; i < n1; i++){ const t = i / n1 * Math.PI * 2 + .3, r = R * .38; S.push({ x: Math.sin(t) * r, y: Math.cos(t) * r, th: t, a: .95 + rnd(i + 40) * .2, roll: (rnd(i + 3) - .5) * .5, L: sp * 1.42, cr: sp * .46 }); }
      for (let i = 0; i < n2; i++){ const t = i / n2 * Math.PI * 2, r = R * .76; S.push({ x: Math.sin(t) * r, y: Math.cos(t) * r, th: t + (rnd(i + 70) - .5) * .3, a: .9 + rnd(i + 50) * .3, roll: (rnd(i + 9) - .5) * .5, L: sp * 1.42, cr: sp * .46 }); }
    } else {
      const { pts, s: sp } = arrange(B, cap);
      pts.forEach(([x, y], k) => {
        if (B.shape === 'heart') S.push({ x, y, th: leafDir(B, x, y, k * 7 + 1), a: 1.42 + rnd(k + 8) * .1, roll: (rnd(k + 4) - .5) * .5, L: sp * 1.3, cr: sp * .46 });
        else S.push({ x, y, th: rnd(k * 3 + 1) * Math.PI * 2, a: .85 + rnd(k + 21) * .65, roll: (rnd(k + 6) - .5) * .7, L: sp * 1.27, cr: sp * .44 });   // oval: all directions, some half-upright
      });
    }
    // keep both ends of every berry inside the walls
    const lim = outline(B, -.1);
    S.forEach(q => {
      const reach = q.L * (.2 + .36 * Math.sin(q.a)), ux = Math.sin(q.th), uy = Math.cos(q.th);
      for (let k = 0; k < 16; k++){
        if (inside(lim, q.x + ux * reach, q.y + uy * reach) && inside(lim, q.x - ux * reach * .7, q.y - uy * reach * .7) && inside(lim, q.x + uy * q.cr, q.y - ux * q.cr) && inside(lim, q.x - uy * q.cr, q.y + ux * q.cr)) break;
        q.x *= .94; q.y = q.y * .94 + (B.shape === 'heart' ? B.d * .06 : 0) * .06;
      }
    });
    return S;
  }
  const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 10, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.55, 'rgba(255,170,205,.0)'); g.addColorStop(.78, 'rgba(255,120,175,.95)'); g.addColorStop(1, 'rgba(255,120,175,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const RINGM = new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, opacity: .8, toneMapped: false });
  const meshes = {};                                   // flavour -> Promise<berry> (shared geometry + material)
  function getMesh(id){ return meshes[id] || (meshes[id] = loadBerry(MESH(id)).catch(e => { console.warn('berry mesh', id, e); return null; })); }
  let slots = [], slotG = [], pearlsM = null, cap = 12;
  function buildSlots(){
    slotG.forEach(g => root.remove(g)); slotG = []; if (pearlsM){ root.remove(pearlsM); pearlsM = null; }
    if (!box) return; const B = box.B, floorY = B.tissueC ? .07 : .03;
    slots = makeSlots(B, cap);
    slots.forEach((q, i) => {
      const g = new THREE.Group(); g.position.set(q.x, floorY, -q.y); g.rotation.y = -q.th; g.userData.slot = i;
      const ch = q.cr * .42, cup = new THREE.Mesh(cupGeo(), CUPM); cup.scale.set(q.cr, ch, q.cr * .96); cup.castShadow = false; cup.receiveShadow = true;
      // the cup sits under the body (a bit towards the tip) of the lying berry
      cup.position.z = q.L * .1 * Math.sin(q.a); g.add(cup); const cb = new THREE.Mesh(CUPB, CUPM); cb.position.y = .004; cup.add(cb);
      const ring = new THREE.Mesh(PLANE, RINGM.clone()); ring.scale.set(q.cr * 1.8, 1, q.cr * 1.8); ring.position.set(0, ch + .012, cup.position.z); ring.renderOrder = 5; g.add(ring);
      g.userData.cup = cup; g.userData.ring = ring; g.userData.ch = ch; g.userData.want = null; g.userData.ready = true; root.add(g); slotG.push(g);
    });
    if (B.pearls){                                     // small pink sugar pearls between the berries (round box reference)
      const N = 46, geo = new THREE.SphereGeometry(.034, 14, 10), m = new THREE.MeshPhysicalMaterial({ color: '#f07aa5', roughness: .25, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1 });
      const im = new THREE.InstancedMesh(geo, m, N), M4 = new THREE.Matrix4(), R = B.w / 2 - .14; let k = 0, tries = 0;
      while (k < N && tries++ < 4000){
        const t = rnd(tries * 1.7) * Math.PI * 2, r = Math.sqrt(rnd(tries * 2.3 + 1)) * R, x = Math.sin(t) * r, y = Math.cos(t) * r;
        if (slots.some(q => Math.hypot(q.x - x, q.y - y) < q.cr * .95)) continue;
        const sc = .8 + rnd(tries) * .5; M4.makeScale(sc, sc, sc).setPosition(x, floorY + .05 + (r / R) * .06, -y); im.setMatrixAt(k++, M4);
      }
      im.count = k; im.castShadow = true; root.add(im); pearlsM = im;
    }
  }
  function placeBerry(g, b, q, drop){                 // orient a 3D berry in its slot: decorated face up, leaves along th, resting in the cup
    const o = makeBerry(b), H = b.geo.boundingBox.max.y - b.geo.boundingBox.min.y, sc = q.L / H;
    o.scale.setScalar(sc);
    o.quaternion.setFromEuler(new THREE.Euler(-q.a, 0, 0, 'XYZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), q.roll));
    o.updateMatrix(); let mn = 1e9; const pa = b.geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pa.count; i += 3){ v.fromBufferAttribute(pa, i).applyMatrix4(o.matrix); mn = Math.min(mn, v.y); }
    o.userData.rest = -mn + .012; o.position.set(0, o.userData.rest + (drop ? 2.4 : 0), 0); o.userData.vy = 0; o.userData.drop = !!drop;
    g.add(o); g.userData.berry = o; return o;
  }
  function layoutBerries(dropNew){
    if (!box) return;
    if (slotG.length !== cap || !slots.length) buildSlots();
    const list = []; items.forEach(it => { for (let k = 0; k < it.qty; k++) list.push(it.id); });
    slotG.forEach((g, i) => {
      const want = list[i] || null, have = g.userData.want || null;
      if (want === have) return;
      if (g.userData.berry){ g.remove(g.userData.berry); g.userData.berry = null; }
      g.userData.want = want; g.userData.ready = !want;
      if (!want) return;
      const tok = g.userData.tok = (g.userData.tok || 0) + 1, drop = dropNew && have === null;
      getMesh(want).then(b => {
        if (g.userData.tok !== tok || !g.parent) return;
        if (b) placeBerry(g, b, slots[i], drop);
        g.userData.ready = true; dirty = 2;
      });
    });
    dirty = 2;
  }
  function setItems(list, dropNew = true){ items = list.filter(x => x.qty > 0); layoutBerries(dropNew); }
  function applyLid(){
    if (!box) return; const B = box.B, t = lidT, e = t * t * (3 - 2 * t);
    if (B.lid === 'hinge'){ box.lid.rotation.x = -1.95 * e; }
    else {
      // lift the lid up, then lean it against the back of the box
      // closed pose -> lifted -> leaning against the back of the box, top facing the viewer
      const oy = B.d * .47 + .04, oz = -(B.d * .5 + B.d * .19 + B.lidH * .9 + .06), arc = Math.sin(e * Math.PI) * .7;
      // once open, the lid stays behind the box from the viewer's side (it never swings in front of the berries)
      const wr = Math.atan2(Math.sin(rotY), Math.cos(rotY)), a = -wr * e;
      box.lid.position.set(oz * e * Math.sin(a), (B.h + .02) * (1 - e) + oy * e + arc, oz * e * Math.cos(a));
      box.lid.rotation.order = 'YXZ'; box.lid.rotation.set(e * 1.18, a, 0);
    }
    dirty = 2;
  }
  function updImpostors(){}
  function toggleLid(open){ lidOpen = open === undefined ? (lidOpen ? 0 : 1) : (open ? 1 : 0); lastInput = Tm; start(); return lidOpen; }
  // drag to rotate
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, r: rotY, t: tiltX, id: e.pointerId }; lastInput = Tm; canvas.classList.add('grabbing'); start(); });
  addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; const nr = drag.r + dx * .011; rotV = (nr - rotY) * 30; rotY = nr; tiltX = Math.max(-.42, Math.min(.36, drag.t + dy * .006)); lastInput = Tm; dirty = 2; }, { passive: true });
  const end = e => { if (drag && (!e || e.pointerId === drag.id)){ drag = null; canvas.classList.remove('grabbing'); } };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  const ro = new ResizeObserver(fit); ro.observe(canvas);
  function frame(now){
    if (!running) return; requestAnimationFrame(frame);
    const rdt = Math.min(.25, (now - (tPrev || now)) / 1000); tPrev = now; update(rdt);
  }
  function update(rdt){
    const dt = Math.min(.05, rdt); Tm += dt;
    if (!drag){ rotY += rotV * dt; rotV *= Math.exp(-3 * dt); if (Tm - lastInput > 2.5){ rotY += dt * .22; } if (Tm - lastInput > 2.5) tiltX *= Math.exp(-1.2 * dt); }
    root.rotation.y = rotY; root.rotation.x = tiltX;
    if (Math.abs(lidT - lidOpen) > .001){ lidT += Math.sign(lidOpen - lidT) * Math.min(Math.abs(lidOpen - lidT), rdt * 1.4); } applyLid();
    const showB = box && (box.B.win || lidT > .32); slotG.forEach(g => { g.visible = showB; });
    swap = Math.min(1, swap + dt * 2.5); const sc = .9 + .1 * (1 - Math.pow(1 - swap, 3)); root.scale.setScalar(sc);
    let moving = false; const pulse = .45 + .35 * Math.sin(Tm * 3.2);
    slotG.forEach(g => { const o = g.userData.berry, empty = !g.userData.want;
      g.userData.ring.visible = empty; if (empty){ g.userData.ring.material.opacity = pulse; moving = true; }
      if (o && o.userData.drop){ moving = true; o.userData.vy -= 14 * dt; o.position.y += o.userData.vy * dt;
        if (o.position.y <= o.userData.rest){ o.position.y = o.userData.rest; o.userData.vy = -o.userData.vy * .28; if (Math.abs(o.userData.vy) < .4){ o.userData.vy = 0; o.userData.drop = false; } } } });
    if (moving) dirty = 2;
    updImpostors(); renderer.render(scene, cam);
  }
  function start(){ if (!running){ running = true; tPrev = 0; requestAnimationFrame(frame); } }
  function stop(){ running = false; }
  fit();
  return { setBox, setItems, toggleLid, start, stop, get lidOpen(){ return !!lidOpen; }, get boxId(){ return boxId; }, renderer, scene, cam, _state: () => ({ box: boxId, cap, berries: slotG.filter(g => g.userData.want).length, lid: lidT, rotY, tilt: tiltX }) ,
    tick(dt, r, tilt){ running = false; rotY = r; rotV = 0; tiltX = tilt || 0; lastInput = Tm; update(dt); },   // deterministic stepping (offline demo recording)
    pose(r, lid, tilt){ rotY = r; rotV = 0; tiltX = tilt || 0; root.rotation.set(tiltX, r, 0); if (lid !== undefined){ lidOpen = lidT = lid; applyLid(); } const showB = box && (box.B.win || lidT > .32);
      slotG.forEach(g => { g.visible = showB; const o = g.userData.berry; if (o){ o.position.y = o.userData.rest; o.userData.drop = false; } g.userData.ring.material.opacity = .7; }); lastInput = Tm + 1e6; root.updateMatrixWorld(true); renderer.render(scene, cam); },
    ready: () => slotG.length > 0 && slotG.every(g => g.userData.ready),
    get cap(){ return cap; },
    _layout: () => slotG.map(g => ({ x: +g.position.x.toFixed(2), z: +g.position.z.toFixed(2), rot: +g.rotation.y.toFixed(2), cup: !!g.userData.cup, filled: !!g.userData.want, mesh: !!g.userData.berry && g.userData.berry.children.length > 0, tris: g.userData.berry ? g.userData.berry.children.reduce((n, m) => n + m.geometry.index.count / 3, 0) : 0, up: g.userData.berry ? +(() => { const q = new THREE.Vector3(0, 0, 1).applyQuaternion(g.userData.berry.getWorldQuaternion(new THREE.Quaternion())); return q.y; })().toFixed(2) : null })) };
}
