import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import CTRL from './track.json';
import * as A from './assets.js';
import { Sound } from './sound.js';
import qrcode from 'qrcode-generator';

window.onerror = (m, s, l, c) => { document.title = 'ERR ' + m + ' ' + l + ':' + c }; window.onunhandledrejection = e => { document.title = 'ERR ' + (e.reason?.stack || e.reason) };
const opt = Object.fromEntries(new URLSearchParams(window.__opt || ''));
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('lrc_' + k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem('lrc_' + k, JSON.stringify(v)) } catch { } } };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const W = 160, D = 110, ROAD = 5.2, LAPS = 3;

// ---------- picture ----------
const soft = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'), n = g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER); g.getExtension('WEBGL_lose_context')?.loseContext(); return /basic render|swiftshader|llvmpipe|software/i.test(n) } catch { return true } })(); // no graphics card: draw lighter
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: !soft, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.sim });
const scene = new THREE.Scene(); scene.background = new THREE.Color('#cfe8f2');
const camera = new THREE.PerspectiveCamera(62, 1, .3, 260);
const maxScale = soft ? 1 : Math.min(2, devicePixelRatio || 1); let scale = +(opt.scale || (soft ? Math.min(.8, 860 / innerWidth) : maxScale));
function fit() { renderer.setPixelRatio(1); renderer.setSize(Math.max(320, innerWidth * scale | 0), Math.max(180, innerHeight * scale | 0), false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
addEventListener('resize', fit); fit();

// ---------- track ----------
const curve = new THREE.CatmullRomCurve3(CTRL.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal');
const N = 720, T = curve.getSpacedPoints(N).slice(0, N).map(p => ({ x: p.x, z: p.z }));
for (let r = 0; r < 420; r++) { const q = T.map((p, i) => { const a = T[(i + N - 1) % N], b = T[(i + 1) % N]; return { x: p.x + (a.x + b.x - 2 * p.x) * .33, z: p.z + (a.z + b.z - 2 * p.z) * .33 } }); q.forEach((p, i) => { T[i].x = p.x; T[i].z = p.z }) }
let LEN = 0; for (let i = 0; i < N; i++) LEN += Math.hypot(T[(i + 1) % N].x - T[i].x, T[(i + 1) % N].z - T[i].z); const DS = LEN / N;
for (let i = 0; i < N; i++) { const a = T[(i + N - 1) % N], b = T[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z); T[i].tx = (b.x - a.x) / l; T[i].tz = (b.z - a.z) / l }
for (let i = 0; i < N; i++) { const a = T[(i + N - 6) % N], b = T[(i + 6) % N]; T[i].k = Math.atan2(a.tz * b.tx - a.tx * b.tz, a.tx * b.tx + a.tz * b.tz) / (12 * DS) } // + is to the left
const near = (x, z) => { let m = 1e9, r = 0; for (let i = 0; i < N; i++) { const d = (T[i].x - x) ** 2 + (T[i].z - z) ** 2; if (d < m) { m = d; r = i } } return r };
const START = near(8, 43), JUMP = near(4, -43), JL = 8, JH = 1.55;
const at = (i, off = 0) => { const p = T[((Math.round(i) % N) + N) % N]; return { x: p.x + p.tz * off, z: p.z - p.tx * off, h: Math.atan2(p.tx, p.tz), k: p.k } }; // off + is to the left

function tex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = soft ? 2 : 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t }
const wood = tex(512, 512, (g, w, h) => {
  for (let r = 0; r < 4; r++) { let x = [-90, -300, -190, -420][r]; while (x < w + 420) { const L = 512, c = [34 + rnd() * 6, 52 + rnd() * 9, 66 + rnd() * 7];
      for (const o of [0]) { g.save(); g.beginPath(); g.rect(x, r * 128, L, 128); g.clip(); g.fillStyle = `hsl(${c[0]} ${c[1]}% ${c[2]}%)`; g.fillRect(x, r * 128, L, 128);
        for (let i = 0; i < 26; i++) { const y = r * 128 + rnd() * 128, a = 3 + rnd() * 7; g.strokeStyle = `rgba(120,70,30,${.05 + rnd() * .12})`; g.lineWidth = 1 + rnd() * 2.5; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + L * .3, y + a, x + L * .6, y - a, x + L, y); g.stroke() }
        g.restore(); g.fillStyle = 'rgba(70,38,16,.55)'; g.fillRect(x, r * 128, 3, 128) } x += L } g.fillStyle = 'rgba(70,38,16,.55)'; g.fillRect(0, r * 128, w, 3) }
}, true);
const roadT = tex(256, 256, (g, w, h) => { // across = u, along = v
  g.fillStyle = '#4b5563'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '10,15,30'},.05)`; g.fillRect(rnd() * w, rnd() * h, 2, 2) }
  g.fillStyle = '#fff3d6'; g.fillRect(9, 0, 8, h); g.fillRect(w - 17, 0, 8, h); g.fillRect(w / 2 - 4, 0, 8, h * .5); g.fillStyle = '#343c49'; g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h) }, true);
let light = null, lightPx = null;
const lightAt = (x, z) => { if (!lightPx) return 1; const u = clamp((x / W + .5) * lightPx.width | 0, 0, lightPx.width - 1), v = clamp((z / D + .5) * lightPx.height | 0, 0, lightPx.height - 1); return (lightPx.data[(v * lightPx.width + u) * 4] / 255) ** 2.2 };
const worldUV = g => { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a[i * 2] = p.getX(i) / W + .5; a[i * 2 + 1] = .5 - p.getZ(i) / D } g.setAttribute('uv1', new THREE.BufferAttribute(a, 2)); return g };
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src });
const lit = (map, more = {}) => new THREE.MeshBasicMaterial({ map, lightMap: light, lightMapIntensity: Math.PI, ...more });

function strip(o0, o1, y, i0, i1, vs, step = 2) { const P = [], U = [], I = []; let n = 0;
  for (let i = i0; i <= i1; i += step) { const a = at(i, o0), b = at(i, o1); P.push(a.x, y, a.z, b.x, y, b.z); U.push(0, i * DS / vs, 1, i * DS / vs); if (n) I.push(n * 2 - 2, n * 2, n * 2 - 1, n * 2 - 1, n * 2, n * 2 + 1); n++ }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return worldUV(g) }
const flat = { side: THREE.DoubleSide };

let props = { colliders: [] };
async function buildWorld() {
  if (A.light) { const im = await loadImg(A.light); const c = document.createElement('canvas'); c.width = im.width / 4 | 0; c.height = im.height / 4 | 0; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height); lightPx = g.getImageData(0, 0, c.width, c.height); light = new THREE.Texture(im); light.colorSpace = THREE.SRGBColorSpace; light.channel = 1; light.needsUpdate = true }
  const fl = new THREE.PlaneGeometry(W, D, 1, 1).rotateX(-Math.PI / 2); wood.repeat.set(W / 26, D / 26); const f = new THREE.Mesh(worldUV(fl), lit(wood)); f.renderOrder = 2; scene.add(f);
  const off = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 2, ...flat });
  scene.add(new THREE.Mesh(strip(ROAD, -ROAD, .02, 0, N, 8), lit(roadT, off(1))));
  // red and white kerbs inside the tight corners
  const kerb = tex(16, 64, (g, w, h) => { g.fillStyle = '#fff3d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8322a'; g.fillRect(0, 0, w, h / 2) }, true); const ks = [];
  for (let i = 0; i < N;) { if (Math.abs(T[i].k) > .035) { let j = i; while (j < N && Math.abs(T[j].k) > .035 && Math.sign(T[j].k) === Math.sign(T[i].k)) j++; if (j - i > 8) { const s = Math.sign(T[i].k); ks.push(strip(s * (ROAD - .1), s * (ROAD + .75), .035, i, j, 3, 1)) } i = j } else i++ }
  if (ks.length) scene.add(new THREE.Mesh(mergeGeometries(ks), lit(kerb, off(2))));
  const chk = tex(128, 32, (g) => { for (let a = 0; a < 16; a++) for (let b = 0; b < 4; b++) { g.fillStyle = (a + b) % 2 ? '#1c1d22' : '#fff8e8'; g.fillRect(a * 8, b * 8, 8, 8) } });
  { const s = strip(ROAD, -ROAD, .04, START, START + 3, 3 * DS, 1); const u = s.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, (i >> 1) / 3); scene.add(new THREE.Mesh(s, lit(chk, off(3)))) }
  { // the book that is the jump
    const p = at(JUMP), g = new THREE.BufferGeometry(), w = ROAD - .3, l = JL, h = JH; const v = [[-w, 0, 0], [w, 0, 0], [w, h, l], [-w, h, l], [-w, 0, l], [w, 0, l]];
    const mk = (idx, col, t) => { const P = idx.flatMap(i => v[i]); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(idx.length === 6 ? [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1] : [0, 0, 1, 0, 1, 1], 2)); const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: col, map: t || null, ...flat })); m.position.set(p.x, 0, p.z); m.rotation.y = p.h; scene.add(m) };
    const cover = tex(256, 256, (g) => { g.fillStyle = '#1f7a8c'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#fff3d6'; g.lineWidth = 6; g.strokeRect(12, 12, 232, 232); g.fillStyle = '#ffd34e'; for (let k = 0; k < 3; k++) { g.beginPath(); const y = 70 + k * 58; g.moveTo(58, y + 34); g.lineTo(128, y - 14); g.lineTo(198, y + 34); g.lineTo(198, y + 8); g.lineTo(128, y - 40); g.lineTo(58, y + 8); g.fill() } });
    cover.flipY = false; mk([0, 1, 2, 0, 2, 3], '#ffffff', cover); mk([4, 5, 2, 4, 2, 3], '#efe3c6'); mk([1, 5, 2], '#e6d8b8'); mk([0, 4, 3], '#e6d8b8') }
  if (A.world) { const g = await new GLTFLoader().parseAsync(await (await fetch(A.world)).arrayBuffer(), ''); const l = [];
    g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) l.push(o) });
    for (const o of l) { const m = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide })); m.applyMatrix4(o.matrixWorld); m.renderOrder = o.name.startsWith('wall') ? 1 : -5; scene.add(m) } props = A.props }
}

// ---------- cars ----------
let carSrc; const shadowT = tex(64, 128, (g, w, h) => { g.filter = 'blur(7px)'; g.fillStyle = '#000'; g.beginPath(); g.roundRect(13, 14, w - 26, h - 28, 12); g.fill() });
async function loadCar() {
  carSrc = (await new GLTFLoader().parseAsync(await (await fetch(A.car)).arrayBuffer(), '')).scene;
  const GL = { paint: .95, stripe: .6, glass: 1.25, dark: .08, chrome: 1.1, tyre: .1, lamp: .8, tail: .8, brass: 1 };
  parts = {}; for (const o of carSrc.children) { const l = []; o.updateMatrixWorld(true); o.traverse(q => { if (!q.isMesh) return; const s = q.geometry, g = new THREE.BufferGeometry(); g.setAttribute('position', s.attributes.position); g.setAttribute('normal', s.attributes.normal); g.setIndex(s.index); const n = s.attributes.position.count, a = new Float32Array(n * 4), c = q.material.color, m = q.material.name; for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, (GL[m] ?? .3) + (m === 'paint' ? 10 : 0)], i * 4); g.setAttribute('col', new THREE.BufferAttribute(a, 4)); l.push(g) }); parts[o.name] = { g: mergeGeometries(l), p: o.position, q: o.quaternion, s: o.scale } }
  const S = 128, d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let u = (x + .5) / S * 2 - 1, v = (y + .5) / S * 2 - 1; const r = Math.min(1, Math.hypot(u, v)), z = Math.sqrt(1 - r * r); if (Math.hypot(u, v) > 1) { u /= Math.hypot(u, v); v /= Math.hypot(u, v) }
    const ss = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }; const df = .42 + .5 * ss(-.75, .85, v * .8 + u * .28 + z * .2) + .12 * ss(.2, 1, z * .6 + v * .7); const wx = (u - .34) / .27, wy = (v - .56) / .2; const pane = ss(1.12, .88, Math.abs(wx)) * ss(1.12, .88, Math.abs(wy)) * (1 - .75 * ss(.12, .03, Math.abs(wx))); const sp = pane * .85 + .3 * ss(.7, 1, r) * ss(-.3, .7, v) + .1 * ss(.05, .5, v) + .09 * ss(-.35, -.8, v);
    d.set([Math.min(255, df * 215), Math.min(255, sp * 255), 0, 255], (y * S + x) * 4) } ball = new THREE.DataTexture(d, S, S); ball.magFilter = ball.minFilter = THREE.LinearFilter; ball.needsUpdate = true }
let parts, ball;
const paintMat = color => new THREE.ShaderMaterial({ uniforms: { b: { value: ball }, L: { value: 1 }, A: { value: 1 }, tint: { value: new THREE.Color(color || '#d81e1e') } },
  vertexShader: 'attribute vec4 col;varying vec3 n;varying vec4 c;uniform vec3 tint;void main(){n=normalize(normalMatrix*normal);c=col.a>5.?vec4(tint,col.a-10.):col;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 n;varying vec4 c;uniform sampler2D b;uniform float L,A;void main(){vec4 t=texture2D(b,n.xy*.49+.5);gl_FragColor=vec4((c.rgb*t.r*1.2+vec3(1.,.95,.86)*t.g*c.a)*L,A);\n#include <colorspace_fragment>\n}' });
class Car {
  constructor(color, name, me) { this.name = name; this.me = me; this.color = color; const g = this.g = new THREE.Group(), body = this.body = new THREE.Group(); g.add(body); this.mats = [];
    this.mat = paintMat(color); for (const k in parts) { const m = new THREE.Mesh(parts[k].g, this.mat); m.name = k; m.position.copy(parts[k].p); m.quaternion.copy(parts[k].q); m.scale.copy(parts[k].s); m.renderOrder = -9; body.add(m) }
    const f = n => body.getObjectByName(n); this.wheels = ['wheel_FL', 'wheel_FR', 'wheel_BL', 'wheel_BR'].map(f); this.wheels.forEach((o, i) => { o.rotation.order = 'YXZ' }); this.key = f('key');
    this.sh = new THREE.Mesh(new THREE.PlaneGeometry(3, 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowT, transparent: true, depthWrite: false, opacity: .55, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -12 })); scene.add(g, this.sh); this.lum = 1; this.reset(0, 0) }
  reset(i, off) { i = Math.round(i); const p = at(i, off); Object.assign(this, { x: p.x, z: p.z, y: 0, vy: 0, h: p.h, vx: 0, vz: 0, idx: ((i % N) + N) % N, prog: 0, spring: 0, boost: 0, drift: 0, steer: 0, air: false, lost: 0, done: 0, roll: 0, pitch: 0, spin: 0, squash: 0, lane: off, rank: 1, stars: 0, bestLap: 0, lapT: 0, stuck: 0 }); this.prog = this.idx - START; if (this.prog > N / 2) this.prog -= N; if (this.prog < -N / 2) this.prog += N; this.lap = 0 }
  step(dt, c, top) { // c: gas, brake, steer (+ is left), slide
    const sh = Math.sin(this.h), ch = Math.cos(this.h); let f = this.vx * sh + this.vz * ch, l = this.vx * ch - this.vz * sh; const on = Math.abs(this.off) < ROAD + .9 || this.y > .3;
    this.steer += (c.steer - this.steer) * Math.min(1, dt * 11);
    const sl = c.slide && f > 9 && !this.air;
    if (sl) { if (!this.drift && Math.abs(c.steer) > .3) { this.drift = Math.sign(c.steer); this.vy = 0; this.hop = .16 } }
    else if (this.drift || this.wasSlide) { if (this.spring > .16) { this.boost = Math.max(this.boost, .35 + this.spring * 1.5); this.fired = this.spring; this.spring = 0 } this.drift = 0 }
    this.wasSlide = c.slide; this.hop = Math.max(0, (this.hop || 0) - dt);
    let vmax = top * (on ? 1 : .55), acc = 21; if (this.boost > 0) { this.boost -= dt; vmax = top * 1.38 * (on ? 1 : .75); acc = 62 }
    if (!this.air) {
      if (c.gas && f < vmax) f += acc * (1 - Math.max(0, f / vmax) ** 3) * dt; else if (f > vmax) f -= (on ? 14 : 34) * dt;
      if (c.brake) f -= (f > 0 ? 40 : 14 * (f > -8)) * dt; else if (!c.gas) f -= f * .7 * dt;
      let st = this.steer * 2.05; if (this.drift) st = this.drift * (1.15 + 1.35 * this.steer * this.drift);
      this.h += st * clamp(f / 9, -1, 1) * (1 - .22 * clamp((f - 18) / 16, 0, 1)) * dt;
      l *= Math.exp(-(this.drift ? 2.6 : 9) * dt); if (this.drift) { this.spring = Math.min(1, this.spring + dt * (.22 + Math.abs(l) * .042)); f -= 2.2 * dt }
      this.slip = l;
    } const s2 = Math.sin(this.h), c2 = Math.cos(this.h); this.vx = s2 * f + c2 * l; this.vz = c2 * f - s2 * l; this.f = f;
    this.x += this.vx * dt; this.z += this.vz * dt;
    // where on the track
    let b = this.idx, m = 1e9; for (let k = -30; k <= 30; k++) { const i = (this.idx + k + N) % N, d = (T[i].x - this.x) ** 2 + (T[i].z - this.z) ** 2; if (d < m) { m = d; b = i } }
    let dl = b - this.idx; if (dl > N / 2) dl -= N; if (dl < -N / 2) dl += N; this.prog += dl; this.idx = b; const p = T[b]; this.off = (this.x - p.x) * p.tz - (this.z - p.z) * p.tx; const far = Math.sqrt(m);
    this.lost = far > 15 ? this.lost + dt : 0;
    // ground, with the book
    const jp = T[JUMP], q = (this.x - jp.x) * jp.tx + (this.z - jp.z) * jp.tz, o = (this.x - jp.x) * jp.tz - (this.z - jp.z) * jp.tx; let gy = 0; if (q > -.2 && q < JL && Math.abs(o) < ROAD - .2) { const r = clamp(q / JL, 0, 1) * JH; if (this.y > r - .75) gy = r; else { this.x -= this.vx * dt * 2; this.z -= this.vz * dt * 2; this.vx *= -.4; this.vz *= -.4 } }
    if (this.y > gy + .03 && (this.air || gy === 0 || this.y > gy + .3)) { this.air = true; this.vy -= 26 * dt; this.y += this.vy * dt; if (this.y <= gy) { this.y = gy; this.air = false; this.landed = -this.vy; this.squash = Math.min(.35, -this.vy * .03); this.vy = 0 } }
    else { const ry = (gy - this.y) / dt; this.vy = gy > 0 ? Math.min(9, Math.max(0, f * JH / JL)) : 0; this.y = gy; this.air = false; if (gy > 0 && q > JL - Math.max(.3, f * dt * 1.5)) { this.air = true; this.y += .06 } }
    // things in the way
    const hit = (nx, nz, pen, e = 1.35) => { this.x += nx * pen; this.z += nz * pen; const vn = this.vx * nx + this.vz * nz; if (vn < 0) { this.vx -= nx * vn * e; this.vz -= nz * vn * e; if (vn < -4) this.bump = -vn } };
    const R = 1.25; if (this.x < -W / 2 + 3) hit(1, 0, -W / 2 + 3 - this.x); if (this.x > W / 2 - 3) hit(-1, 0, this.x - W / 2 + 3); if (this.z < -D / 2 + 3) hit(0, 1, -D / 2 + 3 - this.z); if (this.z > D / 2 - 3) hit(0, -1, this.z - D / 2 + 3);
    if (this.y < 2.5) for (const k of props.colliders) { const dx = this.x - k.x, dz = this.z - k.z; if (k.r) { const d = Math.hypot(dx, dz); if (d < k.r + R && d > .001) hit(dx / d, dz / d, k.r + R - d) }
      else { const c3 = Math.cos(k.a), s3 = Math.sin(k.a), u = dx * c3 - dz * s3, v = dx * s3 + dz * c3, cu = clamp(u, -k.w, k.w), cv = clamp(v, -k.d, k.d); let eu = u - cu, ev = v - cv, d = Math.hypot(eu, ev); if (d < R) { let pen = R - d; if (d < 1e-4) { if (k.w - Math.abs(u) < k.d - Math.abs(v)) { eu = Math.sign(u); ev = 0; pen = R + k.w - Math.abs(u) } else { eu = 0; ev = Math.sign(v); pen = R + k.d - Math.abs(v) } d = 1 } hit((eu * c3 + ev * s3) / d, (-eu * s3 + ev * c3) / d, pen) } } }
  }
  show(dt) { const f = this.f || 0; this.g.position.set(this.x, this.y + (this.hop > 0 ? Math.sin(this.hop / .16 * Math.PI) * .22 : 0), this.z); this.g.rotation.set(0, this.h, 0);
    const jp = T[JUMP], q = (this.x - jp.x) * jp.tx + (this.z - jp.z) * jp.tz, up = !this.air && this.y > .05 ? -Math.atan(JH / JL) : this.air ? clamp(-this.vy * .03, -.25, .25) : 0;
    this.pitch = lerp(this.pitch, up - (this.boost > 0 ? .06 : 0), 1 - Math.exp(-dt * 12)); this.roll = lerp(this.roll, clamp(this.steer * f * .0045 + (this.slip || 0) * .008, -.16, .16), 1 - Math.exp(-dt * 9)); this.squash *= Math.exp(-dt * 8);
    this.body.rotation.set(this.pitch, this.drift ? this.drift * .16 : 0, this.roll); this.body.scale.set(1 + this.squash * .4, 1 - this.squash, 1 + this.squash * .4);
    this.spin += f * dt / .37; this.wheels.forEach((w, i) => { w.rotation.x = this.spin; if (i < 2) w.rotation.y = this.steer * .45 });
    this.key.rotation.z += dt * (this.boost > 0 ? -26 : this.drift ? 9 : -Math.abs(f) * .12);
    this.lum = lerp(this.lum, lightAt(this.x, this.z), 1 - Math.exp(-dt * 10)); const L = lightPx ? .5 + this.lum * .85 : 1; this.mat.uniforms.L.value = Math.min(1.3, L); if (!this.me) this.g.visible = this.g.position.distanceTo(camera.position) > 4.2;
    const gy = this.y > .05 && !this.air ? this.y : 0; this.sh.position.set(this.x + this.y * .5, gy + .05, this.z + this.y * .4); this.sh.rotation.set(0, this.h + this.body.rotation.y, 0); this.sh.material.opacity = .6 * clamp(1 - (this.y - gy) * .2, .2, 1); this.sh.visible = gy < .05 && this.g.visible }
}

// ---------- smoke, sparks, stars, tyre marks ----------
const PN = 170, pp = new Float32Array(PN * 3).fill(-99), pc = new Float32Array(PN * 3), ps = new Float32Array(PN), P = Array.from({ length: PN }, () => ({ t: 0 })); let pi = 0, puffs;
function mkPuffs() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pp, 3)); g.setAttribute('color', new THREE.BufferAttribute(pc, 3)); g.setAttribute('size', new THREE.BufferAttribute(ps, 1));
  puffs = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { H: { value: 500 } }, transparent: true, depthWrite: false, vertexShader: 'attribute float size;attribute vec3 color;varying vec3 c;uniform float H;void main(){c=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(90.,size*H/-m.z);}', fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(c,.82*smoothstep(.5,.36,d));\n#include <colorspace_fragment>\n}' })); puffs.frustumCulled = false; scene.add(puffs) }
const col = new THREE.Color(); function puff(x, y, z, vx, vy, vz, size, life, c, grow = 1, grav = 0) { const p = P[pi]; Object.assign(p, { x, y, z, vx, vy, vz, size, life, t: life, grow, grav }); col.set(c); pc.set([col.r, col.g, col.b], pi * 3); pi = (pi + 1) % PN }
function stepPuffs(dt) { for (let i = 0; i < PN; i++) { const p = P[i]; if (p.t <= 0) { ps[i] = 0; continue } p.t -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .05 && p.grav) { p.y = .05; p.vy *= -.35; p.vx *= .6; p.vz *= .6 } pp.set([p.x, p.y, p.z], i * 3); const u = 1 - p.t / p.life; ps[i] = p.size * (1 + u * p.grow) * Math.min(1, p.t / p.life * 2.5) } const a = puffs.geometry.attributes; a.position.needsUpdate = a.color.needsUpdate = a.size.needsUpdate = true; puffs.material.uniforms.H.value = renderer.domElement.height * .9 }
const SN = 420, sp = new Float32Array(SN * 12); let si = 0, skid; const lastS = {};
function mkSkid() { const g = new THREE.BufferGeometry(), I = []; for (let i = 0; i < SN; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setAttribute('position', new THREE.BufferAttribute(sp, 3)); g.setIndex(I); skid = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#15171c', transparent: true, opacity: .42, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -9 })); skid.frustumCulled = false; scene.add(skid) }
function mark(k, x, z, h, on) { const l = lastS[k]; if (!on) { lastS[k] = null; return } if (l && Math.hypot(x - l.x, z - l.z) < .5) return; const a = Math.cos(h) * .14, b = -Math.sin(h) * .14; if (l) { sp.set([l.x - l.a, .05, l.z - l.b, l.x + l.a, .05, l.z + l.b, x - a, .05, z - b, x + a, .05, z + b], si * 12); si = (si + 1) % SN; skid.geometry.attributes.position.needsUpdate = true } lastS[k] = { x, z, a, b } }
const stars = []; let starMesh;
function mkStars() { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .36 : .8, a = i * Math.PI / 5 + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r) } const g = new THREE.ExtrudeGeometry(s, { depth: .2, bevelEnabled: true, bevelSize: .09, bevelThickness: .08, bevelSegments: 1 }); g.translate(0, 0, -.1);
  const groups = [[.07, 2.5], [.17, -2.6], [.30, 2.2], [.42, 0], [.56, -2.4], [.70, 2.4], [.80, -2.4], [.92, 0]]; for (const [f, o] of groups) for (let k = 0; k < 4; k++) { const i = START + f * N + k * 6, p = at(i, o); stars.push({ x: p.x, z: p.z, y: 1, got: 0, h: p.h }) } for (let k = 0; k < 3; k++) { const p = at(JUMP + (JL + 5 + k * 3.2) / DS, 0); stars.push({ x: p.x, z: p.z, y: 3.1 - k * .35, got: 0, h: p.h }) }
  starMesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: '#ffc21f', emissive: '#c67a00', emissiveIntensity: .5 }), stars.length); starMesh.frustumCulled = false; scene.add(starMesh, new THREE.HemisphereLight('#fff6e0', '#a8763c', 2.4)) }
const dummy = new THREE.Object3D();
function showStars(t) { stars.forEach((s, i) => { const q = s.got || state === 'title' ? 0 : 1; dummy.position.set(s.x, s.y + Math.sin(t * 3 + i) * .12, s.z); dummy.rotation.set(0, t * 2.4 + i * .5, 0); dummy.scale.setScalar(q || .0001); dummy.updateMatrix(); starMesh.setMatrixAt(i, dummy.matrix) }); starMesh.instanceMatrix.needsUpdate = true }

// ---------- a friend's time: packed in the link after #, with the way they drove, so that their car can be raced ----------
const REC = .4, AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_', P0 = Math.round(-33 / DS);
const pack = r => { let q = P0 * 2, s = ''; for (const [p, o] of r) { const d = clamp(Math.round(p * 2 - q), 0, 63); q += d; s += AB[d] + AB[clamp(Math.round((o + 10) / 20 * 63), 0, 63)] } return s };
const unpack = s => { let p = P0 * 2; const r = []; for (let i = 0; i + 1 < s.length; i += 2) { p += AB.indexOf(s[i]); r.push([p / 2, AB.indexOf(s[i + 1]) / 63 * 20 - 10]) } return r };
const cleanName = n => [...String(n || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f<>]/g, '').trim()].slice(0, 14).join('');
function readLink(h) { const m = /^#c=1\.(\d{1,3})\.([0-9a-z]{1,4})\.([\w-]{0,1600})(?:\.(.*))?$/.exec(h || ''); if (!m) return null; const t = parseInt(m[2], 36) / 100; if (!(t >= 20 && t <= 600)) return null; let name = ''; try { name = cleanName(decodeURIComponent(m[4] || '')) } catch { } return { level: clamp(+m[1], 1, 99), t, name, r: unpack(m[3]) } }
const ch = readLink(opt.link ? '#c=' + opt.link : location.hash), HOME = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : A.url || '';
const linkOf = (r, name) => `${HOME}#c=1.${r.level}.${Math.round(r.t * 100).toString(36)}.${r.g}${name ? '.' + encodeURIComponent(name).replace(/[!'()*.~]/g, c => '%' + c.charCodeAt(0).toString(16)) : ''}`;
let rec = [], ghost = null;
function ghostAt(t) { const r = ch.r, k = t / REC, i = Math.floor(k), n = r.length - 1, E = [LAPS * N, r[n][1]]; let a, b, u; if (t >= ch.t) return [LAPS * N + (t - ch.t) * 20 / DS, E[1], 20]; if (i >= n) { a = r[n]; b = E; u = (t - n * REC) / Math.max(.05, ch.t - n * REC) } else { a = r[i]; b = r[i + 1]; u = k - i } return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), (b[0] - a[0]) * DS / REC] }
function ghostTime(p) { const r = ch.r; if (p >= LAPS * N) return ch.t; let i = 0; while (i < r.length && r[i][0] < p) i++; if (!i) return 0; const a = r[i - 1], b = r[i] || [LAPS * N], t1 = r[i] ? i * REC : ch.t; return lerp((i - 1) * REC, t1, clamp((p - a[0]) / Math.max(.01, b[0] - a[0]), 0, 1)) }
function showGhost(dt) { if (!ghost) return; const g = ghost, t = state === 'count' ? 0 : endClock || clock, [p, o, f] = ghostAt(t), i = START + p, n = Math.floor(i), a = at(n, o), b = at(n + 1, o), u = i - n; g.x = lerp(a.x, b.x, u); g.z = lerp(a.z, b.z, u); g.h = a.h + Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h)) * u; g.f = f;
  const jp = T[JUMP], q = (g.x - jp.x) * jp.tx + (g.z - jp.z) * jp.tz, side = Math.abs((g.x - jp.x) * jp.tz - (g.z - jp.z) * jp.tx) < ROAD; g.y = side && q > 0 && q < JL + 16 ? (q < JL ? q / JL * JH : JH * (1 - ((q - JL) / 16) ** 2)) : 0; g.air = g.y > 0 && q > JL; g.show(dt); g.sh.visible = false; g.g.visible = state !== 'title' && t < ch.t + 1.2 && g.g.position.distanceTo(camera.position) > 4; g.tag.position.set(g.x, g.y + 2.6, g.z); g.tag.visible = g.g.visible && state !== 'end' }
function mkGhost() { if (!ch || ch.r.length < 20) return; ghost = new Car('#ffffff', 'Ghost', false); ghost.mat.transparent = true; ghost.mat.uniforms.A.value = .5; const s = ch.name || 'Friend', t = tex(384, 80, (g, w, h) => { g.font = '800 46px Baloo,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#261c14'; g.strokeText(s, w / 2, h / 2 + 4, w - 16); g.fillStyle = '#fff'; g.fillText(s, w / 2, h / 2 + 4, w - 16) }); ghost.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); ghost.tag.scale.set(3.6, .75, 1); scene.add(ghost.tag) }

// ---------- the race ----------
const keys = {}; const snd = new Sound(); let endClock = 0, state = 'title', time = 0, clock = 0, cars = [], me, level = +opt.level || store.get('level', 1), run = store.get('run', null), best = run?.t || 0, bestLap = store.get('lap', 0), camH = 0, camP = new THREE.Vector3(), camD = 8, shake = 0, paused = false, cd = 0, prevCd = 0, wrong = 0;
const RIV = [['#2f7de1', 'Blue'], ['#f4b41a', 'Yellow'], ['#35a853', 'Green']];
const TOP = 27;
function grid() { const o = [[-9, -2.2], [-17, 2.2], [-25, -2.2]]; cars.slice(1).forEach((c, i) => c.reset(START + o[i][0] / DS + 0, o[i][1])); me.reset(START - 33 / DS, 2.2); cars.forEach(c => { c.f = 0; c.finish = 0; c.maxL = 0 }); stars.forEach(s => s.got = 0); clock = endClock = 0; rec = []; camH = me.h; sp.fill(0); if (skid) skid.geometry.attributes.position.needsUpdate = true }
function begin() { snd.start(); grid(); state = 'count'; cd = 3.6; prevCd = 4; mode('race'); $('end').hidden = true; msg(''); document.activeElement?.blur?.() }
const mode = m => { document.body.classList.remove('load', 'title', 'race', 'over'); document.body.classList.add(m) };
function msg(t, cls = '') { const m = $('msg'); m.textContent = t; m.className = cls; if (t) { m.style.animation = 'none'; m.offsetWidth; m.style.animation = '' } }
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const ORD = ['', '1st', '2nd', '3rd', '4th'];
const fmt2 = t => { const c = Math.round(t * 100); return `${Math.floor(c / 6000)}:${(c % 6000 / 100).toFixed(2).padStart(5, '0')}` };
function finish() { state = 'end'; endClock = clock; const r = me.rank, t = Math.round(clock * 100) / 100, win = r === 1, nb = !best || t < best; if (nb) { best = t; run = { t, level: ch ? ch.level : level, g: pack(rec) }; store.set('run', run) }
  let good = win, next = win ? 'Next race' : 'Race again';
  if (ch) { const d = Math.abs(t - ch.t).toFixed(2), who = ch.name || 'your friend'; good = t < ch.t; $('eh').textContent = good ? 'You beat it!' : t === ch.t ? 'A dead heat!' : 'Not yet!'; $('el').textContent = good ? `${d} seconds faster than ${who}.` : t === ch.t ? `Exactly the same as ${who}.` : `${d} seconds behind ${who}.`; next = 'Race again' }
  else { if (win) { level++; store.set('level', level) } $('eh').textContent = win ? 'You won!' : r === 2 ? 'So close: 2nd' : `You came ${ORD[r]}`; $('el').textContent = win ? `The others will be faster in race ${level}.` : 'Slide through the bends, let go on the way out.' }
  $('et').textContent = fmt2(t); $('eb').textContent = nb ? 'Your best time yet' : `Your best: ${fmt2(best)}`; $('es').textContent = `${me.stars} stars, fastest lap ${fmt2(me.bestLap)}`; $('again').textContent = next; shareUI(); $('end').hidden = false; mode('over'); snd.fanfare(good); if (!touch) $('again').focus({ preventScroll: true }) }
// ---------- sending it to friends, and on the phone ----------
let touch = matchMedia('(pointer:coarse)').matches || !!opt.touch; const setTouch = () => { touch = true; document.body.classList.add('touch') };
function shareUI() { const on = !!(HOME && run && run.g); for (const b of document.querySelectorAll('.share')) { b.hidden = !on; b.textContent = on ? `Challenge a friend: ${fmt2(run.t)}` : '' } $('nm').hidden = !on; $('phone').hidden = touch || !HOME }
async function share() { if (!run) return; const name = cleanName($('nm').value), url = linkOf(run, name), text = `I drove ${fmt2(run.t)} in Little Red Car. Can you beat it?`; store.set('name', name);
  if (touch && navigator.share) { try { await navigator.share({ title: 'Little Red Car', text, url }); return } catch (e) { if (e.name === 'AbortError') return } }
  let ok = false; try { await navigator.clipboard.writeText(text + '\n' + url); ok = true } catch { } $('lt').textContent = ok ? 'The link is copied. Paste it in a message to your friend.' : 'Copy this link and send it to your friend:'; $('lk').value = url; $('qr').innerHTML = ''; $('link').hidden = false; $('lk').select() }
function phone() { const q = qrcode(0, 'M'); q.addData(HOME); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 12, scalable: true }); $('lt').textContent = 'Point the camera of your phone at this.'; $('lk').value = HOME; $('link').hidden = false }
function ai(c, i, dt) { const v = Math.max(6, c.f || 0), la = 5 + v * .32, lane = c.lane * .75 + Math.sin(c.prog * .012 + i * 2) * 1.1; const p = at(c.idx + la / DS, clamp(lane, -3.2, 3.2)); let a = Math.atan2(p.x - c.x, p.z - c.z) - c.h; a = Math.atan2(Math.sin(a), Math.cos(a));
  let k = 0; for (let q = 0; q < 16 + v * .5; q += 2) k = Math.max(k, Math.abs(T[(c.idx + Math.round(q / DS)) % N].k)); const lim = Math.sqrt((c.grip || 36) / Math.max(k, .001)); const s = c.f || 0;
  c.stuck = s < 2.5 && state === 'race' ? c.stuck + dt : Math.max(0, c.stuck - dt * 2); if (c.stuck > 1.2) { if (c.stuck > 2) c.stuck = 0; return { gas: 0, brake: 1, steer: -Math.sign(a), slide: 0 } }
  return { gas: s < lim, brake: s > lim + 5, steer: clamp(a * 2.6, -1, 1), slide: c.me && opt.drift && state === 'race' ? (Math.abs(p.k) > .045 && s > 12) || (c.drift && Math.abs(p.k) > .02) : 0 } }
// thumbs: left and right on one side, slide on the other. The car drives by itself.
const thumb = { l: 0, r: 0, s: 0, b: 0 }; function thumbs(e) { const o = { l: 0, r: 0, s: 0, b: 0 }; for (const q of e.touches) for (const k in o) { const b = $(k === 'b' ? 'tb_' : 't' + k).getBoundingClientRect(); if (b.width && q.clientX > b.left - 6 && q.clientX < b.right + 6 && q.clientY > b.top - 14 && q.clientY < b.bottom + 40) { o[k] = 1; break } } for (const k in o) if (thumb[k] !== o[k]) { thumb[k] = o[k]; $(k === 'b' ? 'tb_' : 't' + k).classList.toggle('on', !!o[k]) } }
for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) addEventListener(n, e => { if (n === 'touchstart') { setTouch(); if (snd.c && !paused && snd.c.state !== 'running') snd.c.resume() } thumbs(e); if (document.body.classList.contains('race') && !e.target.closest?.('button,input') && e.cancelable) e.preventDefault() }, { passive: false });
addEventListener('contextmenu', e => { if (touch && e.target.tagName !== 'INPUT') e.preventDefault() }); addEventListener('visibilitychange', () => { if (document.hidden) pause(true) }); addEventListener('hashchange', () => location.reload());
let pad = {};
function input() { const gp = [...(navigator.getGamepads?.() || [])].find(Boolean); let s = (keys.ArrowLeft || keys.KeyA ? 1 : 0) - (keys.ArrowRight || keys.KeyD ? 1 : 0), g = keys.ArrowUp || keys.KeyW, b = keys.ArrowDown || keys.KeyS, d = keys.Space || keys.ShiftLeft || keys.ShiftRight;
  if (gp) { if (Math.abs(gp.axes[0]) > .15) s = -gp.axes[0]; g ||= gp.buttons[7]?.pressed || gp.buttons[0]?.pressed; b ||= gp.buttons[6]?.pressed || gp.buttons[1]?.pressed; d ||= gp.buttons[5]?.pressed || gp.buttons[2]?.pressed; if (gp.buttons[9]?.pressed && !pad.s) press(); pad.s = gp.buttons[9]?.pressed }
  if (touch) { s = clamp(s + thumb.l - thumb.r, -1, 1); b ||= thumb.b; d ||= thumb.s; g ||= !b } return { gas: g, brake: b, steer: s, slide: d } }
function press() { if (state === 'title' || state === 'end') begin(); else if (paused) pause(false) }
function pause(p) { if (state === 'title' || state === 'end') return; paused = p; $('pause').hidden = !p; snd.hush(p) }
addEventListener('keydown', e => { if (e.target?.tagName === 'INPUT' || !$('link').hidden) { if (e.code === 'Escape') { $('link').hidden = true; e.target.blur?.() } if (e.code === 'Enter' && e.target.id === 'nm') share(); return } if (['Enter', 'Space'].includes(e.code) && e.target.tagName === 'BUTTON' && e.target.id !== 'go' && e.target.id !== 'again' && state !== 'race' && state !== 'count') return; if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); if (e.repeat) return; if (touch && e.code.startsWith('Arrow')) { touch = false; document.body.classList.remove('touch') } keys[e.code] = 1; if (e.code === 'Enter') { e.preventDefault(); press() } if (e.code === 'Space' && state === 'title') press(); if (e.code === 'KeyR' && state !== 'title') { paused = false; $('pause').hidden = true; snd.hush(false); begin() } if (e.code === 'KeyP' || e.code === 'Escape') pause(!paused); if (e.code === 'KeyM') $('mute').textContent = snd.mute() ? 'Sound off (M)' : 'Sound on (M)' });
addEventListener('keyup', e => { keys[e.code] = 0 }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; if (state === 'race') pause(true) });
$('go').onclick = $('again').onclick = begin; document.querySelectorAll('.share').forEach(b => b.onclick = share); $('phone').onclick = phone; $('lx').onclick = () => { $('link').hidden = true }; $('lk').onclick = e => e.target.select(); $('pz').onclick = e => { e.target.blur(); pause(true) }; $('nm').value = store.get('name', ''); $('resume').onclick = () => pause(false); $('mute').onclick = e => { $('mute').textContent = snd.mute() ? 'Sound off (M)' : 'Sound on (M)'; e.target.blur() };

function sim(dt) { time += dt;
  if (state === 'count') { cd -= dt; const n = Math.ceil(cd - .6); if (n !== prevCd) { prevCd = n; if (n > 0 && n < 4) { msg(n, 'count'); snd.beep(n) } else if (n <= 0) { msg('Go!', 'count go'); snd.beep(0); state = 'race'; const c = input(); if (c.gas || opt.bot) me.boost = .7 } } }
  const go = state === 'race' || state === 'end'; if (state === 'race') while (clock >= rec.length * REC && rec.length < 800) { const p = T[me.idx]; rec.push([me.prog + ((me.x - p.x) * p.tx + (me.z - p.z) * p.tz) / DS, me.off || 0]) } if (state === 'end') endClock += dt; if (state === 'race') clock += dt;
  if (go) cars.forEach((c, i) => { let q, top = TOP; if (c.me) { q = state === 'end' || opt.bot ? ai(c, 0, dt) : input(); if (state === 'end') top = 16; else if (opt.bot) { c.grip = 48 } }
      else { const gap = (me.prog - c.prog) * DS; top = TOP * (Math.min(1, .83 + (ch ? ch.level : level) * .025 + [.02, 0, -.02][i - 1]) + clamp(gap * .0011, -.07, .06)); c.grip = 30 + (ch ? ch.level : level) * 2; q = ai(c, i, dt) }
      const L0 = Math.floor(c.prog / N); c.step(dt, q, top); const L1 = Math.floor(c.prog / N); c.lapT += dt;
      if (L1 > c.lap - 1 && L1 >= 1 && L1 > (c.maxL || 0)) { c.maxL = L1; if (!c.bestLap || c.lapT < c.bestLap) c.bestLap = c.lapT; c.lapT = 0; if (c.me && state === 'race') { stars.forEach(s => s.got = 0); if (L1 < LAPS) { msg(L1 === LAPS - 1 ? 'Last lap!' : 'Lap ' + (L1 + 1)); snd.lap() } } }
      if (c.prog >= LAPS * N && !c.finish) { c.finish = clock || .001 }
      if (c.lost > 1.6 || (c.me && keys.KeyT)) { const p = at(c.idx, 0); Object.assign(c, { x: p.x, z: p.z, h: p.h, vx: p.x * 0, vz: 0, lost: 0, y: 0, vy: 0 }); if (c.me) camH = p.h } });
  if (go) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const a = cars[i], b = cars[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), R = 2.05; if (d < R && d > .01 && Math.abs(a.y - b.y) < 1) { const nx = dx / d, nz = dz / d, p = (R - d) / 2; a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p; const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (rv < 0) { const J = rv * .62; a.vx += nx * J; a.vz += nz * J; b.vx -= nx * J; b.vz -= nz * J; if ((a.me || b.me) && rv < -3) me.bump = -rv } } }
  if (state === 'race') { const o = cars.slice().sort((a, b) => (b.prog - a.prog)); o.forEach((c, i) => c.rank = i + 1); if (me.finish) finish() } }
let acc = { p: 0 };
function effects(dt) { const c = me, bx = -Math.sin(c.h), bz = -Math.cos(c.h), rx = Math.cos(c.h), rz = -Math.sin(c.h);
  for (const s of stars) if (!s.got && Math.hypot(s.x - c.x, s.z - c.z) < 1.9 && Math.abs(s.y - c.y - .6) < 1.7) { s.got = 1; c.stars++; c.spring = Math.min(1, c.spring + .1); snd.star(c.stars); for (let k = 0; k < 6; k++) puff(s.x, s.y, s.z, c.vx * .7 + (Math.random() - .5) * 8, 2 + Math.random() * 4, c.vz * .7 + (Math.random() - .5) * 8, .16, .5, '#ffd34e', 0, 12) }
  const dr = c.drift && !c.air; acc.p += dt; const tick = acc.p > .035; if (tick) acc.p = 0;
  for (const s of [1, -1]) { const x = c.x + bx * 1 + rx * .85 * s, z = c.z + bz * 1 + rz * .85 * s; mark('m' + s, x, z, c.h, dr); if (tick && dr) { puff(x, .25, z, bx * 2 + (Math.random() - .5) * 2, .8, bz * 2 + (Math.random() - .5) * 2, .5, .55, '#efe9dd', 1.5); if (c.spring > .3) puff(x, .2, z, bx * 5 + (Math.random() - .5) * 5, 2 + Math.random() * 3, bz * 5 + (Math.random() - .5) * 5, .13, .35, c.spring > .85 ? '#ff5a2a' : '#ffc21f', 0, 14) } if (tick && c.boost > 0) puff(x - rx * .4 * s, .5, z - rz * .4 * s, bx * 6, .5, bz * 6, .42, .3, Math.random() < .5 ? '#ffd34e' : '#ff7a2f', -.4); if (tick && Math.abs(c.off) > ROAD + .9 && c.f > 6) puff(x, .2, z, bx, 1, bz, .35, .5, '#dcbf94', 1) }
  if (c.fired) { snd.boost(c.fired); shake = .25; c.fired = 0 } if (c.bump) { snd.bump(c.bump); shake = Math.min(.5, c.bump * .03); c.bump = 0 } if (c.landed) { snd.bump(c.landed * .8); for (let k = 0; k < 8; k++) puff(c.x, .15, c.z, Math.cos(k * .8) * 5, .6, Math.sin(k * .8) * 5, .4, .45, '#efe9dd', 1); c.landed = 0 }
  if (state === 'end' && me.rank === 1 && Math.random() < dt * 40) puff(c.x + (Math.random() - .5) * 9, 5 + Math.random() * 2, c.z + (Math.random() - .5) * 9, 0, 0, 0, .2, 2.2, ['#d8322a', '#ffc21f', '#2f7de1', '#35a853', '#fff3d6'][Math.random() * 5 | 0], 0, 3) }
const look = new THREE.Vector3(), wide = f => camera.aspect < 1.2 ? clamp(2 * Math.atan(Math.tan(f * .4 * Math.PI / 180) / camera.aspect) * 180 / Math.PI, f, 94) : f; let fov = 62;
function cameraStep(dt) { if (state === 'title') { const a = .5 + Math.sin(time * .25) * .5, p = me, tall = camera.aspect < 1, r = tall ? 9 : 7.6; camera.fov = wide(40); camera.position.set(p.x + Math.sin(a) * r, 2.5, p.z + Math.cos(a) * r); const s = tall ? 0 : 1.9; look.set(p.x - Math.cos(a) * s, tall ? 3.3 : .85, p.z + Math.sin(a) * s); camera.lookAt(look); camera.updateProjectionMatrix(); return }
  const c = me, v = Math.hypot(c.vx, c.vz); let want = v > 5 && c.f > 0 ? Math.atan2(c.vx, c.vz) : c.h; let d = lerp(0, Math.atan2(Math.sin(want - camH), Math.cos(want - camH)), 1 - Math.exp(-dt * 5.5)); camH += d; const bo = c.boost > 0 ? 1 : 0;
  camD = lerp(camD, 6.9 + v * .035 + bo * 1.1, 1 - Math.exp(-dt * 4)); const o = state === 'end' ? time * .3 : 0; shake *= Math.exp(-dt * 7); const j = () => (Math.random() - .5) * shake;
  camera.position.set(c.x - Math.sin(camH + o) * camD + j(), 3.25 + c.y * .75 + j(), c.z - Math.cos(camH + o) * camD + j()); look.set(c.x + Math.sin(camH + o) * 3.2, 1.05 + c.y * .8, c.z + Math.cos(camH + o) * 3.2); camera.lookAt(look); const f = 62 + clamp(v / 38, 0, 1) * 10 + bo * 7; fov = lerp(fov, f, 1 - Math.exp(-dt * 6)); camera.fov = wide(fov); camera.updateProjectionMatrix() }
const mm = $('map'), mg = mm.getContext('2d'); let mapBg, hudN = 0; const mx = x => 12 + (x / W + .5) * (mm.width - 24), mz = z => 10 + (z / D + .5) * (mm.height - 20), was = {}; const put = (id, t) => { if (was[id] !== t) { was[id] = t; $(id).textContent = t } };
function hud() { const s = (me.boost > 0 ? clamp(me.boost / 1.85, 0, 1) : me.spring).toFixed(2); if (was.s !== s) $('spr').style.transform = `scaleX(${was.s = s})`; const k = me.boost > 0 ? 'boost' : me.spring > .85 ? 'full' : ''; if (was.k !== k) $('sg').className = was.k = k; if (hudN++ % 4) return;
  put('pos', ORD[me.rank]); put('lap', `Lap ${clamp(Math.floor(me.prog / N) + 1, 1, LAPS)} of ${LAPS}`); put('time', fmt(clock)); put('st', me.stars); if (ghost) { const d = clock - ghostTime(me.prog); put('vs', clock < 1 ? '' : (d <= 0 ? '-' : '+') + Math.abs(d).toFixed(1) + ' s'); $('vs').className = 't ' + (d <= 0 ? 'ahead' : 'behind') }
  if (!mapBg) { mapBg = document.createElement('canvas'); mapBg.width = mm.width; mapBg.height = mm.height; const g = mapBg.getContext('2d'); g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= N; i += 6) g[i ? 'lineTo' : 'moveTo'](mx(T[i % N].x), mz(T[i % N].z)); g.closePath(); g.strokeStyle = 'rgba(38,28,20,.85)'; g.lineWidth = 13; g.stroke(); g.strokeStyle = '#fff3d6'; g.lineWidth = 7; g.stroke(); g.fillStyle = '#261c14'; g.fillRect(mx(T[START].x) - 2, mz(T[START].z) - 9, 4, 18) }
  mg.clearRect(0, 0, mm.width, mm.height); mg.drawImage(mapBg, 0, 0); for (const c of [...cars.slice(1), me]) { mg.beginPath(); mg.arc(mx(c.x), mz(c.z), c.me ? 9 : 7, 0, 7); mg.fillStyle = c.color || '#d81e1e'; mg.fill(); mg.lineWidth = 2; mg.strokeStyle = '#261c14'; mg.stroke() } }
// ---------- keeping it smooth ----------
let ft = 16, fn = 0, good = 0; function pace(ms) { ft = lerp(ft, ms, .06); if (++fn < 45 || opt.scale) return; const w = innerWidth * innerHeight * scale * scale; if ((ft > 21 && w > 36e4) || (ft > 30 && w > 2e5)) { scale *= ft > 34 ? .78 : .88; fit(); fn = 0; good = 0 } else if (ft < 17.4 && scale < maxScale) { if (++good > 300) { scale = Math.min(maxScale, scale * 1.12); fit(); fn = 0; good = -900 } } }let last = 0, frames = 0; function frame(t) { requestAnimationFrame(frame); let ms = t - last; const calm = state === 'title' || state === 'end' ? (!document.hasFocus() ? 150 : soft ? 48 : 0) : 0; if (ms < calm) return; last = t; if (ms > 500) ms = 16; frames++; if (paused) return; if (!calm) pace(ms); /* at rest it leaves the computer alone */ tickAll(Math.min(.1, ms / 1000)) }
function tickAll(dt) { const n = Math.max(1, Math.ceil(dt * 110)); for (let i = 0; i < n; i++) sim(dt / n); cars.forEach(c => c.show(dt)); showGhost(dt); if (state !== 'title') effects(dt); stepPuffs(dt); showStars(time); cameraStep(dt); if (state !== 'title') hud(); snd.run(me, state, dt); renderer.render(scene, camera) }
// for tests only: drives with real key presses or thumbs on the glass, on and off as a person does
const held = {}; function hands(kind) { if (state !== 'race') { return } const v = Math.max(6, me.f), p = at(me.idx + (5 + v * .3) / DS, 0); let a = Math.atan2(p.x - me.x, p.z - me.z) - me.h; a = Math.atan2(Math.sin(a), Math.cos(a)); const k = Math.abs(at(me.idx + 8 / DS).k), w = { l: a > .07, r: a < -.07, s: kind !== 'plain' && k > .045 && v > 14, b: 0, u: 1 };
  if (kind === 'touch') { const pts = Object.keys(w).filter(q => w[q] && q !== 'u').map((q, i) => { const b = $(q === 'b' ? 'tb_' : 't' + q).getBoundingClientRect(); return new Touch({ identifier: i, target: document.body, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }) }); document.body.dispatchEvent(new TouchEvent(pts.length ? 'touchstart' : 'touchend', { touches: pts, bubbles: true, cancelable: true })) }
  else { const M = { l: 'ArrowLeft', r: 'ArrowRight', s: 'Space', u: 'ArrowUp' }; for (const q in M) if (!!w[q] !== !!held[q]) { held[q] = w[q]; dispatchEvent(new KeyboardEvent(w[q] ? 'keydown' : 'keyup', { code: M[q], bubbles: true, cancelable: true })) } } }
(async () => { await loadCar(); await buildWorld(); me = new Car(null, 'You', true); cars = [me, ...RIV.map(r => new Car(r[0], r[1], false))]; mkPuffs(); mkSkid(); mkStars(); cars.forEach(c => { c.maxL = 0 }); const g0 = grid; grid(); if (touch) setTouch(); try { await document.fonts.load('800 46px Baloo') } catch { } mkGhost(); if (ch) { $('tb').textContent = `${ch.name || 'Your friend'} drove ${fmt2(ch.t)}. Beat it!`; $('tb').className = 'dare t'; $('go').textContent = 'Take the challenge' } else if (best) $('tb').textContent = `Best time ${fmt2(best)}. Race ${level} is next.`; shareUI();
  window.__g = { get s() { return { link: run && linkOf(run, 'Sam & Jo'), ghost: ghost && [ghost.x, ghost.z, ghost.g.visible, $('vs').textContent], lost: renderer.getContext().isContextLost(), state, clock, level, scale, ft, frames, cars: cars.map(c => ({ n: c.name, prog: +(c.prog / N).toFixed(3), f: +(c.f || 0).toFixed(1), off: +(c.off || 0).toFixed(1), rank: c.rank, fin: c.finish, bl: c.bestLap, st: c.stars })) , info: renderer.info.render, near: props.colliders.map(k => { const i = near(k.x, k.z); let m = 99; for (let u = -1; u <= 1; u += .1) for (let v = -1; v <= 1; v += .25) { const X = k.r ? k.x : k.x + u * k.w * Math.cos(k.a) + v * k.d * Math.sin(k.a), Z = k.r ? k.z : k.z - u * k.w * Math.sin(k.a) + v * k.d * Math.cos(k.a); const q = near(X, Z); m = Math.min(m, Math.hypot(T[q].x - X, T[q].z - Z) - (k.r || 0)) } return [k.x, k.z, +(m - ROAD).toFixed(1)] }).filter(a => a[2] < 1.6), LEN, minR: 1 / Math.max(...T.map(p => Math.abs(p.k))) } } };
  camera.position.set(0, 4, 0); $('load').hidden = true; mode('title');
  if (opt.sim) { document.body.classList.add('sim'); if (+opt.sim > 0) begin(); const log = []; let t = 0; while (t < +opt.sim + 1e-6) { if (opt.hands && Math.round(t * 60) % 6 === 0) hands(opt.hands); tickLogic(1 / 60); t += 1 / 60; if (opt.log && Math.abs(t % +opt.log) < 1 / 60) log.push({ t: +t.toFixed(1), ...window.__g.s }) } if (opt.top) { camera.position.set(0, 125, .01); camera.fov = 52; camera.lookAt(0, 0, 0); camera.updateProjectionMatrix(); renderer.render(scene, camera) } else tickAll(1 / 60); const pre = document.createElement('pre'); pre.id = 'log'; pre.style.cssText = 'position:fixed;left:0;top:0;width:60px;height:8px;overflow:hidden;font-size:4px;z-index:9';pre.textContent = 'LOG' + JSON.stringify(log.length ? log : window.__g.s) + 'GOL'; document.body.append(pre) } else { if (opt.bench) { begin(); const pre = document.createElement('pre'); pre.id = 'log'; pre.style.cssText = 'position:fixed;left:0;bottom:80px;font-size:13px;z-index:9;color:#000;background:#fff'; document.body.append(pre); let f0 = 0; setInterval(() => { pre.textContent += JSON.stringify({ fps: (frames - f0) / 3, scale, w: renderer.domElement.width, calls: renderer.info.render.calls, tri: renderer.info.render.triangles }) + '\n'; f0 = frames }, 3000) } requestAnimationFrame(t => { last = t; frame(t) }) } })();
function tickLogic(dt) { sim(dt / 2); sim(dt / 2); cars.forEach(c => c.show(dt)); effects(dt); stepPuffs(dt); cameraStep(dt) }
