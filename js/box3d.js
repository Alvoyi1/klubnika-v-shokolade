// Procedural 3D gift boxes for the «Собери набор» builder. Loaded lazily (only when the cart opens).
import * as THREE from './three.module.min.js';
import { RoomEnvironment } from './RoomEnvironment.js';
import { loadBerry, makeBerry } from './berry3d.js';
const MESH = (id) => new URL('../berries/' + id + '.glb', import.meta.url).href;

// real boxes (1 cm = 0.13 units); sizes from the shop photos
export const BOXES = {
  kraft20:   { name: 'Крафт с окном 20×12', shape: 'rect',  w: 2.6,   d: 1.56,  h: .52,  lidH: .27, out: '#c39a6b', inn: '#d6b487', lidC: '#c89f70', lid: 'lift', lidWin: .74, rough: .93 },
  kraft10:   { name: 'Мини крафт с окном',  shape: 'rect',  w: 1.3,   d: 1.04,  h: .455, lidH: .1,  out: '#c39a6b', inn: '#ecdcc3', innRough: .42, lidC: '#c89f70', lid: 'hinge', win: true, winK: .66, rough: .93 },
  goldheart: { name: 'Золотое сердце',      shape: 'heart', w: 2.795, d: 2.6,   h: .325, lidH: .33, lidRaise: .31, out: '#d2a64e', inn: '#e0b65a', metal: true, lid: 'lift', clearLid: true },
  redL:      { name: 'Красное сердце L',    shape: 'heart', w: 2.73,  d: 2.47,  h: .74,  lidH: .22, out: '#c3141c', inn: '#d42a31', lidC: '#c7161e', lid: 'lift', rough: .9 },
  redM:      { name: 'Красное сердце M',    shape: 'heart', w: 2.34,  d: 2.21,  h: .64,  lidH: .2,  out: '#c3141c', inn: '#d42a31', lidC: '#c7161e', lid: 'lift', rough: .9 },
  redS:      { name: 'Красное сердце S',    shape: 'heart', w: 2.015, d: 1.82,  h: .53,  lidH: .18, out: '#c3141c', inn: '#d42a31', lidC: '#c7161e', lid: 'lift', rough: .9 }
};

Object.keys(BOXES).forEach(k => { BOXES[k].id = k; });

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
  const gold = (c, r) => new THREE.MeshStandardMaterial({ color: c, metalness: .88, roughness: r, envMapIntensity: 1.35 });
  const outM = B.metal ? gold(B.out, .3) : paper(B.out, B.rough || .88), inM = B.metal ? gold(B.inn, .26) : paper(B.inn, B.innRough || .92);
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
  const clearM = () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .04, metalness: 0, transparent: true, opacity: .13, envMapIntensity: 1.8, clearcoat: 1, clearcoatRoughness: .04, depthWrite: false, side: THREE.DoubleSide });
  const lidM = B.clearLid ? clearM() : paper(B.lidC, B.rough || .88), lidInM = B.clearLid ? lidM : paper(B.inn, .92);
  if (B.win){
    // hinged flat lid with a clear window and a short front flap
    const wk = B.winK || .62, hole = outline({ ...B, w: B.w * wk, d: B.d * wk, shape: 'rect' }, 0);
    const top = new THREE.Mesh(extrude(toShape(lo, hole), .025, .006), lidM); top.castShadow = true; lidIn.add(top);
    const pane = new THREE.Mesh(flat(toShape(outline({ ...B, w: B.w * (wk + .02), d: B.d * (wk + .02), shape: 'rect' }, 0))), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .05, metalness: 0, transparent: true, opacity: .16, envMapIntensity: 1.6, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }));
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
    if (B.lidWin){                                     // catering box: the lid has a big clear window
      const hole = outline({ ...B, w: B.w * B.lidWin, d: B.d * (1 - (1 - B.lidWin) * B.w / B.d), shape: 'rect' }, 0);
      const cap = new THREE.Mesh(extrude(toShape(lo, hole), .022, .006), [capM, lidM]); cap.castShadow = true; lidIn.add(cap);
      const pane = new THREE.Mesh(flat(toShape(outline({ ...B, w: B.w * B.lidWin + .04, d: B.d * (1 - (1 - B.lidWin) * B.w / B.d) + .04, shape: 'rect' }, 0))), clearM()); pane.position.y = .01; lidIn.add(pane);
    } else {
      const cap = new THREE.Mesh(extrude(toShape(lo), .03, .012), [capM, lidM]); cap.castShadow = !B.clearLid; lidIn.add(cap);
      if (!B.clearLid){ const under = new THREE.Mesh(flat(toShape(li)), lidInM); under.rotation.x = Math.PI; under.position.y = -.002; lidIn.add(under); }
    }
    if (B.clearLid) rim.castShadow = false;
    if (B.ribbon){ const lb = new THREE.Mesh(extrude(toShape(outline(B, .044), outline(B, .028)), .05, .004), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .32, envMapIntensity: 1 })); lb.position.y = -B.lidH + .01; lidIn.add(lb); }
    lid.position.set(0, B.h + .02 + (B.lidRaise || 0), 0);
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


/* ---------- neat, non-overlapping layout of the places ----------
   Every berry lies in its own cup. A berry's footprint is an oriented rectangle (len along its axis, wid across);
   rows / rings are solved so that no footprint touches another one or the walls, with the largest berry size that fits. */
function rnd(k){ const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function foot(L, a){ return { len: L * Math.min(1.22, .68 + .58 * a), wid: L * .88 }; }     // measured on the real meshes (leaves included)
function rectPts(x, y, th, len, wid, pad = 0){
  const ux = Math.sin(th), uy = Math.cos(th), vx = uy, vy = -ux, hl = len / 2 + pad, hw = wid / 2 + pad;
  return [[x + ux * hl + vx * hw, y + uy * hl + vy * hw], [x + ux * hl - vx * hw, y + uy * hl - vy * hw], [x - ux * hl - vx * hw, y - uy * hl - vy * hw], [x - ux * hl + vx * hw, y - uy * hl + vy * hw]];
}
function polyGap(A, B){                              // >0: separation distance (along the best axis), <0: penetration depth (SAT, convex polygons)
  let best = -1e9;
  for (const P of [A, B]) for (let i = 0; i < P.length; i++){
    const j = (i + 1) % P.length, nx = P[j][1] - P[i][1], ny = P[i][0] - P[j][0], l = Math.hypot(nx, ny) || 1;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    A.forEach(q => { const d = (q[0] * nx + q[1] * ny) / l; a0 = Math.min(a0, d); a1 = Math.max(a1, d); });
    B.forEach(q => { const d = (q[0] * nx + q[1] * ny) / l; b0 = Math.min(b0, d); b1 = Math.max(b1, d); });
    best = Math.max(best, Math.max(b0 - a1, a0 - b1));
  }
  return best;
}
export { polyGap, outline };
export function hull2(pts){
  const P = pts.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]); if (P.length < 3) return P;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of P){ while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--){ const p = P[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  lo.pop(); up.pop(); return lo.concat(up);
}
let FPAD = 0;
function comps(n, r, mx, cur, out){ if (r === 0){ if (n === 0) out.push(cur.slice()); return; } for (let c = 1; c <= Math.min(mx, n - (r - 1)); c++){ if (cur.length && Math.abs(c - cur[cur.length - 1]) > 1) continue; cur.push(c); comps(n - c, r - 1, mx, cur, out); cur.pop(); } }
const PROF = [[1, .8], [.55, 1], [-.2, .9], [-1, .28]];            // berry footprint, convex: wide leaf crown -> tapering tip (u along the axis, v across; in half-length / half-width units)
function polyPts(x, y, th, len, wid, pad = 0){
  const ux = Math.sin(th), uy = Math.cos(th), vx = uy, vy = -ux, hl = len / 2 + pad, hw = wid / 2 + pad, out = [];
  PROF.forEach(([u, v]) => out.push([x + ux * u * hl + vx * v * hw, y + uy * u * hl + vy * v * hw]));
  for (let i = PROF.length - 1; i >= 0; i--){ const [u, v] = PROF[i]; out.push([x + ux * u * hl - vx * v * hw, y + uy * u * hl - vy * v * hw]); }
  return out;
}
function cellsFor(pat, L, a, fan, yc, kx, ky){
  const f = foot(L, a), px = f.wid * 1.03 * kx, gp = .012, rows = pat.map((cnt, r) => { const row = []; for (let i = 0; i < cnt; i++){ const x = (i - (cnt - 1) / 2) * px; row.push({ x, th: fan * x }); } return row; });
  const gaps = [];                                       // minimal row spacing: nest the tapering tips between the leaf crowns of the next row
  for (let r = 0; r + 1 < rows.length; r++){
    let lo = f.len * .35, hi = f.len * 1.6;
    for (let it = 0; it < 14; it++){ const mid = (lo + hi) / 2; let ok = true;
      for (const c of rows[r]){ for (const d of rows[r + 1]) if (polyGap(polyPts(c.x, 0, c.th, f.len, f.wid), polyPts(d.x, -mid, d.th, f.len, f.wid)) < gp){ ok = false; break; } if (!ok) break; }
      if (ok) hi = mid; else lo = mid; }
    gaps.push(hi * ky);
  }
  const total = gaps.reduce((t, g) => t + g, 0), cells = []; let y = yc + total / 2;
  rows.forEach((row, r) => { row.forEach(c => cells.push({ x: c.x, y, th: c.th })); if (r < gaps.length) y -= gaps[r]; });
  f.pad = FPAD; f.minGap = Math.min(...gaps, 9); return { cells, f };
}
function fits(lim, cells, f){ const pad = f.pad || 0; return cells.every(c => polyPts(c.x, c.y, c.th, f.len, f.wid, pad).every(q => inside(lim, q[0], q[1]))); }
function rowsLayout(B, cap, o){
  const lim = outline(B, -.09), pats = []; FPAD = B.shape === 'heart' ? .05 : .02;
  if (B.shape === 'rect'){ const n = Math.ceil(Math.sqrt(cap)); const rows = Math.ceil(cap / n), pat = []; for (let r = 0; r < rows; r++) pat.push(Math.min(n, cap - r * n)); pats.push(pat); }
  else for (let R = 3; R <= 5; R++) comps(cap, R, 5, [], pats);
  let best = null;
  for (const pat of pats){
    let jag = 0; for (let i = 1; i < pat.length; i++) jag += Math.abs(pat[i] - pat[i - 1]) > 1 ? 3 : Math.abs(pat[i] - pat[i - 1]) === 0 ? .6 : 0;   // neat: neighbouring rows differ by exactly one (staggered) or are equal
    const ok = L => { for (let k = -5; k <= 5; k++){ const yc = k * B.d * .05, r = cellsFor(pat, L, o.a, o.fan || 0, yc, 1, 1); if (fits(lim, r.cells, r.f)) return yc; } return null; };
    let lo = .2, hi = o.Lmax, found = null;
    if (ok(lo) === null) continue;
    for (let it = 0; it < 14; it++){ const mid = (lo + hi) / 2; if (ok(mid) !== null) lo = mid; else hi = mid; }
    const score = lo - jag * .004; if (!best || score > best.score) best = { pat, L: lo, yc: ok(lo), score };
  }
  if (!best) return null;
  let { pat, L, yc } = best, kx = 1, ky = 1;                // use the spare room: spread the rows / berries evenly
  for (let k = 1.02; k <= 1.8; k += .02){ const r = cellsFor(pat, L, o.a, o.fan || 0, yc, k, 1); if (fits(lim, r.cells, r.f)) kx = k; else break; }
  for (let k = 1.02; k <= 1.8; k += .02){ const r = cellsFor(pat, L, o.a, o.fan || 0, yc, kx, k); if (fits(lim, r.cells, r.f)) ky = k; else break; }
  const { cells, f } = cellsFor(pat, L, o.a, o.fan || 0, yc, kx, ky), px = f.wid * 1.03 * kx, py = f.minGap;
  return cells.map((c, k) => ({ x: c.x, y: c.y, th: c.th, a: o.a + (rnd(k + 3) - .5) * .05, roll: (rnd(k + 6) - .5) * .1, L, cr: Math.min(f.wid * 1.04, px, py) * .5 * .96, len: f.len, wid: f.wid, pat }));
}

function latticeLayout(B, cap, o){                     // staggered rows (like the heart photo): berries on a regular lattice, only the places inside the walls
  const lim = outline(B, -.09), cy0 = B.shape === 'heart' ? B.d * .04 : 0; FPAD = B.shape === 'heart' ? .04 : .02;
  for (let L = o.Lmax; L > .22; L *= .985){
    const f = foot(L, o.a), px = f.wid * 1.03; let lo = f.len * .35, hi = f.len * 1.6;
    const pr = (dy) => { const c = { x: 0, th: 0 }; return [-px / 2, px / 2].every(dx => polyGap(polyPts(0, 0, 0, f.len, f.wid), polyPts(dx, -dy, o.fan * dx, f.len, f.wid)) >= .012) && polyGap(polyPts(0, 0, 0, f.len, f.wid), polyPts(0, -dy * 2, 0, f.len, f.wid)) >= .012; };
    for (let it = 0; it < 14; it++){ const m = (lo + hi) / 2; if (pr(m)) hi = m; else lo = m; }
    const py = hi; let best = null;
    for (let sh = 0; sh < 12; sh++) for (const h0 of [0, .5]){
      const cells = [];
      for (let r = -8; r <= 8; r++){ const y = cy0 + (r + sh / 12) * py, h = (((r % 2) + 2) % 2 ? 1 - h0 : h0) % 1;
        for (let i = -9; i <= 9; i++){ const x = (i + h) * px, th = o.fan * x; if (polyPts(x, y, th, f.len, f.wid, FPAD).every(q => inside(lim, q[0], q[1]))) cells.push({ x, y, th }); } }
      if (cells.length >= cap && (!best || cells.length < best.length)) best = cells;
    }
    if (best){
      let ex = best.length - cap;
      while (ex > 0){ best.sort((p, q) => Math.hypot(q.x, q.y - cy0) - Math.hypot(p.x, p.y - cy0)); const c = best[0], m = best.findIndex(q => q !== c && Math.abs(q.y - c.y) < 1e-6 && Math.abs(q.x + c.x) < 1e-6);
        if (ex >= 2 && m > 0){ best.splice(m, 1); best.shift(); ex -= 2; } else { best.shift(); ex--; } }
      best.sort((p, q) => q.y - p.y || p.x - q.x);
      return best.map((c, k) => ({ x: c.x, y: c.y, th: c.th, a: o.a + (rnd(k + 3) - .5) * .05, roll: (rnd(k + 6) - .5) * .1, L, cr: Math.min(px, py) * .5 * .96, len: f.len, wid: f.wid }));
    }
  }
  return null;
}
function ringsLayout(B, cap, o){
  const R = B.w / 2 - .09;
  for (let L = o.Lmax; L > .22; L *= .98){
    const f = foot(L, o.a), len = f.len, wid = f.wid, gap = len * 1.03, rings = [];
    let r = R - Math.sqrt(Math.max(0, 1)) * 0; r = Math.sqrt(Math.max(0, (R * R) - (wid / 2) ** 2)) - len / 2 - .005;     // outermost ring: far corners touch the wall circle
    while (r - len / 2 > wid * .55 && rings.length < 2){
      const rin = r - len / 2, n = Math.floor(Math.PI / Math.asin(Math.min(1, wid * 1.04 / (2 * rin)))); rings.push({ r, n }); r -= gap;
    }
    const rest = r + len / 2 - (rings.length ? 0 : 0), cr = rings.length ? rings[rings.length - 1].r - len / 2 : R;
    const center = cr >= foot(L, .55).wid * .62 + .03;
    const total = rings.reduce((t, g) => t + g.n, 0) + (center ? 1 : 0);
    if (total >= cap){
      let ex = total - cap; const ns = rings.map(g => g.n);
      for (let k = 0; ex > 0; k++){ const i = k % rings.length; if (ns[i] > 3){ ns[i]--; ex--; } else if (k > 200) break; }
      const out = []; if (center){ const fc = foot(L, .55); out.push({ x: 0, y: 0, th: 0, a: .55, roll: 0, L, cr: Math.min(fc.wid, f.wid) * .5, len: fc.len, wid: fc.wid }); }
      rings.forEach((g, ri) => { for (let i = 0; i < ns[ri]; i++){ const t = (i + (ri % 2 ? .5 : 0)) / ns[ri] * Math.PI * 2; out.push({ x: Math.sin(t) * g.r, y: Math.cos(t) * g.r, th: t, a: o.a - ri * .12, roll: (rnd(i + ri * 9) - .5) * .1, L, cr: Math.min(wid * 1.07 / 2, g.r * Math.PI / ns[ri]) * .96 * (ri ? 1 : 1), len, wid }); } });
      return out.slice(0, cap).length === cap ? out.slice(0, cap) : null;
    }
  }
  return null;
}
const LAY = {
  window: { type: 'rows', a: 1.3, Lmax: 1.1, fan: 0 }, whitebox: { type: 'rows', a: 1.3, Lmax: 1.1, fan: 0 },
  whiteheart: { type: 'rows', a: 1.35, Lmax: 1.1, fan: .14 }, pinkheart: { type: 'rows', a: 1.35, Lmax: 1.1, fan: .14 },
  oval: { type: 'rows', a: 1.15, Lmax: 1.1, fan: .12 }, round: { type: 'rings', a: 1.0, Lmax: 1.1 }
};
const FIT = {"cubes":1,"dark":1,"milk":1,"milkcoco":0.963,"milkstripes":0.972,"pink":1,"pinkcoco":0.881,"white":0.979,"whitecoco":0.945,"whiteplain":0.976,"whitestripes":1};      // per-flavour scale: the widest decorations (coconut) are a touch smaller so every flavour shares one footprint
const PRE = {"kraft20:12":[{"x":-0.3193,"y":0.4925,"th":-1.6615,"a":1.507,"roll":0.029,"L":0.5966,"cr":0.215},{"x":0.9007,"y":0.4896,"th":-1.728,"a":1.512,"roll":0.031,"L":0.5966,"cr":0.215},{"x":0.2901,"y":0.4646,"th":-1.4201,"a":1.501,"roll":0.023,"L":0.5966,"cr":0.215},{"x":-0.9338,"y":0.4552,"th":-1.5697,"a":1.503,"roll":0.034,"L":0.5966,"cr":0.215},{"x":-0.3193,"y":0.0128,"th":-1.6624,"a":1.508,"roll":0.01,"L":0.5966,"cr":0.215},{"x":0.9003,"y":0.0081,"th":-1.7273,"a":1.506,"roll":0.031,"L":0.5966,"cr":0.215},{"x":0.2904,"y":-0.0131,"th":-1.3962,"a":1.511,"roll":-0.021,"L":0.5966,"cr":0.215},{"x":-0.9338,"y":-0.0223,"th":-1.5705,"a":1.51,"roll":0.017,"L":0.5966,"cr":0.215},{"x":-0.3187,"y":-0.4676,"th":-1.6802,"a":1.493,"roll":0.023,"L":0.5966,"cr":0.215},{"x":0.9007,"y":-0.473,"th":-1.7317,"a":1.491,"roll":-0.03,"L":0.5966,"cr":0.215},{"x":0.2901,"y":-0.493,"th":-1.4015,"a":1.51,"roll":-0.023,"L":0.5966,"cr":0.215},{"x":-0.9338,"y":-0.4997,"th":-1.5704,"a":1.504,"roll":-0.027,"L":0.5966,"cr":0.215}],"kraft10:4":[{"x":-0.3093,"y":0.2314,"th":-1.5708,"a":1.503,"roll":0.034,"L":0.55,"cr":0.198},{"x":0.2693,"y":0.2314,"th":-1.7517,"a":1.507,"roll":0.029,"L":0.55,"cr":0.198},{"x":-0.3093,"y":-0.2314,"th":-1.5708,"a":1.501,"roll":0.023,"L":0.55,"cr":0.198},{"x":0.2693,"y":-0.2314,"th":-1.7517,"a":1.512,"roll":0.031,"L":0.55,"cr":0.198}],"goldheart:11":[{"x":0.6528,"y":0.8555,"th":0,"a":1.307,"roll":0.029,"L":0.5644,"cr":0.203},{"x":-0.7469,"y":0.7079,"th":0,"a":1.293,"roll":0.023,"L":0.5644,"cr":0.203},{"x":0.0252,"y":0.4693,"th":-0.0229,"a":1.31,"roll":0.017,"L":0.5644,"cr":0.203},{"x":0.9234,"y":0.3137,"th":0,"a":1.303,"roll":0.034,"L":0.5644,"cr":0.203},{"x":-0.4036,"y":0.3052,"th":-0.1896,"a":1.306,"roll":0.031,"L":0.5644,"cr":0.203},{"x":0.4592,"y":0.3052,"th":0.1986,"a":1.301,"roll":0.023,"L":0.5644,"cr":0.203},{"x":-0.9131,"y":0.1757,"th":-0.06,"a":1.31,"roll":-0.023,"L":0.5644,"cr":0.203},{"x":-0.0408,"y":-0.11,"th":0,"a":1.308,"roll":0.01,"L":0.5644,"cr":0.203},{"x":-0.5253,"y":-0.2175,"th":-0.2,"a":1.304,"roll":-0.027,"L":0.5644,"cr":0.203},{"x":0.4302,"y":-0.28,"th":0.197,"a":1.312,"roll":0.031,"L":0.5644,"cr":0.203},{"x":0.001,"y":-0.6993,"th":0.02,"a":1.311,"roll":-0.021,"L":0.5644,"cr":0.203}],"redL:13":[{"x":-0.4275,"y":0.7741,"th":0.1776,"a":1.304,"roll":-0.027,"L":0.5152,"cr":0.185},{"x":0.3837,"y":0.7701,"th":0.1997,"a":1.312,"roll":0.031,"L":0.5152,"cr":0.185},{"x":0.799,"y":0.7341,"th":0,"a":1.303,"roll":0.034,"L":0.5152,"cr":0.185},{"x":-0.8516,"y":0.7112,"th":0,"a":1.291,"roll":-0.03,"L":0.5152,"cr":0.185},{"x":0.0934,"y":0.3639,"th":-0.1725,"a":1.311,"roll":-0.021,"L":0.5152,"cr":0.185},{"x":0.5186,"y":0.2762,"th":0.2,"a":1.31,"roll":0.017,"L":0.5152,"cr":0.185},{"x":-0.3556,"y":0.2531,"th":-0.03,"a":1.293,"roll":0.023,"L":0.5152,"cr":0.185},{"x":0.9194,"y":0.1687,"th":0.151,"a":1.307,"roll":0.029,"L":0.5152,"cr":0.185},{"x":-0.7759,"y":0.1386,"th":0,"a":1.308,"roll":0.031,"L":0.5152,"cr":0.185},{"x":-0.0544,"y":-0.1097,"th":0.1859,"a":1.306,"roll":0.031,"L":0.5152,"cr":0.185},{"x":-0.4574,"y":-0.2565,"th":-0.152,"a":1.31,"roll":-0.023,"L":0.5152,"cr":0.185},{"x":0.4535,"y":-0.2599,"th":0.1987,"a":1.301,"roll":0.023,"L":0.5152,"cr":0.185},{"x":0.1054,"y":-0.5913,"th":0.1949,"a":1.308,"roll":0.01,"L":0.5152,"cr":0.185}],"redM:10":[{"x":0.5391,"y":0.7409,"th":-0.0892,"a":1.303,"roll":0.034,"L":0.537,"cr":0.193},{"x":-0.6137,"y":0.7279,"th":-0.021,"a":1.304,"roll":-0.027,"L":0.537,"cr":0.193},{"x":-0.2749,"y":0.4034,"th":0.1989,"a":1.311,"roll":-0.021,"L":0.537,"cr":0.193},{"x":0.2431,"y":0.3919,"th":-0.1271,"a":1.312,"roll":0.031,"L":0.537,"cr":0.193},{"x":-0.8348,"y":0.2739,"th":-0.06,"a":1.293,"roll":0.023,"L":0.537,"cr":0.193},{"x":0.7885,"y":0.2694,"th":0.1256,"a":1.307,"roll":0.029,"L":0.537,"cr":0.193},{"x":-0.0154,"y":0.0049,"th":0.1997,"a":1.31,"roll":0.017,"L":0.537,"cr":0.193},{"x":0.4723,"y":-0.1022,"th":0.1999,"a":1.301,"roll":0.023,"L":0.537,"cr":0.193},{"x":-0.4429,"y":-0.1152,"th":-0.073,"a":1.306,"roll":0.031,"L":0.537,"cr":0.193},{"x":0.0123,"y":-0.5446,"th":0.0999,"a":1.308,"roll":0.01,"L":0.537,"cr":0.193}],"redS:7":[{"x":-0.426,"y":0.5432,"th":-0.1634,"a":1.308,"roll":0.01,"L":0.5014,"cr":0.181},{"x":0.3372,"y":0.5017,"th":0.1999,"a":1.303,"roll":0.034,"L":0.5014,"cr":0.181},{"x":-0.018,"y":0.2235,"th":-0.0692,"a":1.312,"roll":0.031,"L":0.5014,"cr":0.181},{"x":-0.5932,"y":0.1109,"th":-0.1988,"a":1.311,"roll":-0.021,"L":0.5014,"cr":0.181},{"x":0.5398,"y":0.0784,"th":0.1588,"a":1.307,"roll":0.029,"L":0.5014,"cr":0.181},{"x":-0.2034,"y":-0.2077,"th":-0.0867,"a":1.31,"roll":0.017,"L":0.5014,"cr":0.181},{"x":0.2085,"y":-0.2142,"th":0.1976,"a":1.301,"roll":0.023,"L":0.5014,"cr":0.181}]};      // v14: berry places copied from the layout photos (ref-v13), scaled to the real box sizes, grown to the largest size with no overlap
export function layoutSlots(B, cap){
  if (PRE[B.id + ':' + cap]) return PRE[B.id + ':' + cap].map(q => ({ ...q, len: 0, wid: 0 }));
  const o = LAY[B.id] || LAY.window, run = (c) => o.type === 'rings' ? ringsLayout(B, c, o) : B.shape === 'rect' ? rowsLayout(B, c, o) : latticeLayout(B, c, o); let S = run(cap);
  while (!S && cap > 1){ cap--; S = run(cap); }     // never silently overflow
  return S || [];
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
    const B = box ? box.B : BOXES.redL; let pts = [];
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
      lb.max.y = lb.min.y + (lb.max.y - lb.min.y) * .12; add(lb, [0], 0);          // the leaning lid may run off the top edge: the berries get the frame
    } else pts = [new THREE.Vector3(-1.5, 0, -1.5), new THREE.Vector3(1.5, 1.5, 1.5)];
    let ymin = 1e9, ymax = -1e9; pts.forEach(p => { ymin = Math.min(ymin, p.y); ymax = Math.max(ymax, p.y); });
    const cy = ymin + (ymax - ymin) * .38, tgt = new THREE.Vector3(0, cy, 0);
    let lo = 1, hi = 60;
    for (let k = 0; k < 26; k++){
      const d = (lo + hi) / 2; cam.position.set(0, cy + d * Math.sin(PITCH), d * Math.cos(PITCH)); cam.lookAt(tgt); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      let ok = true; for (const p of pts){ const q = p.clone().project(cam); if (Math.abs(q.x) > .93 || Math.abs(q.y) > .9 || q.z > 1){ ok = false; break; } }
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
  function makeSlots(B, cap){ return layoutSlots(B, cap); }
  const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 10, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.55, 'rgba(255,170,205,.0)'); g.addColorStop(.78, 'rgba(255,120,175,.95)'); g.addColorStop(1, 'rgba(255,120,175,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const RINGM = new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, opacity: .8, toneMapped: false });
  const meshes = {};                                   // flavour -> Promise<berry> (shared geometry + material)
  function getMesh(id){ return meshes[id] || (meshes[id] = loadBerry(MESH(id)).catch(e => { console.warn('berry mesh', id, e); return null; })); }
  let slots = [], slotG = [], pearlsM = null, cap = 12;
  function buildSlots(){
    slotG.forEach(g => root.remove(g)); slotG = []; if (pearlsM){ root.remove(pearlsM); pearlsM = null; }
    if (!box) return; const B = box.B, floorY = B.tissueC ? .07 : (B.lidWin || B.win ? .02 : .03);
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
      const N = 26, geo = new THREE.SphereGeometry(.034, 14, 10), m = new THREE.MeshPhysicalMaterial({ color: '#f07aa5', roughness: .25, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1 });
      const im = new THREE.InstancedMesh(geo, m, N), M4 = new THREE.Matrix4(), R = B.w / 2 - .14; let k = 0, tries = 0;
      while (k < N && tries++ < 4000){
        const t = rnd(tries * 1.7) * Math.PI * 2, r = Math.sqrt(rnd(tries * 2.3 + 1)) * R, x = Math.sin(t) * r, y = Math.cos(t) * r;
        if (slots.some(q => Math.hypot(q.x - x, q.y - y) < q.cr * .95)) continue;
        const sc = .8 + rnd(tries) * .5; M4.makeScale(sc, sc, sc).setPosition(x, floorY + .05 + (r / R) * .06, -y); im.setMatrixAt(k++, M4);
      }
      im.count = k; im.castShadow = true; root.add(im); pearlsM = im;
    }
  }
  function placeBerry(g, b, q, drop, id){                 // orient a 3D berry in its slot: decorated face up, leaves along th, resting in the cup
    const fit = FIT[id] || 1, o = makeBerry(b), H = b.geo.boundingBox.max.y - b.geo.boundingBox.min.y, sc = q.L * fit / H;
    o.scale.setScalar(sc);
    o.quaternion.setFromEuler(new THREE.Euler(-q.a, 0, 0, 'XYZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), q.roll));
    o.updateMatrix(); let mn = 1e9; const pa = b.geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pa.count; i += 3){ v.fromBufferAttribute(pa, i).applyMatrix4(o.matrix); mn = Math.min(mn, v.y); }
    o.userData.rest = -mn + .008; o.position.set(0, o.userData.rest + (drop ? 2.4 : 0), q.L * .09 * fit); o.userData.vy = 0; o.userData.drop = !!drop;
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
        if (b) placeBerry(g, b, slots[i], drop, want);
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
      box.lid.position.set(oz * e * Math.sin(a), (B.h + .02 + (B.lidRaise || 0)) * (1 - e) + oy * e + arc, oz * e * Math.cos(a));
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
    // v15: berries stay in the scene while the lid closes; an opaque lid hides them by depth, windows and clear lids show them
    slotG.forEach(g => { g.visible = true; });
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
  return { setBox, setItems, toggleLid, start, stop, get lidOpen(){ return !!lidOpen; }, get boxId(){ return boxId; }, renderer, scene, cam, _state: () => ({ box: boxId, cap, berries: slotG.filter(g => g.userData.want).length, shown: slotG.filter(g => g.userData.want && g.visible && g.userData.berry && g.userData.berry.visible !== false).length, lid: lidT, rotY, tilt: tiltX }) ,
    tick(dt, r, tilt){ running = false; rotY = r; rotV = 0; tiltX = tilt || 0; lastInput = Tm; update(dt); },   // deterministic stepping (offline demo recording)
    pose(r, lid, tilt){ rotY = r; rotV = 0; tiltX = tilt || 0; root.rotation.set(tiltX, r, 0); if (lid !== undefined){ lidOpen = lidT = lid; applyLid(); }       slotG.forEach(g => { g.visible = true; const o = g.userData.berry; if (o){ o.position.y = o.userData.rest; o.userData.drop = false; } g.userData.ring.material.opacity = .7; }); lastInput = Tm + 1e6; root.updateMatrixWorld(true); renderer.render(scene, cam); },
    _cal(){ root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), v = new THREE.Vector3(), out = [];
      slotG.forEach((g, i) => { const o = g.userData.berry; if (!o || i > 3) return; const q = slots[i], ux = Math.sin(q.th), uy = Math.cos(q.th); let a0 = 1e9, a1 = -1e9, c0 = 1e9, c1 = -1e9;
        o.traverse(m => { if (!m.isMesh) return; const pa = m.geometry.attributes.position; for (let k = 0; k < pa.count; k++){ v.fromBufferAttribute(pa, k).applyMatrix4(m.matrixWorld).applyMatrix4(inv); const x = v.x - q.x, y = -v.z - q.y, al = x * ux + y * uy, cr = x * uy - y * ux; a0 = Math.min(a0, al); a1 = Math.max(a1, al); c0 = Math.min(c0, cr); c1 = Math.max(c1, cr); } });
        out.push({ len: +(a1 - a0).toFixed(3), mid: +((a1 + a0) / 2).toFixed(3), wid: +(c1 - c0).toFixed(3), cmid: +((c1 + c0) / 2).toFixed(3), L: q.L, a: q.a, predLen: +(q.len || 0).toFixed(3), predWid: +(q.wid || 0).toFixed(3) }); });
      return out; },
    _slots: () => slots.map(q => ({ x: +q.x.toFixed(3), y: +q.y.toFixed(3), th: +q.th.toFixed(2), a: +q.a.toFixed(2), L: +q.L.toFixed(3), cr: +q.cr.toFixed(3) })),
    _check(){                                           // real meshes. Bodies (no leaves): no pairwise overlap, inside the walls. Leaves: may overlap, small tolerance at the walls. Lid clearance.
      root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), v = new THREE.Vector3(), lim = outline(box.B, -.04), limL = outline(box.B, -.03), H = [];
      let top = -1e9, leafOut = [];
      slotG.forEach((g, i) => { const o = g.userData.berry; if (!o) return; const pts = [];
        o.children.forEach((m, mi) => { if (!m.isMesh) return; const pa = m.geometry.attributes.position;
          for (let k = 0; k < pa.count; k++){ v.fromBufferAttribute(pa, k).applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.y > top) top = v.y;
            if (mi === 0) pts.push([v.x, -v.z]); else if (!inside(limL, v.x, -v.z)) leafOut.push(i); } });
        H.push({ i, h: hull2(pts), cup: g.userData.cup }); });
      const overlaps = [], outside = []; let minGap = 1e9;
      for (let i = 0; i < H.length; i++){ if (H[i].h.some(q => !inside(lim, q[0], q[1]))) outside.push([H[i].i, H[i].h.filter(q => !inside(lim, q[0], q[1])).map(q => q.map(x => +x.toFixed(2))).slice(0, 2)]);
        for (let j = i + 1; j < H.length; j++){ const gp = polyGap(H[i].h, H[j].h); minGap = Math.min(minGap, gp); if (gp < -.004) overlaps.push([H[i].i, H[j].i, +gp.toFixed(3)]); } }
      const cupOver = []; slotG.forEach((g, i) => slotG.forEach((g2, j) => { if (j > i && Math.hypot(g.position.x - g2.position.x, g.position.z - g2.position.z) < (slots[i].cr + slots[j].cr) * .99) cupOver.push([i, j]); }));
      const lidY = box.B.h + (box.B.lidRaise || 0) + (box.B.win ? .012 : .02);
      return { h: box.B.h, lidH: box.B.lidH, n: H.length, overlaps, outside, leafOut: [...new Set(leafOut)], cupOver, minGap: +minGap.toFixed(3), top: +top.toFixed(3), lidY: +lidY.toFixed(3), clearance: +(lidY - top).toFixed(3) };
    },
    ready: () => slotG.length > 0 && slotG.every(g => g.userData.ready),
    get cap(){ return cap; },
    _layout: () => slotG.map(g => ({ x: +g.position.x.toFixed(2), z: +g.position.z.toFixed(2), rot: +g.rotation.y.toFixed(2), cup: !!g.userData.cup, filled: !!g.userData.want, mesh: !!g.userData.berry && g.userData.berry.children.length > 0, tris: g.userData.berry ? g.userData.berry.children.reduce((n, m) => n + m.geometry.index.count / 3, 0) : 0, up: g.userData.berry ? +(() => { const q = new THREE.Vector3(0, 0, 1).applyQuaternion(g.userData.berry.getWorldQuaternion(new THREE.Quaternion())); return q.y; })().toFixed(2) : null })) };
}
