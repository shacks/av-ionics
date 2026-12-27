import * as THREE from 'three';
import { buildAircraft, GROUND_Y, SCALE, X as XM } from './aircraft.js';

const X = (s) => XM(s) * SCALE; // station to scene units

const $ = (q, r = document) => [...r.querySelectorAll(q)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);

/* Camera and scene state at each scroll stop. Stops are elements with data-k.
   az/el orbit the aircraft (0,0 = side-on, nose right; el 90 = straight down).
   w/h = metres that must fit across/down the viewport. sx/sy shift the picture. */
const BASE = {
  tx: 0, ty: 0, tz: 0, az: 0, el: 0, cr: 0, w: 58, h: 20, sx: 0, sy: 0,
  px: 0, py: 0, pz: 0, bank: 0, pitch: 0, roll: 0, near: 320, ground: 1, gear: 1,
  scan: 24, st: 0.3, hn: 0.3, bx: 0.3, cloud: 0, wipe: 0, lamps: 0.12, light: 1,
  c1: '#ffffff', c2: '#e4e9ef', ghost: 0, shade: 0,
};
const NAVY = { c1: '#061d34', c2: '#0b3258' }, SKY = { c1: '#0a3f86', c2: '#1f66b4' }, WHITE = { c1: '#ffffff', c2: '#ffffff' };
const STOPS = {
  hero: { w: 56, sy: -0.4, m: { w: 45, sy: -0.14 } },
  adv: { w: 62, sy: 0.3, roll: 150, ghost: 1, m: { w: 46, sy: 0.38 } },
  crane: { el: 90, w: 86, h: 62, roll: 270, near: 22.5, ...WHITE },
  sides: { az: -90, el: 90, w: 60, h: 98, roll: 420, near: 22.5, ...WHITE, m: { w: 40, h: 80 } },
  sidesEnd: { az: -90, el: 90, w: 60, h: 98, sy: 0.12, roll: 640, near: 22.5, ...WHITE, m: { w: 40, h: 80 } },
  svc: { az: -122, el: 40, w: 60, h: 44, sx: 0, sy: -0.3, ground: 0, gear: 0, near: 22.5, roll: 760, scan: 4, light: 0.8, ...NAVY },
  s1: { az: -52, el: 30, w: 64, h: 40, sx: 0.32, ground: 0, gear: 0, near: 22.5, roll: 760, scan: -24, st: 0.4, hn: 0.42, bx: 0.4, light: 0.8, ...NAVY, m: { w: 44, sx: 0, sy: 0.38 } },
  s2: { tx: X(4.2), ty: 0, az: 34, el: 15, w: 25, h: 12, sx: 0.36, shade: 1, ground: 0, gear: 0, near: 22.5, roll: 760, scan: -24, st: 0.16, hn: 1, bx: 1, light: 0.8, ...NAVY, m: { w: 12, sx: 0, sy: 0.4, shade: 0 } },
  s2b: { tx: X(9), ty: 0.6, az: 48, el: 24, w: 56, h: 27, sx: 0.36, shade: 1, ground: 0, gear: 0, near: 22.5, roll: 760, scan: -24, st: 0.14, hn: 1, bx: 0.8, light: 0.8, ...NAVY, m: { w: 34, sx: 0, sy: 0.4, shade: 0 } },
  s3: { tx: X(11), ty: 0.8, tz: 4, az: -38, el: 46, w: 58, h: 30, sx: 0.38, shade: 1, ground: 0, gear: 0, near: 22.5, roll: 760, scan: -24, st: 0.95, hn: 0.12, bx: 0.1, light: 0.8, ...NAVY, m: { w: 36, sx: 0, sy: 0.38, shade: 0 } },
  s4: { az: 38, el: 20, w: 58, h: 32, sx: 0.32, sy: 0.05, bank: -16, pitch: 7, ground: 0, gear: 0, near: 22.5, roll: 760, cloud: 1, shade: 1, light: 1.05, ...SKY, m: { w: 46, sx: 0, sy: 0.36 } },
  wipe: { az: -30, el: 62, w: 74, h: 60, bank: -6, pitch: 3, ground: 0, gear: 0, near: 22.5, roll: 760, cloud: 1, wipe: 0.5, light: 1.05, c1: '#ffffff', c2: '#ffffff' },
  cap: { az: -58, el: 90, w: 64, h: 44, px: 2, ground: 0, gear: 0, near: 22.5, roll: 760, wipe: 1, ...WHITE, m: { w: 38, sy: -0.66 } },
  capEnd: { az: -58, el: 90, w: 64, h: 44, px: 95, ground: 0, gear: 0, near: 22.5, roll: 760, wipe: 1, ...WHITE, m: { w: 38, sy: -0.66 } },
  contact: { az: 90, el: 7, w: 54, h: 26, sy: -0.46, ground: 0, gear: 0, near: 22.5, roll: 760, wipe: 1, lamps: 1, light: 0.6, ...NAVY, m: { w: 40, sy: -0.5 } },
};
for (const k in STOPS) { const { m, ...d } = STOPS[k]; STOPS[k] = { d: { ...BASE, ...d }, m: { ...BASE, ...d, ...m } }; for (const v of ['d', 'm']) for (const c of ['c1', 'c2']) STOPS[k][v][c] = new THREE.Color(STOPS[k][v][c]); }

function start() {
  const cv = document.getElementById('scene');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { root.classList.remove('gl'); return; }
  const small = Math.min(screen.width, screen.height) < 700;
  let dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.75);
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 1, 4000);

  // studio lighting: bright overhead, darker floor, so a white aircraft still has shape on white
  {
    const env = new THREE.Scene(), g = new THREE.SphereGeometry(50, 48, 32);
    env.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 p;void main(){float y=p.y;vec3 c=mix(vec3(.20,.235,.29),vec3(.60,.66,.74),smoothstep(-.35,.02,y));c=mix(c,vec3(.80,.87,.96),smoothstep(.02,.5,y));c=mix(c,vec3(1.15),smoothstep(.55,.95,y));gl_FragColor=vec4(c,1.);}' })));
    const strip = (x, y, z, w, h, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    strip(0, 26, 30, 70, 7, 4.5); strip(0, 26, -30, 70, 7, 4.5); strip(38, 14, 0, 26, 9, 3);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.02).texture; pm.dispose();
  }
  const sun = new THREE.DirectionalLight('#fff6e8', 1.5); sun.position.set(18, 46, 30); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 5, far: 110 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun);

  const ac = buildAircraft({ textureWidth: small ? 2048 : 4096, anisotropy: renderer.capabilities.getMaxAnisotropy() });
  const plane = new THREE.Group(); plane.add(ac.root); scene.add(plane); plane.add(sun.target);

  // runway: a black strip in a white world; its near edge slides in as the camera climbs
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(4000, 700).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { near: { value: 320 }, roll: { value: 0 }, a: { value: 1 } },
    vertexShader: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader: `varying vec3 p;uniform float near,roll,a;
      float box(float v,float lo,float hi,float w){return smoothstep(lo-w,lo+w,v)*(1.-smoothstep(hi-w,hi+w,v));}
      void main(){ float wz=max(fwidth(p.z),.001),wx=max(fwidth(p.x),.001);
      float s=box(p.z,-22.5,near,wz); float x=p.x+roll;
      float far=1.-smoothstep(1.,9.,wx);
      float m=box(p.z,-.45,.45,wz)*box(mod(x,50.),0.,30.,wx);
      m=max(m,box(abs(p.z),19.6,20.5,wz));
      float ed=box(abs(p.z),7.5,10.,wz)*box(mod(x-120.,320.),0.,45.,wx); m=max(m,ed);
      vec3 c=mix(vec3(.018,.022,.03),vec3(.93),m*far*step(near,150.)); gl_FragColor=vec4(c,s*a); }`,
  }));
  rw.position.y = GROUND_Y; rw.renderOrder = -1; scene.add(rw);

  /* ---------- clouds ---------- */
  const cloudTex = (() => {
    const N = 256, c = document.createElement('canvas'); c.width = N * 2; c.height = N; const x = c.getContext('2d'), im = x.createImageData(N * 2, N);
    const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
    const n = (u, v) => { const i = Math.floor(u), j = Math.floor(v), a = smooth(u - i), b = smooth(v - j); return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b); };
    const fbm = (u, v) => { let s = 0, a = 0.5; for (let o = 0; o < 6; o++) { s += a * n(u, v); u = u * 2.03 + 11.3; v = v * 2.03 + 5.7; a *= 0.5; } return s; };
    for (let k = 0; k < 2; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, dx = (u - 0.5) * 2, dy = (v - 0.52) * 2.5, r = Math.hypot(dx, dy);
      const q = fbm(u * 4 + k * 37, v * 4 + k * 19), w = fbm(u * 5 + q * 2 + k * 7, v * 5 + q * 2);
      const a = clamp((w * 1.5 + 0.28 - r * 1.02) * 2.4), sh = clamp(0.74 + (0.5 - v) * 0.42 + (w - 0.45) * 0.55, 0.55, 1), o = (j * N * 2 + i + k * N) * 4;
      im.data[o] = 255 * lerp(0.80, 1, sh); im.data[o + 1] = 255 * lerp(0.87, 1, sh); im.data[o + 2] = 255 * lerp(0.95, 1, sh); im.data[o + 3] = 255 * smooth(a) * clamp((1 - Math.max(Math.abs(dx), Math.abs((v - 0.5) * 2))) * 7);
    }
    x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const puff = (n, op) => {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)); g.instanceCount = n;
    const o = new Float32Array(n * 3), sz = new Float32Array(n), k = new Float32Array(n);
    for (let i = 0; i < n; i++) { sz[i] = 1; k[i] = i % 2; }
    g.setAttribute('off', new THREE.InstancedBufferAttribute(o, 3)); g.setAttribute('sz', new THREE.InstancedBufferAttribute(sz, 1)); g.setAttribute('k', new THREE.InstancedBufferAttribute(k, 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: cloudTex }, a: { value: op }, cs: { value: 0 }, z: { value: 0 } },
      vertexShader: `attribute vec3 off;attribute float sz,k;varying vec2 u;varying float d;uniform float cs,z;
        void main(){u=vec2((uv.x+k)*.5,uv.y);vec4 m=cs>.5?vec4(off,1.):viewMatrix*vec4(off,1.);d=cs>.5?1.:smoothstep(20.,70.,-m.z);m.xy+=position.xy*sz*vec2(1.5,1.);gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 u;varying float d;uniform sampler2D t;uniform float a;void main(){vec4 c=texture2D(t,u);gl_FragColor=vec4(c.rgb,c.a*a*d);\n#include <colorspace_fragment>\n}`,
    })); m.frustumCulled = false; scene.add(m); return m;
  };
  const field = puff(small ? 22 : 34, 0.9), F = [];
  for (let i = 0; i < field.geometry.instanceCount; i++) { F.push([rnd() * 420, -18 - rnd() * 62, (rnd() - 0.5) * 300, 40 + rnd() * 62]); }
  F.sort((a, b) => a[1] - b[1]); field.renderOrder = -0.5;
  const veil = puff(16, 1), VL = []; for (let i = 0; i < 16; i++) VL.push([(rnd() - 0.5) * 2, (rnd() - 0.5) * 2, 0.8 + rnd() * 0.8, rnd()]);
  veil.material.uniforms.cs.value = 1; veil.material.depthTest = false; veil.renderOrder = 20;

  /* ---------- scroll timeline ---------- */
  const marks = $('[data-k]').map((el) => ({ el, k: el.dataset.k, y: 0 })), panes = $('[data-pane]').map((el) => ({ el, o: -1 }));
  const labels = $('[data-at]').map((el) => { const [s, y, z] = el.dataset.at.split(',').map(Number); return { el, w: 0, p: new THREE.Vector3(X(s), y * SCALE, z * SCALE), step: el.dataset.step }; });
  const scrim = document.querySelector('.scrim'), ghostWord = document.querySelector('.ghost-word');
  let W = 1, H = 1, mode = 'd', P = null, dirty = true;
  const layout = () => {
    W = root.clientWidth; H = innerHeight; mode = W / H < 0.95 ? 'm' : 'd'; cam.aspect = W / H;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    const max = root.scrollHeight - H;
    for (const m of marks) { const r = m.el.getBoundingClientRect(); m.y = clamp(r.top + scrollY + r.height / 2 - H / 2, 0, max); }
    marks.sort((a, b) => a.y - b.y); dirty = true;
  };
  const S = { c1: new THREE.Color(), c2: new THREE.Color() };
  const sample = (y) => {
    let i = 0; while (i < marks.length - 2 && y > marks[i + 1].y) i++;
    const A = marks[i], B = marks[i + 1], raw = clamp((y - A.y) / Math.max(1, B.y - A.y)), t = smooth(clamp((raw - 0.1) / 0.8));
    const a = STOPS[A.k][mode], b = STOPS[B.k][mode];
    for (const k in BASE) if (k[0] !== 'c' || k === 'cr' || k === 'cloud') S[k] = lerp(a[k], b[k], k === 'roll' || k === 'px' ? raw : t);
    // zoom reads as constant speed when interpolated in log space
    S.w = Math.exp(lerp(Math.log(a.w), Math.log(b.w), t)); S.h = Math.exp(lerp(Math.log(a.h), Math.log(b.h), t));
    // the cloud wipe closes late and opens early, so the page is never blank for long
    let tc = smooth(clamp((raw - 0.3) / 0.4));
    if (B.k === 'wipe') { S.wipe = 0.5 * smooth(clamp((raw - 0.5) / 0.5)); tc = smooth(clamp((raw - 0.62) / 0.3)); }
    if (A.k === 'wipe') S.wipe = 0.5 + 0.5 * smooth(clamp(raw / 0.7));
    S.c1.lerpColors(a.c1, b.c1, tc); S.c2.lerpColors(a.c2, b.c2, tc);
    S.at = raw < 0.5 ? A.k : B.k; return S;
  };

  const v = new THREE.Vector3(), basis = new THREE.Matrix4(), R = new THREE.Vector3(), Up = new THREE.Vector3(), Bk = new THREE.Vector3();
  const css = (c) => `#${c.getHexString()}`; let lastC = '', dark = null;
  const t0 = performance.now(); let last = t0, slow = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(0.1, (now - last) / 1000), T = reduced ? 0 : (now - t0) / 1000; last = now;
    const target = scrollY; if (P === null || reduced || window.__snap) P = target; else P += (target - P) * (1 - Math.exp(-dt * 7));
    if (reduced && !dirty && Math.abs(P - (frame.p ?? -1)) < 0.1) return; frame.p = P; dirty = false;
    const s = sample(P);

    // camera
    const D = Math.PI / 180, az = s.az * D, el = s.el * D, f = 1 / Math.tan((cam.fov * D) / 2);
    const dist = (Math.max(s.h, s.w / cam.aspect) / 2) * f;
    Bk.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); R.set(Math.cos(az), 0, -Math.sin(az)); Up.crossVectors(Bk, R);
    cam.quaternion.setFromRotationMatrix(basis.makeBasis(R, Up, Bk)); cam.position.set(s.tx, s.ty, s.tz).addScaledVector(Bk, dist);
    cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] = -s.sx; cam.projectionMatrix.elements[9] = -s.sy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();

    // aircraft
    const air = 1 - s.ground, bob = air * (1 - Math.min(1, s.st));
    plane.position.set(s.px, s.py + Math.sin(T * 0.7) * 0.22 * bob, s.pz);
    plane.rotation.set((s.bank + Math.sin(T * 0.5) * 1.1 * bob) * D, 0, (s.pitch + Math.sin(T * 0.43 + 1) * 0.35 * bob) * D, 'YZX');
    ac.gear.visible = s.gear > 0.02; ac.gear.position.y = (1 - s.gear) * 1.6;
    for (const w of ac.wheels) w.o.rotation.z = -s.roll / (w.r * SCALE);
    for (const q of ac.fans) q.rotation.x = -(0.5 + T * 11 + s.roll * 0.5);
    for (const q of ac.discs) { q.visible = s.scan > q.position.x * SCALE; q.material.opacity = reduced ? 0 : 0.9; }
    ac.U.uScan.value = s.scan / SCALE; ac.U.uTime.value = T;
    const xr = s.scan < 19.5; ac.ghost.visible = ac.guts.visible = xr; ac.solid.visible = s.scan > -19.4;
    ac.mats.structure.uniforms.uA.value = s.st; ac.mats.harness.uniforms.uA.value = s.hn; ac.mats.box.uniforms.uA.value = s.bx * 0.5; ac.mats.edge.uniforms.uA.value = s.bx;
    const L = s.lamps, bl = reduced ? 1 : Math.pow(Math.max(0, Math.sin(T * 2.6)), 24);
    ac.lights.red.material.opacity = ac.lights.green.material.opacity = L * 0.95; ac.lights.tail.material.opacity = L; ac.lights.beacon.material.opacity = L * bl;
    sun.intensity = 1.5 * s.light; scene.environmentIntensity = 0.92 * s.light;

    // world
    rw.visible = s.ground > 0.01; rw.material.uniforms.a.value = s.ground; rw.material.uniforms.near.value = s.near; rw.material.uniforms.roll.value = s.roll;
    field.visible = s.cloud > 0.01;
    if (field.visible) {
      field.material.uniforms.a.value = 0.92 * s.cloud; const o = field.geometry.attributes.off, z = field.geometry.attributes.sz;
      F.forEach((q, i) => { o.setXYZ(i, ((((q[0] - T * 9 - P * 0.05) % 420) + 420) % 420) - 210, q[1], q[2]); z.setX(i, q[3]); }); o.needsUpdate = z.needsUpdate = true;
    }
    veil.visible = s.wipe > 0.01 && s.wipe < 0.99;
    if (veil.visible) {
      const e = Math.sin(s.wipe * Math.PI), hh = 10 / f, ww = hh * cam.aspect; veil.material.uniforms.a.value = Math.min(1, e * 1.5);
      const o = veil.geometry.attributes.off, z = veil.geometry.attributes.sz;
      VL.forEach((q, i) => { o.setXYZ(i, (q[0] * 1.0 + s.sx) * ww, (q[1] + (0.5 - s.wipe) * 3.2 * q[2]) * hh + 0, -10); z.setX(i, q[2] * Math.max(hh, ww) * 1.5); }); o.needsUpdate = z.needsUpdate = true;
    }

    // page
    const c = css(s.c1) + css(s.c2); if (c !== lastC) { root.style.setProperty('--b1', css(s.c1)); root.style.setProperty('--b2', css(s.c2)); lastC = c; }
    const dk = (s.c1.getHSL({}).l < 0.45 && (s.wipe < 0.1 || s.wipe > 0.9)) || (mode === 'm' && s.at.startsWith('sides')); if (dk !== dark) { dark = dk; root.classList.toggle('dark', dk); }
    if (ghostWord) { ghostWord.style.opacity = s.ghost; ghostWord.style.transform = `translate3d(${(150 - s.roll) * 0.42 - 6}vw,0,0)`; }
    if (scrim) scrim.style.opacity = s.shade * clamp(1 - s.wipe * 4);
    for (const p of panes) {
      const r = p.el.getBoundingClientRect(), out = +(p.el.dataset.out || 0.02);
      // short blocks fade before they reach the nav; tall ones fade as their end leaves
      const o = clamp(Math.min((H * 0.97 - r.top) / (H * 0.08), r.height < H * 0.6 ? (r.top - H * out) / (H * 0.1) : (r.bottom - H * 0.03) / (H * 0.2)));
      if (Math.abs(o - p.o) > 0.004) { p.o = o; p.el.style.opacity = o; }
    }
    for (const l of labels) {
      let on = s.at === l.step && xr;
      if (on) { v.copy(l.p).applyMatrix4(plane.matrixWorld).project(cam); l.w ||= l.el.offsetWidth; on = ((v.x + 1) / 2) * W + l.w < W - 8; l.el.style.transform = `translate3d(${((v.x + 1) / 2) * W}px,${((1 - v.y) / 2) * H}px,0)`; }
      l.el.classList.toggle('on', on);
    }
    renderer.render(scene, cam);
    if (!root.classList.contains('ready')) root.classList.add('ready');
    // step the resolution down on slow machines
    if (dt > 0.034) slow++; else slow = Math.max(0, slow - 0.5);
    if (slow > 45 && dpr > 0.9) { dpr = Math.max(0.85, dpr * 0.8); slow = 0; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); }
  }
  root.classList.add('gl'); layout();
  addEventListener('resize', layout); new ResizeObserver(layout).observe(document.body);
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); root.classList.remove('gl', 'dark'); $('[data-pane]').forEach((n) => (n.style.opacity = 1)); });
  requestAnimationFrame(frame);
  window.__marks = marks;
}

const go = () => start();
if (document.fonts?.load) Promise.race([document.fonts.load('800 40px Archivo'), new Promise((r) => setTimeout(r, 1200))]).then(go, go); else go();
