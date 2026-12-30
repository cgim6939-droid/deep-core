// 지상 마을: 집, 강화장, 광석 판매대, 광산 입구. 캔버스로 만든 고해상도 텍스처를 쓴다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SURF, MINE, BUILDINGS, SPOTS } from './layout.js';
import { mineFrames } from './worldgen.js';
import { makeRng } from './noise.js';

const rng = makeRng(4242);
const rand = (a, b) => a + rng() * (b - a);

// ---------- 텍스처 ----------
function canvasTex(size, draw, repeat = 1) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  draw(ctx, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.repeat.set(repeat, repeat);
  return t;
}

function noiseFill(ctx, s, base, amt, step = 2) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += step) for (let x = 0; x < s; x += step) {
    const v = (rng() - 0.5) * amt;
    ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    ctx.fillRect(x, y, step, step);
  }
}

const TEX = {};
function textures() {
  if (TEX.ready) return TEX;
  // 세로 널빤지
  TEX.planks = canvasTex(256, (c, s) => {
    noiseFill(c, s, '#8a5c32', 0.1);
    const n = 6, w = s / n;
    for (let i = 0; i < n; i++) {
      c.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,230,200'},${rand(0.02, 0.12)})`;
      c.fillRect(i * w, 0, w, s);
      for (let k = 0; k < 14; k++) { // 나뭇결
        c.strokeStyle = `rgba(60,30,10,${rand(0.08, 0.25)})`;
        c.lineWidth = rand(0.6, 1.6);
        c.beginPath();
        const x = i * w + rand(3, w - 3);
        c.moveTo(x, 0);
        c.bezierCurveTo(x + rand(-4, 4), s * 0.3, x + rand(-4, 4), s * 0.7, x + rand(-3, 3), s);
        c.stroke();
      }
      c.fillStyle = 'rgba(30,15,5,0.7)';
      c.fillRect(i * w, 0, 2, s);
      c.fillStyle = 'rgba(255,220,170,0.15)';
      c.fillRect(i * w + 2, 0, 1, s);
      // 못
      for (const y of [s * 0.12, s * 0.88]) { c.fillStyle = '#2b2520'; c.beginPath(); c.arc(i * w + w / 2, y, 2.2, 0, 7); c.fill(); }
    }
  });
  // 굵은 각목 (어두운 나무)
  TEX.timber = canvasTex(128, (c, s) => {
    noiseFill(c, s, '#4a2f18', 0.12);
    for (let k = 0; k < 40; k++) {
      c.strokeStyle = `rgba(20,10,4,${rand(0.15, 0.4)})`;
      c.lineWidth = rand(0.5, 1.5);
      const y = rand(0, s);
      c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(s * 0.3, y + rand(-3, 3), s * 0.6, y + rand(-3, 3), s, y + rand(-2, 2)); c.stroke();
    }
  });
  // 돌벽
  TEX.stone = canvasTex(256, (c, s) => {
    noiseFill(c, s, '#5d5a55', 0.08);
    const rows = 7, rh = s / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -rand(10, 30) : 0;
      while (x < s) {
        const w = rand(28, 56);
        const g = 110 + rng() * 40 | 0;
        const tint = rng() < 0.3 ? [g + 10, g, g - 12] : [g, g - 2, g - 6];
        c.fillStyle = `rgb(${tint})`;
        const rr = 6;
        c.beginPath();
        c.roundRect(x + 2, r * rh + 2, w - 4, rh - 4, rr);
        c.fill();
        // 위쪽 하이라이트, 아래 그림자
        c.fillStyle = 'rgba(255,255,255,0.12)';
        c.fillRect(x + 5, r * rh + 3, w - 10, 3);
        c.fillStyle = 'rgba(0,0,0,0.18)';
        c.fillRect(x + 5, r * rh + rh - 6, w - 10, 3);
        for (let k = 0; k < 18; k++) { c.fillStyle = `rgba(0,0,0,${rand(0.05, 0.15)})`; c.fillRect(x + rand(4, w - 6), r * rh + rand(4, rh - 6), 2, 2); }
        x += w;
      }
    }
  });
  // 회벽
  TEX.plaster = canvasTex(256, (c, s) => {
    noiseFill(c, s, '#e6d6b4', 0.06, 2);
    for (let k = 0; k < 30; k++) {
      c.fillStyle = `rgba(150,120,80,${rand(0.03, 0.08)})`;
      c.beginPath(); c.ellipse(rand(0, s), rand(0, s), rand(8, 30), rand(4, 16), rand(0, 3), 0, 7); c.fill();
    }
  });
  // 지붕 기와
  const shingles = (base, dark) => canvasTex(256, (c, s) => {
    c.fillStyle = dark; c.fillRect(0, 0, s, s);
    const rows = 8, rh = s / rows, tw = s / 8;
    for (let r = 0; r < rows; r++) {
      for (let i = -1; i < 9; i++) {
        const x = i * tw + (r % 2 ? tw / 2 : 0);
        const g = c.createLinearGradient(0, r * rh, 0, r * rh + rh);
        const k = rand(0.85, 1.12);
        const [R, G, B] = base;
        g.addColorStop(0, `rgb(${R * k * 0.75 | 0},${G * k * 0.75 | 0},${B * k * 0.75 | 0})`);
        g.addColorStop(0.75, `rgb(${R * k | 0},${G * k | 0},${B * k | 0})`);
        g.addColorStop(1, `rgb(${R * k * 0.6 | 0},${G * k * 0.6 | 0},${B * k * 0.6 | 0})`);
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x + 1, r * rh);
        c.lineTo(x + tw - 1, r * rh);
        c.lineTo(x + tw - 1, r * rh + rh * 0.7);
        c.quadraticCurveTo(x + tw / 2, r * rh + rh * 1.12, x + 1, r * rh + rh * 0.7);
        c.closePath();
        c.fill();
      }
    }
  });
  TEX.roofRed = shingles([176, 70, 46], '#3a160e');
  TEX.roofBlue = shingles([62, 88, 128], '#141c2a');
  TEX.roofGreen = shingles([70, 110, 70], '#152515');
  // 줄무늬 천막
  TEX.canvas = canvasTex(256, (c, s) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      c.fillStyle = i % 2 ? '#efe3c4' : '#2f7d5b';
      c.fillRect(i * s / n, 0, s / n, s);
    }
    for (let k = 0; k < 4000; k++) { c.fillStyle = `rgba(0,0,0,${rand(0.02, 0.06)})`; c.fillRect(rand(0, s), rand(0, s), 1, 2); }
    for (let y = 0; y < s; y += 3) { c.fillStyle = 'rgba(255,255,255,0.04)'; c.fillRect(0, y, s, 1); }
  });
  TEX.metal = canvasTex(128, (c, s) => { noiseFill(c, s, '#6c6f75', 0.12, 1); });
  TEX.rust = canvasTex(128, (c, s) => {
    noiseFill(c, s, '#5a4a40', 0.12, 1);
    for (let k = 0; k < 40; k++) { c.fillStyle = `rgba(150,70,30,${rand(0.1, 0.3)})`; c.beginPath(); c.arc(rand(0, s), rand(0, s), rand(2, 8), 0, 7); c.fill(); }
  });
  TEX.bark = canvasTex(128, (c, s) => {
    noiseFill(c, s, '#4f3620', 0.15);
    for (let k = 0; k < 30; k++) { c.fillStyle = `rgba(20,10,5,${rand(0.2, 0.5)})`; c.fillRect(rand(0, s), 0, rand(1, 3), s); }
  });
  TEX.ready = true;
  return TEX;
}

// 크기와 상관없이 텍스처 밀도가 같도록 위치 기반 UV 를 다시 매긴다
function worldUV(geo, scale = 1) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv.setXY(i, u / scale, v / scale);
  }
  uv.needsUpdate = true;
  return geo;
}

// ---------- 재질 ----------
const M = {};
function mats() {
  if (M.ready) return M;
  const T = textures();
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
  M.planks = std({ map: T.planks });
  M.timber = std({ map: T.timber, roughness: 0.9 });
  M.stone = std({ map: T.stone, roughness: 0.95 });
  M.plaster = std({ map: T.plaster, roughness: 0.95 });
  M.roofRed = std({ map: T.roofRed, roughness: 0.8 });
  M.roofBlue = std({ map: T.roofBlue, roughness: 0.8 });
  M.roofGreen = std({ map: T.roofGreen, roughness: 0.8 });
  M.canvas = std({ map: T.canvas, side: THREE.DoubleSide, roughness: 1 });
  M.iron = std({ map: T.metal, color: '#9aa0a8', metalness: 0.75, roughness: 0.45 });
  M.darkIron = std({ map: T.metal, color: '#3c3e44', metalness: 0.7, roughness: 0.55 });
  M.rust = std({ map: T.rust, metalness: 0.4, roughness: 0.8 });
  M.bark = std({ map: T.bark });
  M.brass = std({ color: '#c9a14a', metalness: 0.9, roughness: 0.3 });
  M.gold = std({ color: '#ffcf4a', metalness: 1, roughness: 0.25, emissive: '#5a3a00', emissiveIntensity: 0.3 });
  M.glass = new THREE.MeshStandardMaterial({ color: '#ffd889', emissive: '#ffb84d', emissiveIntensity: 1.6, roughness: 0.2 });
  M.fire = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8a2a').multiplyScalar(3) });
  M.coals = new THREE.MeshStandardMaterial({ color: '#3a1408', emissive: '#ff5a10', emissiveIntensity: 2.2, roughness: 1, flatShading: true });
  M.water = new THREE.MeshStandardMaterial({ color: '#2a4f66', roughness: 0.1, metalness: 0.2 });
  M.leaf = [0, 1, 2].map(i => std({ color: ['#3f7d34', '#4d8f3a', '#356b2e'][i], flatShading: true, roughness: 0.9 }));
  M.flower = ['#ff6a8a', '#ffd24a', '#a87cff', '#ffffff', '#ff8a3a'].map(c => std({ color: c, roughness: 0.7 }));
  M.hay = std({ color: '#d8b75a', roughness: 1 });
  M.rope = std({ color: '#b89a6a', roughness: 1 });
  M.paper = std({ color: '#efe6cf', roughness: 1 });
  M.ready = true;
  return M;
}

// ---------- 기본 도형 ----------
function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
function box(w, h, d, mat, x, y, z, uvScale = 1) {
  return mesh(worldUV(new THREE.BoxGeometry(w, h, d), uvScale), mat, x, y, z);
}
function cyl(rt, rb, h, mat, x, y, z, seg = 16) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
}
// 두 점 사이 각목
function beam(a, b, t, mat) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const m = box(t, len, t, mat, 0, 0, 0, 0.6);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize());
  return m;
}

// 박공 지붕: 용마루가 로컬 x 축. 바닥 y = 0
function gableRoof(len, span, rise, mat, trimMat, overhang = 0.45) {
  const g = new THREE.Group();
  const half = span / 2 + overhang;
  const slope = Math.atan2(rise, span / 2);
  const slab = Math.hypot(half, rise * half / (span / 2));
  for (const s of [-1, 1]) {
    const geo = new THREE.BoxGeometry(len + overhang * 2, 0.16, slab);
    const uv = geo.attributes.uv;
    const p = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.6, p.getZ(i) / 1.6);
    const m = mesh(geo, mat);
    m.rotation.x = s * slope;
    m.position.set(0, rise - Math.sin(slope) * slab / 2 + 0.08, s * Math.cos(slope) * slab / 2);
    g.add(m);
    // 처마 끝 나무 띠
    const fascia = box(len + overhang * 2, 0.22, 0.08, trimMat, 0, rise - Math.sin(slope) * slab - 0.02, s * Math.cos(slope) * slab);
    g.add(fascia);
  }
  const ridge = cyl(0.11, 0.11, len + overhang * 2 + 0.1, trimMat, 0, rise + 0.1, 0, 10);
  ridge.rotation.z = Math.PI / 2;
  g.add(ridge);
  return g;
}

// 박공벽 (삼각형)
function gableWall(span, rise, mat, thick = 0.12) {
  const sh = new THREE.Shape();
  sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, rise); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick / 2);
  geo.computeVertexNormals();
  worldUV(geo, 1);
  return mesh(geo, mat);
}

// 고해상도 간판
function signTexture(text, { bg = '#5a3a1c', fg = '#ffe3a0', icon = '' } = {}) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 256;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, bg); g.addColorStop(1, '#2a1708');
  c.fillStyle = g;
  c.beginPath(); c.roundRect(8, 8, 1008, 240, 34); c.fill();
  // 나뭇결
  for (let k = 0; k < 60; k++) {
    c.strokeStyle = `rgba(0,0,0,${rand(0.05, 0.15)})`;
    c.lineWidth = rand(1, 3);
    const y = rand(20, 236);
    c.beginPath(); c.moveTo(20, y); c.bezierCurveTo(300, y + rand(-6, 6), 700, y + rand(-6, 6), 1004, y); c.stroke();
  }
  c.lineWidth = 10; c.strokeStyle = '#2a1708';
  c.beginPath(); c.roundRect(14, 14, 996, 228, 30); c.stroke();
  c.lineWidth = 3; c.strokeStyle = 'rgba(255,210,140,0.35)';
  c.beginPath(); c.roundRect(28, 28, 968, 200, 22); c.stroke();
  for (const [x, y] of [[44, 44], [980, 44], [44, 212], [980, 212]]) {
    c.fillStyle = '#c9a14a'; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(x - 3, y - 3, 3, 0, 7); c.fill();
  }
  c.font = 'bold 120px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const label = icon ? `${icon} ${text}` : text;
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillText(label, 516, 140);
  const tg = c.createLinearGradient(0, 70, 0, 200);
  tg.addColorStop(0, '#fff6d8'); tg.addColorStop(1, fg);
  c.fillStyle = tg; c.fillText(label, 512, 134);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function signBoard(text, w, opts) {
  const g = new THREE.Group();
  const h = w / 4;
  const board = mesh(new THREE.BoxGeometry(w, h, 0.08), [M.timber, M.timber, M.timber, M.timber,
    new THREE.MeshStandardMaterial({ map: signTexture(text, opts), roughness: 0.7 }), M.timber]);
  g.add(board);
  return g;
}

// 쇠사슬로 매단 간판
function hangingSign(text, w, drop, opts) {
  const g = new THREE.Group();
  const s = signBoard(text, w, opts);
  s.position.y = -drop - w / 8;
  g.add(s);
  const link = new THREE.TorusGeometry(0.035, 0.01, 6, 10);
  for (const x of [-w * 0.38, w * 0.38]) {
    for (let k = 0; k < Math.ceil(drop / 0.06); k++) {
      const l = mesh(link, M.darkIron, x, -k * 0.06 - 0.03, 0, false);
      l.rotation.y = k % 2 ? Math.PI / 2 : 0;
      g.add(l);
    }
  }
  return g;
}

function lantern(withPost = true) {
  const g = new THREE.Group();
  const y = withPost ? 2.5 : 0;
  if (withPost) {
    g.add(cyl(0.07, 0.09, 2.6, M.timber, 0, 1.3, 0, 8));
    g.add(cyl(0.16, 0.2, 0.12, M.stone, 0, 0.06, 0, 8));
    const arm = box(0.5, 0.06, 0.06, M.darkIron, 0.22, 2.55, 0);
    g.add(arm);
  }
  const L = new THREE.Group();
  L.position.set(withPost ? 0.42 : 0, withPost ? y - 0.12 : 0, 0);
  L.add(cyl(0.02, 0.02, 0.12, M.darkIron, 0, 0.02, 0, 6));
  L.add(cyl(0.05, 0.13, 0.1, M.darkIron, 0, -0.08, 0, 4));
  const glass = cyl(0.1, 0.085, 0.24, M.glass, 0, -0.25, 0, 4);
  glass.castShadow = false;
  L.add(glass);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    L.add(box(0.018, 0.26, 0.018, M.darkIron, Math.cos(a) * 0.1, -0.25, Math.sin(a) * 0.1));
  }
  L.add(cyl(0.12, 0.08, 0.05, M.darkIron, 0, -0.39, 0, 4));
  g.add(L);
  return g;
}

function barrel(h = 0.9, r = 0.32, water = false) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(r * (0.86 + Math.sin(t * Math.PI) * 0.14), t * h)); }
  const geo = new THREE.LatheGeometry(pts, 18);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * h);
  g.add(mesh(geo, M.planks));
  for (const t of [0.12, 0.88]) {
    const hoop = mesh(new THREE.TorusGeometry(r * (0.86 + Math.sin(t * Math.PI) * 0.14) + 0.005, 0.018, 6, 24), M.darkIron, 0, t * h, 0);
    hoop.rotation.x = Math.PI / 2;
    g.add(hoop);
  }
  const top = mesh(new THREE.CircleGeometry(r * 0.85, 18), water ? M.water : M.planks, 0, water ? h - 0.08 : h - 0.02, 0, false);
  top.rotation.x = -Math.PI / 2;
  g.add(top);
  return g;
}

function crate(s = 0.6) {
  const g = new THREE.Group();
  g.add(box(s * 0.94, s * 0.94, s * 0.94, M.planks, 0, s / 2, 0, 0.8));
  for (const y of [0.04, s - 0.04]) for (const z of [-1, 1]) g.add(box(s, 0.07, 0.07, M.timber, 0, y, z * s / 2));
  for (const y of [0.04, s - 0.04]) for (const x of [-1, 1]) g.add(box(0.07, 0.07, s, M.timber, x * s / 2, y, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(box(0.07, s, 0.07, M.timber, x * s / 2, s / 2, z * s / 2));
  return g;
}

const ORE_LOOK = {
  coal: { color: '#2a2a2c', metal: 0, rough: 0.9 },
  copper: { color: '#d07a42', metal: 0.8, rough: 0.4 },
  iron: { color: '#c9b8a6', metal: 0.7, rough: 0.45 },
  gold: { color: '#ffcf4a', metal: 1, rough: 0.25, glow: 0.25 },
  crystal: { color: '#c39aff', metal: 0, rough: 0.1, glow: 0.9 },
  diamond: { color: '#8ff4ff', metal: 0, rough: 0.05, glow: 0.9 },
};
const oreMats = {};
function oreMat(k) {
  if (!oreMats[k]) {
    const o = ORE_LOOK[k];
    oreMats[k] = new THREE.MeshStandardMaterial({ color: o.color, metalness: o.metal, roughness: o.rough, flatShading: true,
      emissive: o.glow ? o.color : '#000', emissiveIntensity: o.glow || 0 });
  }
  return oreMats[k];
}
const oreGeo = new THREE.IcosahedronGeometry(1, 0);
// 광석 덩어리 무더기
function orePile(kind, n, w, d, y0 = 0) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const r = rand(0.05, 0.09);
    const m = mesh(oreGeo, oreMat(kind), rand(-w / 2, w / 2), y0 + r * 0.8 + (i > n * 0.6 ? r : 0), rand(-d / 2, d / 2));
    m.scale.set(r, r * rand(0.8, 1.2), r);
    m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    g.add(m);
  }
  return g;
}

function tree(scale = 1) {
  const g = new THREE.Group();
  const h = rand(2.2, 3.2) * scale;
  g.add(cyl(0.12 * scale, 0.2 * scale, h, M.bark, 0, h / 2, 0, 8));
  const geo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 5; i++) {
    const r = rand(0.8, 1.3) * scale;
    const m = mesh(geo, M.leaf[i % 3], rand(-0.6, 0.6) * scale, h + rand(-0.2, 1.0) * scale, rand(-0.6, 0.6) * scale);
    m.scale.set(r, r * 0.85, r);
    m.rotation.set(rand(0, 3), rand(0, 3), 0);
    g.add(m);
  }
  return g;
}

function flowerBox(w) {
  const g = new THREE.Group();
  g.add(box(w, 0.18, 0.22, M.planks, 0, 0, 0));
  const stemGeo = new THREE.SphereGeometry(0.05, 6, 4);
  for (let i = 0; i < w * 9; i++) {
    const m = mesh(stemGeo, M.flower[(rng() * M.flower.length) | 0], rand(-w / 2 + 0.05, w / 2 - 0.05), 0.12 + rand(0, 0.06), rand(-0.06, 0.06), false);
    g.add(m);
  }
  for (let i = 0; i < w * 6; i++) {
    const m = mesh(stemGeo, M.leaf[0], rand(-w / 2 + 0.05, w / 2 - 0.05), 0.1, rand(-0.08, 0.08), false);
    m.scale.set(1.3, 0.7, 1.3);
    g.add(m);
  }
  return g;
}

// 덧문 달린 창문 (벽 앞면 z = 0 기준)
function windowUnit(w = 1, h = 1.1) {
  const g = new THREE.Group();
  const pane = mesh(new THREE.PlaneGeometry(w, h), M.glass, 0, 0, 0.01, false);
  g.add(pane);
  const t = 0.09;
  g.add(box(w + t * 2, t, 0.12, M.timber, 0, h / 2 + t / 2, 0.04));
  g.add(box(w + t * 2 + 0.12, t, 0.2, M.timber, 0, -h / 2 - t / 2, 0.08));
  g.add(box(t, h, 0.12, M.timber, -w / 2 - t / 2, 0, 0.04));
  g.add(box(t, h, 0.12, M.timber, w / 2 + t / 2, 0, 0.04));
  g.add(box(0.05, h, 0.06, M.timber, 0, 0, 0.04));
  g.add(box(w, 0.05, 0.06, M.timber, 0, 0, 0.04));
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * (w / 2 + t), 0, 0.06);
    const p = box(w / 2, h, 0.05, M.planks, s * w / 4, 0, 0, 0.7);
    sh.add(p);
    for (const y of [-h / 3, h / 3]) sh.add(box(w / 2, 0.07, 0.03, M.timber, s * w / 4, y, 0.03));
    sh.rotation.y = s * 1.15;
    g.add(sh);
  }
  const fb = flowerBox(w + 0.15);
  fb.position.set(0, -h / 2 - 0.22, 0.18);
  g.add(fb);
  return g;
}

function door(w = 1.2, h = 2.1) {
  const g = new THREE.Group();
  g.add(box(w, h, 0.08, M.planks, 0, h / 2, 0.04, 0.8));
  for (const y of [0.3, h - 0.3]) g.add(box(w * 0.9, 0.12, 0.04, M.timber, 0, y, 0.1));
  g.add(beam([-w * 0.42, 0.35, 0.1], [w * 0.42, h - 0.35, 0.1], 0.1, M.timber));
  for (const y of [0.3, h - 0.3]) g.add(box(0.35, 0.05, 0.02, M.darkIron, -w / 2 + 0.2, y, 0.13));
  g.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), M.brass, w / 2 - 0.15, h * 0.48, 0.14));
  // 문틀
  g.add(box(0.14, h + 0.14, 0.16, M.timber, -w / 2 - 0.07, h / 2, 0.05));
  g.add(box(0.14, h + 0.14, 0.16, M.timber, w / 2 + 0.07, h / 2, 0.05));
  g.add(box(w + 0.42, 0.16, 0.2, M.timber, 0, h + 0.07, 0.06));
  return g;
}

// 굴뚝 연기
class Smoke {
  constructor(parent, x, y, z, color = '#d8d4cc') {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.8)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(cv);
    this.p = [];
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, opacity: 0 }));
      parent.add(s);
      this.p.push({ s, t: i / 14 * 4 });
    }
    this.o = new THREE.Vector3(x, y, z);
  }
  update(dt) {
    for (const q of this.p) {
      q.t += dt;
      if (q.t > 4) q.t -= 4;
      const k = q.t / 4;
      q.s.position.set(this.o.x + Math.sin(q.t * 1.3) * 0.2 + k * 1.2, this.o.y + k * 4, this.o.z + Math.cos(q.t) * 0.2);
      q.s.scale.setScalar(0.5 + k * 1.8);
      q.s.material.opacity = Math.sin(k * Math.PI) * 0.45;
    }
  }
}

// 로컬 좌표(정면이 +z)로 지은 건물을 월드에 놓는다
function place(group, b) {
  group.position.set(b.x, SURF, b.z);
  group.rotation.y = b.face === 'x+' ? Math.PI / 2 : b.face === 'x-' ? -Math.PI / 2 : 0;
  return group;
}

// ---------- 집 ----------
function buildHome(smokes) {
  const b = BUILDINGS.home;
  const W = b.sx, D = b.sz, H = 3.3, F = 0.45;
  const g = new THREE.Group();
  g.add(box(W + 0.3, F, D + 0.3, M.stone, 0, F / 2, 0, 1.5));
  g.add(box(W, H, D, M.plaster, 0, F + H / 2, 0, 2));
  // 목조 골조
  const t = 0.2, fz = D / 2 + 0.02, top = F + H;
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) g.add(box(t + 0.05, H, t + 0.05, M.timber, x, F + H / 2, z));
  for (const y of [F + 0.1, F + H * 0.55, top - 0.1]) {
    g.add(box(W + 0.05, t, t, M.timber, 0, y, fz));
    g.add(box(W + 0.05, t, t, M.timber, 0, y, -fz));
    g.add(box(t, t, D, M.timber, W / 2 + 0.02, y, 0));
    g.add(box(t, t, D, M.timber, -W / 2 - 0.02, y, 0));
  }
  for (const x of [-1.25, 1.25, -3.3, 3.3]) g.add(box(t, H, t, M.timber, x, F + H / 2, fz));
  g.add(beam([-W / 2, F + H * 0.55, fz + 0.02], [-3.3, top - 0.1, fz + 0.02], 0.16, M.timber));
  g.add(beam([W / 2, F + H * 0.55, fz + 0.02], [3.3, top - 0.1, fz + 0.02], 0.16, M.timber));
  // 문, 창문
  const d = door(1.2, 2.15);
  d.position.set(0, F, fz + 0.02);
  g.add(d);
  for (const x of [-2.3, 2.3]) {
    const w = windowUnit(0.95, 1.05);
    w.position.set(x, F + 1.75, fz + 0.05);
    g.add(w);
  }
  for (const s of [-1, 1]) {
    const w = windowUnit(0.9, 1.0);
    w.position.set(s * (W / 2 + 0.05), F + 1.75, 0);
    w.rotation.y = s * Math.PI / 2;
    g.add(w);
  }
  // 현관 계단과 작은 차양
  g.add(box(1.8, 0.2, 0.8, M.stone, 0, 0.1, fz + 0.4, 1));
  g.add(box(1.5, 0.2, 0.5, M.stone, 0, 0.3, fz + 0.3, 1));
  const canopy = gableRoof(1.8, 1.3, 0.45, M.roofBlue, M.timber, 0.15);
  canopy.rotation.y = Math.PI / 2;
  canopy.position.set(0, F + 2.55, fz + 0.5);
  g.add(canopy);
  for (const x of [-0.75, 0.75]) g.add(beam([x, F + 2.0, fz], [x, F + 2.55, fz + 0.9], 0.1, M.timber));
  // 지붕
  const roof = gableRoof(W, D, 2.4, M.roofBlue, M.timber);
  roof.position.y = top;
  g.add(roof);
  for (const s of [-1, 1]) {
    const gw = gableWall(D, 2.4, M.plaster);
    gw.rotation.y = Math.PI / 2;
    gw.position.set(s * W / 2, top, 0);
    g.add(gw);
    const tw = box(0.16, 0.16, D, M.timber, s * (W / 2 + 0.03), top + 0.05, 0);
    g.add(tw);
    const vent = windowUnit(0.5, 0.5);
    vent.children.length = 6; // 덧문·화분 없이
    vent.position.set(s * (W / 2 + 0.08), top + 0.8, 0);
    vent.rotation.y = s * Math.PI / 2;
    g.add(vent);
  }
  // 굴뚝
  g.add(box(0.8, 3.0, 0.8, M.stone, 2.6, top + 1.4, -1.2, 1));
  g.add(box(1.0, 0.15, 1.0, M.stone, 2.6, top + 2.95, -1.2, 1));
  // 집 옆: 장작더미, 벤치, 꽃밭
  const wood = new THREE.Group();
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) {
    const log = cyl(0.12, 0.12, 1.0, M.bark, 0, 0.12 + r * 0.22, (i - (5 - r) / 2) * 0.25, 10);
    log.rotation.x = Math.PI / 2; log.rotation.z = Math.PI / 2;
    wood.add(log);
  }
  wood.position.set(-W / 2 - 0.8, 0, -0.5);
  wood.rotation.y = Math.PI / 2;
  g.add(wood);
  const bench = new THREE.Group();
  bench.add(box(1.6, 0.08, 0.4, M.planks, 0, 0.45, 0));
  bench.add(box(1.6, 0.35, 0.06, M.planks, 0, 0.72, -0.18));
  for (const x of [-0.7, 0.7]) bench.add(box(0.08, 0.45, 0.36, M.timber, x, 0.22, 0));
  bench.position.set(3.4, F - 0.45, fz + 0.75);
  g.add(bench);
  const sign = hangingSign('집', 1.1, 0.25, { bg: '#34507a' });
  const arm = box(0.9, 0.08, 0.08, M.darkIron, 0, 0, 0);
  const hs = new THREE.Group();
  hs.add(arm);
  sign.position.set(0.25, 0, 0);
  hs.add(sign);
  hs.position.set(-1.3, F + 2.6, fz + 0.45);
  hs.rotation.y = Math.PI / 2;
  g.add(hs);
  place(g, b);
  smokes.push([g, 2.6, top + 3.1, -1.2]);
  return g;
}

// ---------- 강화장 (대장간) ----------
function buildForge(smokes, lights) {
  const b = BUILDINGS.upgrade;
  const W = b.sz, D = b.sx, H = 3.6, F = 0.35;
  const g = new THREE.Group();
  g.add(box(W + 0.3, F, D + 0.3, M.stone, 0, F / 2, 0, 1.5));
  g.add(box(W, H, D, M.stone, 0, F + H / 2, 0, 1.5));
  const fz = D / 2, top = F + H;
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) g.add(box(0.32, H, 0.32, M.stone, x, F + H / 2, z, 1));
  g.add(box(W + 0.1, 0.24, 0.24, M.timber, 0, top - 0.12, fz + 0.02));
  // 큰 문 (열려 있음) + 안쪽 불빛
  const open = box(2.0, 2.5, 0.05, new THREE.MeshStandardMaterial({ color: '#120a05', emissive: '#c2410c', emissiveIntensity: 0.22 }), 0.6, F + 1.25, fz + 0.01);
  open.castShadow = false;
  g.add(open);
  g.add(box(0.2, 2.7, 0.24, M.timber, -0.5, F + 1.35, fz + 0.04));
  g.add(box(0.2, 2.7, 0.24, M.timber, 1.7, F + 1.35, fz + 0.04));
  g.add(box(2.6, 0.24, 0.28, M.timber, 0.6, F + 2.75, fz + 0.05));
  const leaf = new THREE.Group();
  leaf.add(box(1.0, 2.45, 0.08, M.planks, 0.5, 1.22, 0, 0.8));
  for (const y of [0.4, 2.0]) leaf.add(box(1.0, 0.1, 0.04, M.darkIron, 0.5, y, 0.06));
  leaf.position.set(1.7, F, fz + 0.06);
  leaf.rotation.y = -1.9;
  g.add(leaf);
  const w1 = windowUnit(0.9, 0.9);
  w1.position.set(-2.4, F + 1.9, fz + 0.04);
  g.add(w1);
  // 지붕
  const roof = gableRoof(W, D, 2.2, M.roofRed, M.timber);
  roof.position.y = top;
  g.add(roof);
  for (const s of [-1, 1]) {
    const gw = gableWall(D, 2.2, M.stone);
    gw.rotation.y = Math.PI / 2;
    gw.position.set(s * W / 2, top, 0);
    g.add(gw);
  }
  // 앞 작업장 차양 (기둥 + 경사 지붕)
  const LZ = 2.7;
  for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) {
    g.add(box(0.22, 2.9, 0.22, M.timber, x, 1.45, fz + LZ));
    g.add(beam([x, 2.2, fz + LZ], [x, 2.9, fz + LZ - 0.7], 0.12, M.timber));
  }
  g.add(box(W - 0.4, 0.22, 0.22, M.timber, 0, 2.9, fz + LZ));
  const lean = new THREE.Group();
  const slab = mesh(new THREE.BoxGeometry(W + 0.2, 0.12, LZ + 0.6), M.roofRed);
  const uv = slab.geometry.attributes.uv, pp = slab.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) / 1.6, pp.getZ(i) / 1.6);
  lean.add(slab);
  lean.rotation.x = 0.22;
  lean.position.set(0, 3.35, fz + LZ / 2 + 0.1);
  g.add(lean);
  const sign = signBoard('강화소', 3.0, { bg: '#7a2a1c', icon: '⚒' });
  sign.position.set(0, 3.45, fz + LZ + 0.3);
  sign.rotation.x = -0.15;
  g.add(sign);

  // 화로: 돌 화덕 + 불타는 숯 + 후드와 연통
  const hx = -2.6, hz = fz + 1.0;
  g.add(box(1.6, 0.9, 1.2, M.stone, hx, 0.45, hz, 0.8));
  g.add(box(1.3, 0.12, 0.9, M.darkIron, hx, 0.92, hz));
  const coals = orePile('coal', 26, 1.0, 0.6, 0.95);
  coals.children.forEach(c => { c.material = M.coals; });
  g.add(coals);
  const hood = mesh(new THREE.CylinderGeometry(0.25, 0.85, 0.8, 4), M.darkIron, hx, 2.05, hz);
  hood.rotation.y = Math.PI / 4;
  g.add(hood);
  g.add(cyl(0.18, 0.18, 1.6, M.darkIron, hx, 3.1, hz, 10));
  const fire = mesh(new THREE.ConeGeometry(0.16, 0.45, 8), M.fire, hx, 1.2, hz, false);
  fire.userData.keep = true; // 일렁이는 불꽃은 따로 둔다
  g.add(fire);
  const forgeLight = new THREE.PointLight('#ff8a3a', 6, 7, 1.6);
  forgeLight.position.set(hx, 1.4, hz + 0.3);
  g.add(forgeLight);
  lights.push({ light: forgeLight, base: 6, fire });
  // 풀무
  const bel = new THREE.Group();
  const bshape = new THREE.Shape();
  bshape.moveTo(0, -0.25); bshape.lineTo(0.55, -0.12); bshape.lineTo(0.55, 0.12); bshape.lineTo(0, 0.25); bshape.closePath();
  const bgeo = new THREE.ExtrudeGeometry(bshape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 });
  bel.add(mesh(bgeo, new THREE.MeshStandardMaterial({ color: '#6b3d22', roughness: 0.9 })));
  bel.rotation.set(Math.PI / 2, 0, 0);
  bel.position.set(hx + 0.8, 0.7, hz + 0.1);
  g.add(bel);

  // 모루 (월드 칸 13,13 근처)
  const anvil = new THREE.Group();
  const stump = cyl(0.28, 0.32, 0.55, M.bark, 0, 0.27, 0, 12);
  anvil.add(stump);
  const prof = new THREE.Shape();
  prof.moveTo(-0.38, 0); prof.lineTo(0.3, 0); prof.lineTo(0.3, 0.12); prof.lineTo(0.12, 0.18); prof.lineTo(0.14, 0.3);
  prof.lineTo(0.42, 0.32); prof.quadraticCurveTo(0.62, 0.34, 0.68, 0.4); prof.lineTo(0.3, 0.44); prof.lineTo(-0.42, 0.44);
  prof.lineTo(-0.44, 0.32); prof.lineTo(-0.2, 0.3); prof.lineTo(-0.18, 0.18); prof.lineTo(-0.38, 0.12); prof.closePath();
  const ageo = new THREE.ExtrudeGeometry(prof, { depth: 0.22, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
  ageo.translate(0, 0, -0.11);
  const am = mesh(ageo, M.darkIron, 0, 0.55, 0);
  anvil.add(am);
  const hammer = new THREE.Group();
  hammer.add(cyl(0.018, 0.022, 0.38, M.timber, 0, 0.19, 0, 8));
  hammer.add(box(0.16, 0.07, 0.07, M.iron, 0, 0.38, 0));
  hammer.rotation.z = Math.PI / 2 - 0.2;
  hammer.position.set(-0.1, 1.03, 0.05);
  anvil.add(hammer);
  anvil.position.set(-1.5, 0, fz + 1.6);
  g.add(anvil);
  // 담금질 물통
  const q = barrel(0.75, 0.34, true);
  q.position.set(2.5, 0, fz + 0.5);
  g.add(q);
  // 숫돌
  const gs = new THREE.Group();
  const wheel = cyl(0.36, 0.36, 0.12, M.stone, 0, 0.75, 0, 24);
  wheel.rotation.z = Math.PI / 2;
  gs.add(wheel);
  for (const x of [-0.12, 0.12]) { gs.add(beam([x, 0, -0.25], [x, 0.78, 0], 0.07, M.timber)); gs.add(beam([x, 0, 0.25], [x, 0.78, 0], 0.07, M.timber)); }
  gs.position.set(1.2, 0, fz + 2.2);
  g.add(gs);
  // 벽에 걸린 연장 거치대
  const rack = new THREE.Group();
  rack.add(box(1.8, 0.1, 0.08, M.timber, 0, 0, 0));
  for (let i = 0; i < 4; i++) {
    const tl = new THREE.Group();
    tl.add(cyl(0.015, 0.015, 0.6, M.timber, 0, -0.3, 0, 6));
    tl.add(i % 2 ? box(0.14, 0.06, 0.05, M.iron, 0, -0.6, 0) : box(0.04, 0.16, 0.04, M.iron, 0, -0.66, 0));
    tl.position.set(-0.6 + i * 0.4, 0, 0.05);
    rack.add(tl);
  }
  rack.position.set(-2.4, F + 3.0, fz + 0.06);
  g.add(rack);
  // 쌓인 광석 상자
  const c1 = crate(0.55);
  c1.position.set(3.0, 0, fz + 1.6);
  c1.add(orePile('iron', 10, 0.4, 0.4, 0.55));
  g.add(c1);
  place(g, b);
  smokes.push([g, hx, 3.95, hz, '#9a948c']);
  return g;
}

// ---------- 광석 판매대 ----------
function buildShop(lights) {
  const b = BUILDINGS.shop;
  const W = b.sz, D = b.sx, H = 3.0;
  const g = new THREE.Group();
  // 뒤 창고
  g.add(box(W, 0.25, D, M.stone, 0, 0.12, 0, 1.5));
  g.add(box(W, H, 0.15, M.planks, 0, H / 2, -D / 2, 0.9));
  for (const s of [-1, 1]) g.add(box(0.15, H, D, M.planks, s * W / 2, H / 2, 0, 0.9));
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) g.add(box(0.25, H + 0.3, 0.25, M.timber, x, (H + 0.3) / 2, z));
  g.add(box(W + 0.2, 0.22, 0.22, M.timber, 0, H + 0.2, D / 2));
  const roof = gableRoof(W, D, 1.6, M.roofGreen, M.timber);
  roof.position.y = H + 0.3;
  g.add(roof);
  for (const s of [-1, 1]) {
    const gw = gableWall(D, 1.6, M.planks);
    gw.rotation.y = Math.PI / 2;
    gw.position.set(s * W / 2, H + 0.3, 0);
    g.add(gw);
  }
  // 창고 안 선반 + 광석 (빛나는 보석)
  for (const [y, kinds] of [[0.9, ['coal', 'copper', 'iron']], [1.6, ['crystal', 'gold', 'diamond']], [2.3, ['iron', 'copper', 'coal']]]) {
    g.add(box(W - 0.4, 0.06, 0.6, M.planks, 0, y, -D / 2 + 0.4));
    kinds.forEach((k, i) => {
      const p = orePile(k, 9, 0.9, 0.35, y + 0.03);
      p.position.set(-W / 3 + i * W / 3, 0, -D / 2 + 0.42);
      g.add(p);
    });
  }
  // 카운터 (월드 x 35~37)
  const cz = D / 2 + 1.0;
  const counter = new THREE.Group();
  counter.add(box(W - 0.6, 1.0, 0.8, M.planks, 0, 0.5, 0, 0.8));
  counter.add(box(W - 0.3, 0.1, 1.0, M.timber, 0, 1.05, 0));
  for (let i = 0; i < 5; i++) counter.add(box(0.12, 0.9, 0.04, M.timber, -W / 2 + 0.6 + i * (W - 1.2) / 4, 0.48, 0.41));
  counter.add(box(W - 0.6, 0.1, 0.04, M.timber, 0, 0.15, 0.41));
  counter.add(box(W - 0.6, 0.1, 0.04, M.timber, 0, 0.85, 0.41));
  counter.position.z = cz;
  g.add(counter);
  // 카운터 위 진열: 광석 쟁반들
  const trays = ['copper', 'iron', 'gold', 'crystal', 'diamond'];
  trays.forEach((k, i) => {
    const tr = new THREE.Group();
    tr.add(box(0.7, 0.08, 0.5, M.planks, 0, 0.04, 0, 0.5));
    for (const s of [-1, 1]) { tr.add(box(0.7, 0.1, 0.04, M.timber, 0, 0.09, s * 0.25)); tr.add(box(0.04, 0.1, 0.5, M.timber, s * 0.35, 0.09, 0)); }
    tr.add(orePile(k, 8, 0.5, 0.32, 0.08));
    // 가격표
    const tag = mesh(new THREE.PlaneGeometry(0.22, 0.12), M.paper, 0, 0.12, 0.3, false);
    tag.rotation.x = -0.5;
    tr.add(tag);
    tr.position.set(-W / 2 + 0.75 + i * (W - 1.5) / 4, 1.1, cz - 0.05);
    tr.rotation.y = rand(-0.1, 0.1);
    g.add(tr);
  });
  // 저울
  const scale = new THREE.Group();
  scale.add(cyl(0.12, 0.15, 0.05, M.brass, 0, 0.025, 0));
  scale.add(cyl(0.015, 0.015, 0.45, M.brass, 0, 0.25, 0, 8));
  scale.add(box(0.6, 0.02, 0.02, M.brass, 0, 0.47, 0));
  for (const s of [-1, 1]) {
    scale.add(cyl(0.004, 0.004, 0.18, M.darkIron, s * 0.28, 0.38, 0, 4));
    scale.add(cyl(0.1, 0.07, 0.03, M.brass, s * 0.28, 0.28, 0, 16));
  }
  scale.add(orePile('gold', 3, 0.1, 0.1, 0.3).translateX(-0.28));
  scale.position.set(W / 2 - 0.45, 1.1, cz + 0.18);
  g.add(scale);
  // 금화 더미
  const coinGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 14);
  for (let s = 0; s < 3; s++) for (let i = 0; i < 4 + s * 2; i++)
    g.add(mesh(coinGeo, M.gold, -W / 2 + 0.4 + s * 0.11 + rand(-0.01, 0.01), 1.11 + i * 0.013, cz + 0.25 + rand(-0.01, 0.01), false));
  // 천막: 창고 처마에서 카운터 앞으로 휘어진 줄무늬 천
  const awn = new THREE.PlaneGeometry(W + 0.6, 2.4, 24, 10);
  const ap = awn.attributes.position;
  for (let i = 0; i < ap.count; i++) {
    const x = ap.getX(i), y = ap.getY(i);
    const t = (y + 1.2) / 2.4; // 0 = 바깥, 1 = 창고 쪽
    const sag = Math.sin(((x + (W + 0.6) / 2) / (W + 0.6)) * Math.PI * 4) * 0.04;
    ap.setXYZ(i, x, H + 0.2 - (1 - t) * 0.9 - Math.sin(t * Math.PI) * 0.12 - sag, D / 2 + (1 - t) * 2.4);
  }
  awn.computeVertexNormals();
  const awning = mesh(awn, M.canvas, 0, 0, 0);
  g.add(awning);
  // 물결 모양 천막 끝단
  const scallop = new THREE.CircleGeometry(0.2, 12, Math.PI, Math.PI);
  const n = Math.round((W + 0.6) / 0.4);
  for (let i = 0; i < n; i++) {
    const m = mesh(scallop, i % 2 ? M.canvas : new THREE.MeshStandardMaterial({ color: '#2f7d5b', side: THREE.DoubleSide, roughness: 1 }),
      -(W + 0.6) / 2 + 0.2 + i * 0.4, H + 0.2 - 0.9, D / 2 + 2.4, false);
    g.add(m);
  }
  for (const x of [-W / 2 - 0.1, W / 2 + 0.1]) g.add(box(0.16, H - 0.7, 0.16, M.timber, x, (H - 0.7) / 2, D / 2 + 2.35));
  // 천막 모서리 등불
  for (const x of [-W / 2 + 0.2, W / 2 - 0.2]) {
    const l = lantern(false);
    l.position.set(x, H - 0.78, D / 2 + 2.25);
    g.add(l);
  }
  const sign = hangingSign('광석 판매대', 2.6, 0.35, { bg: '#2f5d45', icon: '💎' });
  sign.position.set(0, H + 1.7, D / 2 + 0.35);
  g.add(sign);
  g.add(box(3.0, 0.1, 0.1, M.timber, 0, H + 1.72, D / 2 + 0.35));
  // 옆에 통과 상자
  const b1 = barrel(0.9);
  b1.position.set(W / 2 + 0.6, 0, D / 2 + 0.6);
  g.add(b1);
  const c1 = crate(0.6); c1.position.set(-W / 2 - 0.6, 0, D / 2 + 0.3); g.add(c1);
  const c2 = crate(0.5); c2.position.set(-W / 2 - 0.55, 0.6, D / 2 + 0.3); c2.rotation.y = 0.4; g.add(c2);
  c1.add(orePile('copper', 10, 0.45, 0.45, 0.6));
  // 기대 놓은 곡괭이
  const pick = new THREE.Group();
  pick.add(cyl(0.02, 0.025, 1.0, M.timber, 0, 0.5, 0, 8));
  const head = mesh(new THREE.TorusGeometry(0.32, 0.03, 6, 20, Math.PI * 0.7), M.iron, 0, 0.98, 0);
  head.rotation.z = Math.PI * 0.15;
  pick.add(head);
  pick.rotation.z = 0.25;
  pick.position.set(W / 2 + 0.35, 0, D / 2 + 1.3);
  g.add(pick);
  place(g, b);
  return g;
}

// ---------- 광산 입구 ----------
function buildMine(lights) {
  const g = new THREE.Group();
  const { x0, x1, face, flatEnd } = MINE;
  const cx = (x0 + x1 + 1) / 2;
  const L = x0 - 0.15, R = x1 + 1.15, z = face - 0.05;
  // 정면 갱목 문틀
  for (const x of [L, R]) {
    g.add(box(0.32, 3.4, 0.32, M.timber, x, SURF + 1.7, z));
    g.add(box(0.45, 0.25, 0.45, M.stone, x, SURF + 0.12, z));
  }
  g.add(box(R - L + 0.9, 0.36, 0.4, M.timber, cx, SURF + 3.3, z));
  for (const s of [-1, 1]) g.add(beam([cx + s * (R - L) / 2, SURF + 2.5, z + 0.05], [cx + s * ((R - L) / 2 - 0.8), SURF + 3.2, z + 0.05], 0.16, M.timber));
  g.add(signBoardFacingVillage('광산 입구', cx, SURF + 3.95, z - 0.3));
  for (const x of [L - 0.35, R + 0.35]) {
    const l = lantern(false);
    l.position.set(x, SURF + 2.7, z - 0.25);
    g.add(l);
    g.add(box(0.35, 0.06, 0.06, M.darkIron, x + (x < cx ? 0.17 : -0.17), SURF + 2.75, z - 0.2));
  }
  // 갱도 안 지지대
  for (const f of mineFrames()) {
    const zz = f.z + 0.5, y = f.y;
    for (const x of [x0 + 0.13, x1 + 0.87]) g.add(box(0.22, 2.9, 0.22, M.timber, x, y + 1.45, zz));
    g.add(box(x1 - x0 + 1, 0.24, 0.26, M.timber, cx, y + 2.88, zz));
  }
  // 레일
  const railZ0 = face - 6, railZ1 = flatEnd + 1;
  for (const x of [cx - 0.35, cx + 0.35]) g.add(box(0.06, 0.08, railZ1 - railZ0, M.iron, x, SURF + 0.1, (railZ0 + railZ1) / 2));
  for (let zz = railZ0 + 0.3; zz < railZ1; zz += 0.6) g.add(box(1.1, 0.06, 0.18, M.timber, cx, SURF + 0.03, zz));
  // 광차
  const cart = new THREE.Group();
  const tub = new THREE.Shape();
  tub.moveTo(-0.55, 0); tub.lineTo(0.55, 0); tub.lineTo(0.7, 0.6); tub.lineTo(-0.7, 0.6); tub.closePath();
  const tgeo = new THREE.ExtrudeGeometry(tub, { depth: 0.8, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 });
  tgeo.translate(0, 0, -0.4);
  cart.add(mesh(tgeo, M.rust, 0, 0.25, 0));
  for (const y of [0.35, 0.75]) cart.add(box(1.5, 0.06, 0.9, M.darkIron, 0, y, 0));
  for (const sx of [-0.4, 0.4]) for (const sz of [-0.36, 0.36]) {
    const wh = cyl(0.15, 0.15, 0.06, M.darkIron, sx, 0.18, sz, 14);
    wh.rotation.x = Math.PI / 2;
    cart.add(wh);
  }
  cart.add(orePile('coal', 22, 1.1, 0.6, 0.72));
  cart.add(orePile('copper', 6, 0.9, 0.5, 0.8));
  cart.rotation.y = Math.PI / 2;
  cart.position.set(cx, SURF, face - 3.5);
  g.add(cart);
  // 앞마당: 상자, 통, 곡괭이 걸이
  const c1 = crate(0.7); c1.position.set(L - 1.2, SURF, face - 1.2); g.add(c1);
  const c2 = crate(0.55); c2.position.set(L - 1.1, SURF + 0.7, face - 1.25); c2.rotation.y = 0.5; g.add(c2);
  const b1 = barrel(0.95); b1.position.set(R + 1.1, SURF, face - 1.0); g.add(b1);
  const b2 = barrel(0.95); b2.position.set(R + 1.7, SURF, face - 1.6); g.add(b2);
  return g;
}

function signBoardFacingVillage(text, x, y, z) {
  const s = signBoard(text, 2.8, { bg: '#3d2712', icon: '⛏' });
  s.position.set(x, y, z);
  s.rotation.y = Math.PI; // 보드 앞면(+z)을 마을(-z) 쪽으로
  return s;
}

// 움직이지 않는 메시를 재질별로 합쳐 그리기 호출을 줄인다
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  const remove = [];
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || o.userData.keep) return;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
    if (!geo.attributes.uv || !geo.attributes.normal) return;
    geo.applyMatrix4(o.matrixWorld);
    const key = `${o.material.uuid}:${o.castShadow}`;
    if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, list: [] });
    groups.get(key).list.push(geo);
    remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  for (const { mat, cast, list } of groups.values()) {
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    root.add(m);
  }
  root.updateMatrixWorld(true);
}

// ---------- 마을 전체 ----------
export function buildVillage(scene) {
  mats();
  const g = new THREE.Group();
  const smokes = [], fires = [];
  g.add(buildHome(smokes));
  g.add(buildForge(smokes, fires));
  g.add(buildShop(fires));
  g.add(buildMine(fires));

  // 가로등
  for (const [x, z, r] of [[21.6, 9.5, 0], [27.4, 9.5, Math.PI], [21.6, 19.5, 0], [27.4, 19.5, Math.PI], [15.5, 15.2, -Math.PI / 2], [33.5, 15.2, -Math.PI / 2]]) {
    const l = lantern(true);
    l.position.set(x, SURF, z);
    l.rotation.y = r;
    g.add(l);
  }
  // 나무와 꽃밭 (마을 가장자리)
  for (const [x, z, s] of [[2.5, 3, 1.1], [3.5, 19, 1], [14, 3, 0.9], [33, 3, 1], [45, 4, 1.15], [45, 19.5, 1], [17, 20, 0.85], [31.5, 20.5, 0.9], [2.5, 9, 0.8]]) {
    const t = tree(s);
    t.position.set(x, SURF, z);
    t.rotation.y = rand(0, 6);
    g.add(t);
  }
  for (const [x, z, w] of [[17.5, 6.5, 1.6], [30.5, 6.5, 1.6], [30, 17.6, 1.4], [18.8, 17.6, 1.4]]) {
    const f = flowerBox(w);
    f.children[0].visible = false;
    f.position.set(x, SURF + 0.02, z);
    f.scale.set(1, 1, 4);
    g.add(f);
  }
  // 건초 더미
  for (const [x, z] of [[3.6, 14.5], [3.6, 16.2]]) {
    const h = cyl(0.45, 0.45, 0.9, M.hay, x, SURF + 0.45, z, 16);
    h.rotation.x = Math.PI / 2;
    g.add(h);
  }
  // 게시판
  const nb = new THREE.Group();
  for (const x of [-0.75, 0.75]) nb.add(box(0.12, 2.0, 0.12, M.timber, x, 1.0, 0));
  nb.add(box(1.7, 1.0, 0.08, M.planks, 0, 1.4, 0, 0.8));
  nb.add(gableRoof(1.9, 0.5, 0.25, M.roofRed, M.timber, 0.05).translateY(1.95));
  for (let i = 0; i < 4; i++) {
    const p = mesh(new THREE.PlaneGeometry(0.32, 0.4), M.paper, -0.55 + i * 0.37, 1.4 + rand(-0.15, 0.15), 0.05, false);
    p.rotation.z = rand(-0.12, 0.12);
    nb.add(p);
  }
  nb.position.set(30.5, SURF, 16.5);
  nb.rotation.y = -0.6;
  g.add(nb);
  // 울타리
  const fence = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 1.5);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      g.add(box(0.13, 1.0, 0.13, M.timber, x, SURF + 0.5, z, 0.5));
    }
    for (const y of [0.4, 0.8]) {
      const r = box(len, 0.08, 0.06, M.planks, (ax + bx) / 2, SURF + y, (az + bz) / 2, 0.6);
      r.rotation.y = -Math.atan2(bz - az, bx - ax);
      g.add(r);
    }
  };
  // 가운데를 비워 문을 낸다 (바깥 언덕으로 나갈 수 있다)
  fence(0.6, 0.6, 21.5, 0.6); fence(26.5, 0.6, 47.4, 0.6);
  fence(0.6, 0.6, 0.6, 8.5); fence(0.6, 13.5, 0.6, 21);
  fence(47.4, 0.6, 47.4, 8.5); fence(47.4, 13.5, 47.4, 21);
  for (const [x, z] of [[21.5, 0.6], [26.5, 0.6], [0.6, 8.5], [0.6, 13.5], [47.4, 8.5], [47.4, 13.5]]) {
    g.add(box(0.22, 1.5, 0.22, M.timber, x, SURF + 0.75, z, 0.5));   // 문기둥
    g.add(box(0.3, 0.1, 0.3, M.timber, x, SURF + 1.52, z, 0.5));
  }

  mergeStatic(g);
  scene.add(g);

  let time = 0;
  const smoke = smokes.map(([parent, x, y, z, c]) => new Smoke(parent, x, y, z, c));
  return {
    spots: SPOTS,
    group: g,
    update(dt) {
      time += dt;
      for (const s of smoke) s.update(dt);
      for (const f of fires) {
        const k = 0.8 + Math.sin(time * 11) * 0.1 + Math.sin(time * 23.7) * 0.08 + Math.sin(time * 5.3) * 0.06;
        f.light.intensity = f.base * k;
        if (f.fire) f.fire.scale.set(1, k * 1.15, 1);
      }
    },
  };
}
