// Procedural generic twin-jet. Original geometry, not a replica of any type.
// Axes: +X nose, +Y up, +Z right wing. Units are metres. s = station aft of the nose.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const LEN = 38;
export const GROUND_Y = -3.45;
export const X = (s) => LEN / 2 - s;

const NAVY = '#0a2c4e', GOLD = '#d4a017';

// station, top, bottom, half width
const PROFILE = [
  [0, -0.53, -0.57, 0.02], [0.06, -0.33, -0.78, 0.23], [0.2, -0.17, -0.96, 0.42], [0.5, 0.05, -1.2, 0.68],
  [1.0, 0.33, -1.44, 0.97], [1.6, 0.64, -1.61, 1.24], [2.2, 1.08, -1.73, 1.45], [2.8, 1.46, -1.81, 1.61],
  [3.6, 1.75, -1.88, 1.75], [4.6, 1.88, -1.93, 1.85], [6, 1.92, -1.95, 1.88], [12, 1.92, -1.95, 1.88],
  [18, 1.92, -1.95, 1.88], [24, 1.92, -1.93, 1.88], [27, 1.92, -1.6, 1.83], [30, 1.9, -0.86, 1.6],
  [33, 1.82, 0.04, 1.14], [36, 1.62, 0.78, 0.56], [37.5, 1.47, 1.06, 0.24], [38, 1.36, 1.18, 0.07],
];

// monotone cubic interpolation over the profile table
function tangents(col) {
  const n = PROFILE.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((PROFILE[i + 1][col] - PROFILE[i][col]) / (PROFILE[i + 1][0] - PROFILE[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return m;
}
const TAN = [null, tangents(1), tangents(2), tangents(3)];
export function prof(s) {
  s = Math.min(LEN, Math.max(0, s));
  let i = 0;
  while (i < PROFILE.length - 2 && s > PROFILE[i + 1][0]) i++;
  const a = PROFILE[i], b = PROFILE[i + 1], h = b[0] - a[0], t = (s - a[0]) / h, t2 = t * t, t3 = t2 * t;
  const f = (c) => (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * TAN[c][i] + (-2 * t3 + 3 * t2) * b[c] + (t3 - t2) * h * TAN[c][i + 1];
  const top = f(1), bot = f(2);
  return { c: (top + bot) / 2, h: Math.max(0.01, (top - bot) / 2), w: Math.max(0.01, f(3)), top, bot };
}
// a: 0 belly, PI/2 right side, PI crown, 3PI/2 left side
export function skin(s, a, k = 1) {
  const p = prof(s);
  return new THREE.Vector3(X(s), p.c - p.h * k * Math.cos(a), p.w * k * Math.sin(a));
}

function grid(rows, cols, fn, closed) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const [p, u, v] = fn(i, j); pos.push(p.x, p.y, p.z); uv.push(u, v);
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
    const a = i * cols + j, b = a + cols; idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (closed) { // weld normals along the seam
    const n = g.attributes.normal;
    for (let i = 0; i < rows; i++) {
      const a = i * cols, b = a + cols - 1;
      const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
    }
  }
  return g;
}
function flip(g) {
  const i = g.index.array;
  for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
  g.computeVertexNormals(); return g;
}
function orientOutward(g, centre) { // make sure faces point away from the centre line
  g.computeBoundingBox();
  const p = g.attributes.position, n = g.attributes.normal; let sum = 0;
  for (let i = 0; i < p.count; i++) {
    const c = centre(p.getX(i), p.getY(i), p.getZ(i));
    sum += (p.getX(i) - c[0]) * n.getX(i) + (p.getY(i) - c[1]) * n.getY(i) + (p.getZ(i) - c[2]) * n.getZ(i);
  }
  return sum < 0 ? flip(g) : g;
}

function fuselage() {
  const st = [];
  for (let i = 0; i <= 44; i++) st.push(6 * Math.pow(i / 44, 1.9));
  for (let i = 1; i <= 26; i++) st.push(6 + (i / 26) * 18);
  for (let i = 1; i <= 34; i++) st.push(24 + (i / 34) * 14);
  const C = 73;
  const g = grid(st.length, C, (i, j) => { const a = (j / (C - 1)) * Math.PI * 2; return [skin(st[i], a), st[i] / LEN, j / (C - 1)]; }, true);
  return orientOutward(g, (x) => [x, prof(LEN / 2 - x).c, 0]);
}

// sections: {s, y, z, c (chord), t (thickness ratio), n:[ny,nz] thickness direction}
function surface(sections, camber = 0.015) {
  const N = 22, loop = [];
  const th = (x) => 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  for (let i = 0; i <= N; i++) { const x = (1 + Math.cos((i / N) * Math.PI)) / 2; loop.push([x, 1]); }
  for (let i = 1; i <= N; i++) { const x = (1 - Math.cos((i / N) * Math.PI)) / 2; loop.push([x, -1]); }
  const dense = [];
  for (let i = 0; i < sections.length - 1; i++) for (let k = 0; k < 6; k++) {
    const a = sections[i], b = sections[i + 1], f = k / 6, m = (p, q) => p + (q - p) * f;
    dense.push({ s: m(a.s, b.s), y: m(a.y, b.y), z: m(a.z, b.z), c: m(a.c, b.c), t: m(a.t, b.t), n: [m(a.n[0], b.n[0]), m(a.n[1], b.n[1])], v: (i + f) / (sections.length - 1) });
  }
  dense.push({ ...sections.at(-1), v: 1 });
  const z0 = sections[0], z1 = sections.at(-1);
  const span = (d) => Math.hypot(d.y - z0.y, d.z - z0.z) / Math.hypot(z1.y - z0.y, z1.z - z0.z);
  const g = grid(dense.length, loop.length, (i, j) => {
    const d = dense[i], [x, sd] = loop[j], y = (sd * th(x) * d.t + camber * 4 * x * (1 - x)) * d.c;
    return [new THREE.Vector3(X(d.s + x * d.c), d.y + y * d.n[0], d.z + y * d.n[1]), x, span(d)];
  });
  // tip cap
  const tip = dense.at(-1), base = (dense.length - 1) * loop.length, idx = [...g.index.array];
  for (let j = 1; j < loop.length - 2; j++) idx.push(base, base + j, base + j + 1);
  g.setIndex(idx); void tip;
  return orientOutward(g, (x, y, z) => {
    let best = dense[0], bd = 1e9;
    for (const d of dense) { const q = Math.abs((y - d.y) * d.n[1] * -1 + (z - d.z) * d.n[0]); if (q < bd) { bd = q; best = d; } }
    return [x, best.y + camber * best.c * 0.6 * best.n[0], best.z + camber * best.c * 0.6 * best.n[1]];
  });
}
const mirror = (secs) => secs.map((q) => ({ ...q, z: -q.z, n: [q.n[0], -q.n[1]] }));

export const wingY = (z) => -1.2 + Math.max(0, Math.abs(z) - 1.6) * 0.105;
export const wingLE = (z) => 13.2 + (Math.abs(z) - 1.9) * 0.52;
const WING = [
  { s: 12.3, y: -1.25, z: 0.2, c: 8.9, t: 0.14, n: [1, 0] },
  { s: 13.2, y: -1.18, z: 1.9, c: 7.8, t: 0.135, n: [1, 0] },
  { s: 15.2, y: wingY(5.8), z: 5.8, c: 4.95, t: 0.118, n: [1, 0] },
  { s: 18.1, y: wingY(11.4), z: 11.4, c: 3.25, t: 0.105, n: [1, 0] },
  { s: 21.0, y: wingY(16.9), z: 16.9, c: 1.6, t: 0.1, n: [1, 0] },
  { s: 21.35, y: wingY(16.9) + 0.12, z: 17.35, c: 1.4, t: 0.095, n: [0.85, -0.5] },
  { s: 21.9, y: wingY(16.9) + 0.62, z: 17.72, c: 1.12, t: 0.09, n: [0.35, -0.94] },
  { s: 23.1, y: wingY(16.9) + 2.35, z: 18.05, c: 0.58, t: 0.085, n: [0.12, -1] },
];
const HSTAB = [
  { s: 32.5, y: 1.0, z: 0.2, c: 4.1, t: 0.1, n: [1, 0] },
  { s: 34.6, y: 1.42, z: 3.6, c: 2.75, t: 0.095, n: [1, 0] },
  { s: 36.75, y: 1.86, z: 7.1, c: 1.35, t: 0.09, n: [1, 0] },
];
const FIN = [
  { s: 27.6, y: 1.6, z: 0, c: 9.0, t: 0.035, n: [0, 1] },
  { s: 30.4, y: 2.35, z: 0, c: 6.3, t: 0.07, n: [0, 1] },
  { s: 31.7, y: 3.4, z: 0, c: 5.25, t: 0.095, n: [0, 1] },
  { s: 36.0, y: 8.9, z: 0, c: 2.15, t: 0.09, n: [0, 1] },
];

function lathe(pts, s0, y, z, seg = 48) { // pts: [ds aft, r]
  const g = grid(pts.length, seg + 1, (i, j) => {
    const a = (j / seg) * Math.PI * 2;
    return [new THREE.Vector3(X(s0 + pts[i][0]), y + pts[i][1] * Math.sin(a), z + pts[i][1] * Math.cos(a)), j / seg, i / (pts.length - 1)];
  }, true);
  return g;
}
const ENG = { s: 11.9, y: -2.02, z: 4.95 };
const outward = (y, z) => (g) => orientOutward(g, (x) => [x, y, z]);

function ell(s, y, z, a, b, c, seg = 28) {
  const g = new THREE.SphereGeometry(1, seg, 18); g.scale(a, b, c); g.translate(X(s), y, z); return g;
}
function box(s, y, z, a, b, c, rot) {
  const g = new THREE.BoxGeometry(a, b, c); if (rot) g.rotateZ(rot); g.translate(X(s), y, z); return g;
}
function rod(p, q, r) {
  const d = new THREE.Vector3().subVectors(q, p), g = new THREE.CylinderGeometry(r, r, d.length(), 12);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); return g;
}

/* ---------- painted textures ---------- */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb, aniso) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
function paintFuselage(W, aniso) {
  const H = W / 4, col = canvas(W, H), rgh = canvas(W, H), c = col.getContext('2d'), r = rgh.getContext('2d');
  const px = (s) => (s / LEN) * W, py = (a) => (1 - a / (Math.PI * 2)) * H;
  const ang = (s, y) => { const p = prof(s); return Math.acos(Math.max(-1, Math.min(1, (p.c - y) / p.h))); }; // right side
  const poly = (ctx, pts, fill) => { ctx.beginPath(); pts.forEach(([s, a], i) => ctx[i ? 'lineTo' : 'moveTo'](px(s), py(a))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
  const both = (ctx, pts, fill) => { poly(ctx, pts, fill); poly(ctx, pts.map(([s, a]) => [s, Math.PI * 2 - a]), fill); };
  c.fillStyle = '#f4f6f8'; c.fillRect(0, 0, W, H);
  r.fillStyle = 'rgb(0,82,0)'; r.fillRect(0, 0, W, H);

  // grey belly, then a gold cheat line that climbs into the navy tail
  const line = (s) => { const base = -0.92; return s < 23 ? base : base + Math.pow((s - 23) / 9, 1.7) * 2.6; };
  for (const [off, fill] of [[0.16, GOLD], [0, NAVY]]) {
    const pts = [];
    for (let s = 0.0; s <= 38; s += 0.25) { const p = prof(s); pts.push([s, ang(s, Math.min(p.top, line(s) + off))]); }
    pts.push([38, 0], [0, 0]); both(c, pts, fill);
  }
  // panel lines
  c.strokeStyle = 'rgba(40,60,85,.20)'; c.lineWidth = W / 4096;
  for (let s = 3.9; s < 36; s += 2.55) { c.beginPath(); c.moveTo(px(s), 0); c.lineTo(px(s), H); c.stroke(); }
  for (const a of [0.55, 1.18, 2.15, 2.75]) for (const q of [a, Math.PI * 2 - a]) { c.beginPath(); c.moveTo(px(3.9), py(q)); c.lineTo(px(33), py(q)); c.stroke(); }
  c.beginPath(); c.moveTo(px(1.25), 0); c.lineTo(px(1.25), H); c.stroke(); // radome joint

  // cabin windows
  const wy = 0.42;
  const pane = (ctx, s, a, w, h, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(px(s) - w / 2, py(a) - h / 2, w, h, w * 0.42); ctx.fill(); };
  const wW = px(0.25), wH = (0.36 / (1.9 * Math.PI * 2)) * H;
  for (let s = 6.6; s < 29.6; s += 0.508) {
    if (Math.abs(s - 17.4) < 0.2) continue;
    const a = ang(s, wy);
    for (const q of [a, Math.PI * 2 - a]) {
      pane(c, s, q, wW * 1.5, wH * 1.32, '#d3d9e0'); pane(c, s, q, wW, wH, '#141c28'); pane(r, s, q, wW, wH, 'rgb(0,18,0)');
    }
  }
  // doors
  c.strokeStyle = 'rgba(35,52,75,.62)'; c.lineWidth = W / 2300;
  const door = (s, y0, y1, w) => {
    const a0 = ang(s, y0), a1 = ang(s, y1);
    for (const [p, q] of [[a0, a1], [Math.PI * 2 - a0, Math.PI * 2 - a1]]) {
      const yA = Math.min(py(p), py(q)), h = Math.abs(py(p) - py(q)); c.beginPath(); c.roundRect(px(s - w / 2), yA, px(w), h, px(0.12)); c.stroke();
    }
  };
  door(5.15, -0.72, 1.12, 0.86); door(30.9, -0.35, 1.25, 0.76); door(16.9, -0.1, 0.92, 0.5); door(17.9, -0.1, 0.92, 0.5);

  // flight deck glazing: dark surround plus panes with thin posts
  const g = (fn) => { fn(c, '#0d131c'); fn(r, 'rgb(0,14,0)'); };
  g((ctx, f) => {
    const P = Math.PI;
    both(ctx, [[1.72, P - 0.05], [2.5, P - 0.045], [2.62, P - 0.62], [1.98, ang(1.98, 0.42)]], f);
    both(ctx, [[2.05, ang(2.05, 0.41)], [2.68, P - 0.66], [3.12, ang(3.12, 1.08)], [3.02, ang(3.02, 0.44)]], f);
    both(ctx, [[3.1, ang(3.1, 0.46)], [3.2, ang(3.2, 1.06)], [3.62, ang(3.62, 0.98)], [3.72, ang(3.72, 0.56)]], f);
  });

  // titles (texture is mirrored on the right-hand side)
  const title = (a, sx, sy) => {
    c.save(); c.translate(px(10.6), py(a)); c.scale(sx, sy);
    c.font = `800 ${Math.round(H * 0.075)}px Archivo, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.scale(1.12, 1); const w = c.measureText('AV-IONICS').width; c.textAlign = 'left';
    let x = -w / 2; for (const [t, f] of [['AV', NAVY], ['-', GOLD], ['IONICS', NAVY]]) { c.fillStyle = f; c.fillText(t, x, 0); x += c.measureText(t).width; }
    c.restore();
  };
  const ta = ang(10.6, 1.22); title(ta, -1, 1); title(Math.PI * 2 - ta, 1, -1);
  return { map: tex(col, true, aniso), rough: tex(rgh, false, aniso) };
}
function paintWing(aniso) {
  const W = 512, H = 1024, k = canvas(W, H), c = k.getContext('2d');
  c.fillStyle = '#dfe3e8'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#c3c9d1'; c.fillRect(W * 0.12, 0, W * 0.53, H); // wing box
  c.fillStyle = '#eef1f4'; c.fillRect(0, 0, W * 0.055, H);
  c.strokeStyle = 'rgba(40,55,75,.55)'; c.lineWidth = 2;
  const ln = (x0, v0, x1, v1) => { c.beginPath(); c.moveTo(x0 * W, (1 - v0) * H); c.lineTo(x1 * W, (1 - v1) * H); c.stroke(); };
  ln(0.12, 0.1, 0.12, 0.94); ln(0.65, 0.1, 0.65, 0.94); ln(0.72, 0.1, 0.72, 0.66); ln(0.75, 0.68, 0.75, 0.9);
  for (const v of [0.1, 0.31, 0.5, 0.67, 0.91]) ln(0.65, v, 1, v);
  for (const v of [0.2, 0.36, 0.52, 0.68, 0.84]) ln(0, v, 0.12, v);
  c.strokeStyle = 'rgba(40,55,75,.2)'; for (let v = 0.14; v < 0.92; v += 0.065) ln(0.12, v, 0.65, v);
  c.fillStyle = NAVY; c.fillRect(0, 0, W, H * 0.055);
  return tex(k, true, aniso);
}
function paintFin(aniso) {
  const W = 1024, H = 1024, k = canvas(W, H), c = k.getContext('2d');
  c.fillStyle = NAVY; c.fillRect(0, 0, W, H);
  c.fillStyle = GOLD; c.beginPath(); c.moveTo(0, H * 0.5); c.lineTo(W, H * 0.2); c.lineTo(W, H * 0.13); c.lineTo(0, H * 0.43); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 3; c.beginPath(); c.moveTo(W * 0.7, 0); c.lineTo(W * 0.7, H * 0.8); c.stroke();
  return tex(k, true, aniso);
}
function paintFan() {
  const S = 512, k = canvas(S, S), c = k.getContext('2d'); c.translate(S / 2, S / 2);
  c.fillStyle = '#0c0f14'; c.beginPath(); c.arc(0, 0, S / 2, 0, 7); c.fill();
  for (let i = 0; i < 24; i++) {
    c.save(); c.rotate((i / 24) * Math.PI * 2);
    const g = c.createLinearGradient(0, -24, 0, 26); g.addColorStop(0, '#8d96a3'); g.addColorStop(0.6, '#39414d'); g.addColorStop(1, '#11151b');
    c.fillStyle = g; c.beginPath(); c.moveTo(60, -8); c.quadraticCurveTo(150, -34, S / 2 - 6, -22); c.lineTo(S / 2 - 6, 14); c.quadraticCurveTo(150, 4, 60, 10); c.fill(); c.restore();
  }
  return tex(k, true, 4);
}

/* ---------- assembly ---------- */
export function buildAircraft({ textureWidth = 4096, anisotropy = 8 } = {}) {
  const root = new THREE.Group(), solid = new THREE.Group(), ghost = new THREE.Group(), guts = new THREE.Group();
  root.add(solid, ghost, guts);
  const U = { uScan: { value: 30 }, uTime: { value: 0 }, uGlow: { value: 0 } };

  // the solid skin is cut away ahead of the scan plane, with a gold edge
  const clip = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uScan = U.uScan;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vPX;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPX = position.x;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPX;\nuniform float uScan;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vPX > uScan) discard;')
        .replace('#include <opaque_fragment>', 'outgoingLight += vec3(1.0,.62,.08) * smoothstep(.55, 0., uScan - vPX) * 2.2;\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'clip'; return m;
  };
  const std = (o) => clip(new THREE.MeshPhysicalMaterial({ roughness: 0.34, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.12, ...o }));
  const f = paintFuselage(textureWidth, anisotropy), wingT = paintWing(anisotropy);
  const M = {
    fus: std({ map: f.map, roughnessMap: f.rough, roughness: 1 }), wing: std({ map: wingT, roughness: 0.42, clearcoat: 0.3 }),
    fin: std({ map: paintFin(anisotropy) }), white: std({ color: '#f1f3f6' }), navy: std({ color: NAVY }),
    metal: std({ color: '#d5d9df', metalness: 1, roughness: 0.16, clearcoat: 0 }), dark: std({ color: '#10141a', roughness: 0.7, clearcoat: 0, side: THREE.DoubleSide }),
    hot: std({ color: '#6f6a66', metalness: 0.9, roughness: 0.42, clearcoat: 0, side: THREE.DoubleSide }), tyre: std({ color: '#15171a', roughness: 0.85, clearcoat: 0 }),
    strut: std({ color: '#c9ced5', metalness: 0.6, roughness: 0.35, clearcoat: 0 }),
  };
  const skinGeos = [];
  const add = (g, m, inGhost = true, parent = solid) => {
    const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; parent.add(me);
    if (inGhost) { const q = g.clone(); q.deleteAttribute('uv'); skinGeos.push(q); } return me;
  };
  add(fuselage(), M.fus);
  add(ell(17.3, -1.42, 0, 6.0, 0.82, 2.08, 40), M.navy);
  add(surface(WING), M.wing); add(surface(mirror(WING)), M.wing);
  add(surface(HSTAB, -0.005), M.white); add(surface(mirror(HSTAB), -0.005), M.white);
  add(surface(FIN, 0), M.fin);

  const fans = [];
  for (const sd of [1, -1]) {
    const { s, y } = ENG, z = ENG.z * sd, o = outward(y, z);
    add(o(lathe([[0.16, 0.985], [0.5, 1.07], [1.1, 1.13], [1.9, 1.12], [2.7, 1.03], [3.45, 0.87]], s, y, z)), M.navy);
    add(lathe([[0.42, 0.79], [0.2, 0.8], [0.05, 0.85], [0, 0.9], [0.04, 0.95], [0.16, 0.985]], s, y, z), new THREE.MeshPhysicalMaterial().copy(M.metal) && Object.assign(clip(M.metal.clone()), { side: THREE.DoubleSide }));
    add(lathe([[0.42, 0.79], [1.1, 0.8]], s, y, z), M.dark, false);
    add(lathe([[3.45, 0.87], [3.3, 0.8], [3.0, 0.62]], s, y, z), M.dark, false);
    add(o(lathe([[3.0, 0.64], [3.6, 0.58], [4.3, 0.44]], s, y, z)), M.hot);
    add(o(lathe([[4.1, 0.3], [4.6, 0.2], [5.05, 0.02]], s, y, z)), M.hot);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(0.8, 48), clip(new THREE.MeshStandardMaterial({ map: paintFan(), roughness: 0.4, metalness: 0.5 })));
    const g = fan.geometry; g.rotateY(Math.PI / 2); fan.position.set(0, y, z);
    g.translate(X(s + 0.95), 0, 0); solid.add(fan); fans.push(fan);
    add(o(lathe([[0.5, 0.01], [0.62, 0.12], [0.95, 0.25]], s, y, z, 24)), M.dark, false);
    // pylon
    add(surface([{ s: s + 1.0, y: y + 0.98, z, c: 4.2, t: 0.07, n: [0, 1] }, { s: s + 2.4, y: wingY(z) + 0.05, z, c: 4.0, t: 0.06, n: [0, 1] }], 0), M.white);
    // flap track fairings
    for (const fz of [3.6, 7.6, 10.6]) add(ell(wingLE(fz) + (fz < 5 ? 6.0 : 4.0 - (fz - 7) * 0.22), wingY(fz) - 0.2, fz * sd, 1.15, 0.17, 0.14, 14), M.white);
  }

  // the "modification": satcom radome and blade antennas on the crown
  add(ell(20.4, 1.93, 0, 1.75, 0.34, 0.62), M.white);
  for (const [s, up] of [[8.6, 1], [25.6, 1], [9.8, -1], [24.2, -1]]) {
    const y = up > 0 ? 1.88 : -1.9;
    add(surface([{ s, y, z: 0, c: 0.52, t: 0.12, n: [0, 1] }, { s: s + 0.26, y: y + 0.46 * up, z: 0, c: 0.26, t: 0.1, n: [0, 1] }], 0), M.white);
  }

  // landing gear
  const gear = new THREE.Group(); solid.add(gear); const wheels = [];
  const V = (s, y, z) => new THREE.Vector3(X(s), y, z);
  const wheel = (s, z, r, w) => {
    const g = new THREE.Group(); g.position.set(0, GROUND_Y + r, z);
    const t = new THREE.CylinderGeometry(r, r, w, 30); t.rotateX(Math.PI / 2);
    const h = new THREE.CylinderGeometry(r * 0.56, r * 0.56, w * 1.06, 8); h.rotateX(Math.PI / 2);
    const inner = new THREE.Group(); inner.add(new THREE.Mesh(t, matAt(M.tyre, s)), new THREE.Mesh(h, matAt(M.strut, s)));
    g.position.x = X(s); g.add(inner); gear.add(g); wheels.push({ o: inner, r });
  };
  // wheel meshes are not baked in aircraft coordinates, so they use unclipped materials
  const plain = new Map();
  function matAt(m) { if (!plain.has(m)) plain.set(m, new THREE.MeshStandardMaterial({ color: m.color, roughness: m.roughness, metalness: m.metalness })); return plain.get(m); }
  for (const sd of [1, -1]) {
    for (const dz of [-0.36, 0.36]) wheel(19.6, sd * 2.86 + dz, 0.56, 0.36);
    add(rod(V(19.6, GROUND_Y + 0.5, sd * 2.86), V(19.3, -1.2, sd * 2.75), 0.12), M.strut, false, gear);
    add(rod(V(19.5, GROUND_Y + 1.2, sd * 2.84), V(19.3, -1.5, sd * 1.3), 0.06), M.strut, false, gear);
    add(rod(V(19.6, GROUND_Y + 0.56, sd * 2.3), V(19.6, GROUND_Y + 0.56, sd * 3.42), 0.09), M.strut, false, gear);
    add(box(19.4, -2.0, sd * 3.0, 0.9, 1.3, 0.05), M.navy, false, gear);
    wheel(4.5, sd * 0.2, 0.35, 0.2);
    add(box(4.1, -2.05, sd * 0.42, 1.3, 0.5, 0.03), M.navy, false, gear);
  }
  add(rod(V(4.5, GROUND_Y + 0.35, 0), V(4.3, -1.6, 0), 0.08), M.strut, false, gear);
  add(rod(V(4.45, GROUND_Y + 1.0, 0), V(3.6, -1.7, 0), 0.04), M.strut, false, gear);
  gear.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  /* ---------- x-ray shell ---------- */
  const gGeo = mergeGeometries(skinGeos.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  const ghostMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uAlpha: { value: 1 } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vN,vV; varying float vPX; void main(){ vPX=position.x; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }',
    fragmentShader: `varying vec3 vN,vV; varying float vPX; uniform float uScan,uAlpha;
      void main(){ if(vPX<=uScan) discard; float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);
      float e=smoothstep(1.4,0.,vPX-uScan); vec3 c=mix(vec3(.42,.70,.98),vec3(1.,.72,.2),e);
      gl_FragColor=vec4(c,(.035+f*.62+e*.35)*uAlpha); }`,
  });
  const ghostMesh = new THREE.Mesh(gGeo, ghostMat); ghostMesh.renderOrder = 5; ghost.add(ghostMesh);

  const flat = (color, alpha, pulse) => new THREE.ShaderMaterial({
    uniforms: { ...U, uC: { value: new THREE.Color(color) }, uA: { value: alpha } }, transparent: true, depthWrite: false,
    vertexShader: 'varying float vPX; varying vec2 vU; void main(){ vPX=position.x; vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying float vPX; varying vec2 vU; uniform float uScan,uA,uTime; uniform vec3 uC;
      void main(){ if(vPX<=uScan) discard; float k=1.; ${pulse ? 'float p=fract(vU.x*3.-uTime*.35); k=.5+1.6*smoothstep(.86,1.,p);' : ''}
      gl_FragColor=vec4(uC*max(1.,k),min(1.,uA*k)); }`,
  });
  const segs = (pts, mat) => {
    const g = new THREE.BufferGeometry().setFromPoints(pts); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pts.length * 2), 2));
    const l = new THREE.LineSegments(g, mat); l.renderOrder = 3; guts.add(l); return l;
  };
  // primary structure
  const sPts = [];
  for (let s = 1.3; s < 36.5; s += 0.55) for (let j = 0; j < 40; j++) sPts.push(skin(s, (j / 40) * Math.PI * 2, 0.975), skin(s, ((j + 1) / 40) * Math.PI * 2, 0.975));
  for (let q = 0; q < 28; q++) { const a = (q / 28) * Math.PI * 2; for (let s = 3.5; s < 35; s += 0.8) sPts.push(skin(s, a, 0.97), skin(s + 0.8, a, 0.97)); }
  const plan = (secs, n, spars) => {
    const at = (t) => { const k = t * (secs.length - 1), i = Math.min(secs.length - 2, Math.floor(k)), g = k - i, a = secs[i], b = secs[i + 1], m = (p) => a[p] + (b[p] - a[p]) * g; return { s: m('s'), y: m('y'), z: m('z'), c: m('c'), t: m('t'), n: [a.n[0] + (b.n[0] - a.n[0]) * g, a.n[1] + (b.n[1] - a.n[1]) * g] }; };
    const P = (d, x, k) => V(d.s + x * d.c, d.y + k * d.t * d.c * 0.4 * d.n[0], d.z + k * d.t * d.c * 0.4 * d.n[1]);
    for (let i = 0; i <= n; i++) { const d = at(i / n); for (const k of [1, -1]) sPts.push(P(d, 0.12, k), P(d, 0.66, k)); sPts.push(P(d, 0.12, 1), P(d, 0.12, -1), P(d, 0.66, 1), P(d, 0.66, -1)); }
    for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n); for (const x of spars) for (const k of [1, -1]) sPts.push(P(a, x, k), P(b, x, k)); }
  };
  const inner = WING.slice(0, 5);
  for (const w of [inner, mirror(inner)]) plan(w, 30, [0.12, 0.3, 0.48, 0.66]);
  for (const w of [HSTAB, mirror(HSTAB)]) plan(w, 12, [0.12, 0.66]); plan(FIN.slice(1), 14, [0.12, 0.66]);
  const structure = segs(sPts, flat('#8cc4ff', 0.3));

  // wiring
  const harness = flat('#ffbe2e', 0.95, true), runs = [];
  const run = (pts, r = 0.05) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 90, r, 7); runs.push(g); };
  for (const sd of [1, -1]) {
    run([V(5.2, -0.9, sd * 0.5), V(6, 0.4, sd * 1.5), V(7, 1.35, sd * 1.05), V(14, 1.45, sd * 0.95), V(20, 1.45, sd * 0.95), V(28, 1.4, sd * 0.8), V(33, 1.2, sd * 0.4), V(36.4, 1.2, 0)], 0.055);
    run([V(5.2, -1.1, sd * 0.4), V(9, -1.15, sd * 1.1), V(13.2, -1.05, sd * 1.4), V(14.6, -1.0, sd * 2.4), V(16.5, wingY(6), sd * 6), V(19.2, wingY(11.4), sd * 11.4), V(21.6, wingY(16.8), sd * 16.8)], 0.05);
    run([V(14.6, -1.0, sd * 2.4), V(15.3, wingY(4.9), sd * 4.9), V(14.4, -1.05, sd * 4.95), V(13.4, -1.5, sd * 4.95)], 0.045);
    run([V(2.9, -0.2, sd * 0.7), V(3.8, -0.7, sd * 0.8), V(5.2, -1.0, sd * 0.5)], 0.045);
    run([V(20, 1.45, sd * 0.95), V(20.3, 1.75, sd * 0.4), V(20.4, 1.98, 0)], 0.045);
  }
  run([V(0.75, -0.55, 0), V(2, -0.9, 0), V(3.6, -1.1, 0), V(5.2, -1.0, 0)], 0.05);
  run([V(33, 1.2, 0.4), V(34.4, 3.4, 0), V(37, 8.2, 0)], 0.04);
  run([V(7, 1.35, 1.05), V(8.2, 1.6, 0.4), V(8.8, 1.85, 0)], 0.035);
  const hm = new THREE.Mesh(mergeGeometries(runs), harness); hm.renderOrder = 4; guts.add(hm);

  // line-replaceable units, racks, displays, radar
  const boxMat = flat('#ffd166', 0.5), boxes = [], edges = [];
  const lru = (s, y, z, a, b, c) => { const g = box(s, y, z, a, b, c); boxes.push(g); const e = new THREE.EdgesGeometry(g).attributes.position; for (let i = 0; i < e.count; i++) edges.push(new THREE.Vector3().fromBufferAttribute(e, i)); };
  for (let i = 0; i < 5; i++) for (const y of [-1.18, -0.72]) for (const sd of [1, -1]) lru(4.5 + i * 0.46, y, sd * 0.55, 0.34, 0.34, 0.62);
  for (let i = 0; i < 4; i++) lru(2.62, 0.12, -0.78 + i * 0.52, 0.08, 0.3, 0.42);
  lru(3.2, -0.28, 0, 0.7, 0.16, 0.42); lru(20.4, 2.0, 0, 1.5, 0.14, 0.7); lru(21.8, 1.35, 0.5, 0.6, 0.18, 0.5);
  lru(33.6, 1.05, 0, 0.6, 0.3, 0.4);
  const dish = new THREE.CylinderGeometry(0.42, 0.42, 0.05, 30); dish.rotateZ(Math.PI / 2 + 0.12); dish.translate(X(0.72), -0.55, 0); boxes.push(dish);
  const bm = new THREE.Mesh(mergeGeometries(boxes), boxMat); bm.renderOrder = 4; guts.add(bm);
  const edgeMat = flat('#ffe2a0', 0.9); segs(edges, edgeMat);

  /* ---------- lights ---------- */
  const gl = canvas(64, 64), gc = gl.getContext('2d'), gg = gc.createRadialGradient(32, 32, 0, 32, 32, 32);
  gg.addColorStop(0, 'rgba(255,255,255,1)'); gg.addColorStop(0.18, 'rgba(255,255,255,.7)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); gc.fillStyle = gg; gc.fillRect(0, 0, 64, 64);
  const gt = tex(gl, true, 1), lights = {};
  const lamp = (k, color, p, size) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color, transparent: true, depthWrite: false })); sp.position.copy(p); sp.scale.setScalar(size); sp.renderOrder = 6; root.add(sp); lights[k] = sp; };
  lamp('red', '#ff3a2e', V(21.2, wingY(17) + 0.15, -17.6), 1.5); lamp('green', '#2dff8a', V(21.2, wingY(17) + 0.15, 17.6), 1.5);
  lamp('tail', '#ffffff', V(38.05, 1.27, 0), 1.0); lamp('beacon', '#ff3a2e', V(15.2, 2.02, 0), 1.7);

  return {
    root, solid, ghost, guts, gear, fans, wheels, lights, U, ghostMat,
    mats: { structure: structure.material, harness, box: boxMat, edge: edgeMat },
    materials: M,
  };
}
