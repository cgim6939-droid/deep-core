// 복셀 데이터, 청크 메시, 사다리, 레이캐스트
import * as THREE from 'three';
import { B, BLOCKS, isOpaque, tileFor } from './blocks.js';
import { WX, WY, WZ, SURF, idx, generate } from './worldgen.js';
import { terrainHeight } from './layout.js';

const OUT = 56; // 맵 밖으로 걸어갈 수 있는 거리 (graphics.js 의 바깥 지형 폭보다 조금 좁게)
import { ATLAS_COLS, ATLAS_ROWS } from './textures.js';
import { hash3 } from './noise.js';

export const CS = 16;
const NCX = WX / CS, NCY = WY / CS, NCZ = WZ / CS;

const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.8 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.8 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.5 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.68 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.68 },
];
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const INSET = 0.02;
const AO_CURVE = [0.42, 0.62, 0.82, 1];

export class World {
  constructor(scene, materials, seed, saved = null, shallow = false) {
    this.scene = scene;
    this.materials = materials; // [기본, 발광]
    const g = generate(seed, shallow);
    this.data = g.data;
    this.diffs = new Map();
    this.ladders = new Map(); // index -> { nx, nz, mesh }
    this.ladderGeo = new THREE.PlaneGeometry(1, 1);
    this.ladderMat = materials.ladder;

    if (saved) {
      const d = saved.diffs;
      for (let i = 0; i < d.length; i += 2) { this.data[d[i]] = d[i + 1]; this.diffs.set(d[i], d[i + 1]); }
    }
    const ladderList = saved ? saved.ladders || [] : g.ladders;
    for (let i = 0; i < ladderList.length; i++) {
      const [li, nx, nz] = ladderList[i];
      if (this.data[li] === B.LADDER) this.addLadderMesh(li, nx, nz);
    }
    this.torches = new Map(); // index -> { n, mesh, pos }
    const torchList = saved ? saved.torches || [] : g.torches;
    for (const [ti, nx, ny, nz] of torchList) if (this.data[ti] === B.TORCH) this.addTorchMesh(ti, nx, ny, nz);

    this.chunks = new Array(NCX * NCY * NCZ).fill(null);
    this.dirty = new Set();
    for (let i = 0; i < this.chunks.length; i++) this.dirty.add(i);
  }

  get(x, y, z) {
    if (y < 0) return B.BEDROCK;
    if (y >= WY) return B.AIR;
    if (x < 0 || z < 0 || x >= WX || z >= WZ) return this.outside(x, y, z);
    return this.data[idx(x, y, z)];
  }

  meshGet(x, y, z) {
    if (y >= 0 && y < WY && (x < 0 || z < 0 || x >= WX || z >= WZ)) return B.BEDROCK;
    return this.get(x, y, z);
  }

  // 맵 밖: 주변 언덕 위를 걸어 다닐 수 있다 (캘 수는 없음 → 보이지 않는 단단한 땅)
  outside(x, y, z) {
    if (x < -OUT || z < -OUT || x >= WX + OUT || z >= WZ + OUT) return B.BARRIER;
    return y < SURF + terrainHeight(x, z) ? B.BARRIER : B.AIR;
  }

  set(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= WX || y >= WY || z >= WZ) return;
    const i = idx(x, y, z);
    this.data[i] = id;
    this.diffs.set(i, id);
    const cx = Math.floor(x / CS), cy = Math.floor(y / CS), cz = Math.floor(z / CS);
    this.markDirty(cx, cy, cz);
    const lx = x % CS, ly = y % CS, lz = z % CS;
    if (lx === 0) this.markDirty(cx - 1, cy, cz);
    if (lx === CS - 1) this.markDirty(cx + 1, cy, cz);
    if (ly === 0) this.markDirty(cx, cy - 1, cz);
    if (ly === CS - 1) this.markDirty(cx, cy + 1, cz);
    if (lz === 0) this.markDirty(cx, cy, cz - 1);
    if (lz === CS - 1) this.markDirty(cx, cy, cz + 1);
  }

  markDirty(cx, cy, cz) {
    if (cx < 0 || cy < 0 || cz < 0 || cx >= NCX || cy >= NCY || cz >= NCZ) return;
    this.dirty.add(cx + NCX * (cz + NCZ * cy));
  }

  // ---- 사다리 ----
  addLadder(x, y, z, nx, nz) {
    this.set(x, y, z, B.LADDER);
    this.addLadderMesh(idx(x, y, z), nx, nz);
  }

  addLadderMesh(i, nx, nz) {
    const x = i % WX, z = Math.floor(i / WX) % WZ, y = Math.floor(i / (WX * WZ));
    const mesh = new THREE.Mesh(this.ladderGeo, this.ladderMat);
    mesh.position.set(x + 0.5 - nx * 0.45, y + 0.5, z + 0.5 - nz * 0.45);
    mesh.lookAt(mesh.position.x + nx, mesh.position.y, mesh.position.z + nz);
    this.scene.add(mesh);
    this.ladders.set(i, { nx, nz, mesh });
  }

  removeLadder(x, y, z) {
    const i = idx(x, y, z);
    const l = this.ladders.get(i);
    if (l) { this.scene.remove(l.mesh); this.ladders.delete(i); }
    this.set(x, y, z, B.AIR);
  }

  ladderAt(x, y, z) {
    if (this.get(x, y, z) !== B.LADDER) return null;
    return this.ladders.get(idx(x, y, z)) || null;
  }

  // ---- 횃불 ----
  addTorch(x, y, z, nx, ny, nz) {
    this.set(x, y, z, B.TORCH);
    this.addTorchMesh(idx(x, y, z), nx, ny, nz);
  }

  addTorchMesh(i, nx, ny, nz) {
    const x = i % WX, z = Math.floor(i / WX) % WZ, y = Math.floor(i / (WX * WZ));
    const T = World.torchParts();
    const g = new THREE.Group();
    const stick = new THREE.Mesh(T.stick, T.wood);
    stick.position.y = 0.2;
    const head = new THREE.Mesh(T.head, T.coal);
    head.position.y = 0.42;
    const flame = new THREE.Mesh(T.flame, T.fire);
    flame.position.y = 0.53;
    const glow = new THREE.Sprite(T.glow);
    glow.scale.setScalar(0.7);
    glow.position.y = 0.55;
    g.add(stick, head, flame, glow);
    if (ny > 0) g.position.set(x + 0.5, y, z + 0.5);
    else {
      // 벽에 비스듬히 꽂는다
      g.position.set(x + 0.5 - nx * 0.38, y + 0.18, z + 0.5 - nz * 0.38);
      g.rotation.set(nz * 0.45, 0, -nx * 0.45);
    }
    this.scene.add(g);
    const lightPos = new THREE.Vector3();
    g.updateMatrixWorld(true);
    glow.getWorldPosition(lightPos);
    this.torches.set(i, { n: [nx, ny, nz], mesh: g, flame, glow, pos: lightPos, seed: Math.random() * 10 });
  }

  removeTorch(x, y, z) {
    const i = idx(x, y, z);
    const t = this.torches.get(i);
    if (t) { this.scene.remove(t.mesh); this.torches.delete(i); }
    this.set(x, y, z, B.AIR);
  }

  // 불꽃 일렁임
  animate(time) {
    for (const t of this.torches.values()) {
      const f = 0.85 + Math.sin(time * 13 + t.seed) * 0.08 + Math.sin(time * 7.3 + t.seed * 2) * 0.07;
      t.flame.scale.set(1, f * 1.1, 1);
      t.glow.scale.setScalar(0.6 + f * 0.2);
      t.flicker = f;
    }
  }

  static torchParts() {
    if (World._torch) return World._torch;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const ctx = cv.getContext('2d');
    const gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,230,160,1)');
    gr.addColorStop(0.3, 'rgba(255,160,60,0.45)');
    gr.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 64, 64);
    const glowTex = new THREE.CanvasTexture(cv);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    World._torch = {
      stick: new THREE.CylinderGeometry(0.035, 0.03, 0.4, 8),
      head: new THREE.CylinderGeometry(0.055, 0.04, 0.09, 8),
      flame: new THREE.ConeGeometry(0.05, 0.16, 8),
      wood: new THREE.MeshLambertMaterial({ color: '#6b4523' }),
      coal: new THREE.MeshLambertMaterial({ color: '#2a1d14', emissive: '#5a2008', emissiveIntensity: 0.8 }),
      fire: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb54a').multiplyScalar(3) }),
      glow: new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.6, 1.3, 1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    };
    return World._torch;
  }

  // ---- 메시 ----
  update(maxRebuilds = 6) {
    let n = 0;
    for (const key of this.dirty) {
      this.dirty.delete(key);
      this.buildChunk(key);
      if (++n >= maxRebuilds) break;
    }
  }

  // minCy 를 주면 그 높이 위 청크만 만든다 (메뉴 배경용)
  buildAll(onProgress, minCy = 0) {
    const keys = [...this.dirty].filter(k => Math.floor(k / (NCX * NCZ)) >= minCy);
    this.dirty.clear();
    keys.forEach((k, i) => { this.buildChunk(k); if (onProgress) onProgress((i + 1) / keys.length); });
  }

  buildChunk(key) {
    const cx = key % NCX, cz = Math.floor(key / NCX) % NCZ, cy = Math.floor(key / (NCX * NCZ));
    const sets = [this.newSet(), this.newSet(), this.newSet()]; // 기본, 발광, 용암
    const x0 = cx * CS, y0 = cy * CS, z0 = cz * CS;
    const op = (x, y, z) => isOpaque(this.meshGet(x, y, z));

    for (let y = y0; y < y0 + CS; y++) {
      for (let z = z0; z < z0 + CS; z++) {
        for (let x = x0; x < x0 + CS; x++) {
          const id = this.data[idx(x, y, z)];
          if (id === B.LAVA) { this.meshLava(sets[2], x, y, z); continue; }
          if (!isOpaque(id)) continue;
          const def = BLOCKS[id];
          const s = sets[def.glow ? 1 : 0];
          const tint = 0.9 + hash3(x, y, z) * 0.1;
          for (let f = 0; f < 6; f++) {
            const F = FACES[f];
            const nx = x + F.n[0], ny = y + F.n[1], nz = z + F.n[2];
            if (isOpaque(this.meshGet(nx, ny, nz))) continue;
            const t = tileFor(id, f);
            const u0 = (t % ATLAS_COLS) / ATLAS_COLS;
            const v0 = 1 - (Math.floor(t / ATLAS_COLS) + 1) / ATLAS_ROWS;
            const base = s.pos.length / 3;
            const sh = F.shade * tint;
            // 꼭짓점 앰비언트 오클루전
            const ax = F.n[0] !== 0 ? 0 : F.n[1] !== 0 ? 1 : 2;
            const ao = [];
            for (let k = 0; k < 4; k++) {
              const c = F.c[k];
              const d = [0, 0, 0], e = [0, 0, 0];
              const others = [0, 1, 2].filter(a => a !== ax);
              d[others[0]] = c[others[0]] * 2 - 1;
              e[others[1]] = c[others[1]] * 2 - 1;
              const s1 = op(nx + d[0], ny + d[1], nz + d[2]);
              const s2 = op(nx + e[0], ny + e[1], nz + e[2]);
              const cr = op(nx + d[0] + e[0], ny + d[1] + e[1], nz + d[2] + e[2]);
              const lvl = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
              ao.push(lvl);
              const a = AO_CURVE[lvl] * sh;
              s.pos.push(x + c[0], y + c[1], z + c[2]);
              s.nor.push(F.n[0], F.n[1], F.n[2]);
              const uu = INSET + UV[k][0] * (1 - 2 * INSET);
              const vv = INSET + UV[k][1] * (1 - 2 * INSET);
              s.uv.push(u0 + uu / ATLAS_COLS, v0 + vv / ATLAS_ROWS);
              s.col.push(a, a, a);
            }
            if (ao[0] + ao[2] < ao[1] + ao[3]) s.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
            else s.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }

    const old = this.chunks[key];
    if (old) { if (old.castShadow) World.shadowDirty = true; this.scene.remove(old); old.geometry.dispose(); this.chunks[key] = null; }
    const total = sets[0].idx.length + sets[1].idx.length + sets[2].idx.length;
    if (total === 0) return;

    const geo = new THREE.BufferGeometry();
    const cat = k => [].concat(sets[0][k], sets[1][k], sets[2][k]);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(cat('pos'), 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(cat('nor'), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(cat('uv'), 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cat('col'), 3));
    const indices = [];
    let vOff = 0, iOff = 0;
    for (let m = 0; m < 3; m++) {
      for (const i of sets[m].idx) indices.push(i + vOff);
      geo.addGroup(iOff, sets[m].idx.length, m);
      vOff += sets[m].pos.length / 3;
      iOff += sets[m].idx.length;
    }
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, [this.materials.solid, this.materials.glow, this.materials.lava]);
    mesh.castShadow = cy >= 13; // 그림자는 지표 근처 청크만
    if (mesh.castShadow) World.shadowDirty = true;
    mesh.receiveShadow = true;
    mesh.userData.cy = cy;
    this.scene.add(mesh);
    this.chunks[key] = mesh;
  }

  // 용암: 공기와 맞닿은 면만, 윗면은 살짝 낮게
  meshLava(s, x, y, z) {
    const topLava = this.get(x, y + 1, z) === B.LAVA;
    const h = topLava ? 1 : 0.85;
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      const nb = this.get(x + F.n[0], y + F.n[1], z + F.n[2]);
      if (nb === B.LAVA || isOpaque(nb)) continue;
      const base = s.pos.length / 3;
      for (let k = 0; k < 4; k++) {
        const c = F.c[k];
        const py = c[1] ? h : 0;
        s.pos.push(x + c[0], y + py, z + c[2]);
        s.nor.push(F.n[0], F.n[1], F.n[2]);
        // 월드 좌표 기반 UV → 타일이 이어져 보인다
        const uv = f === 2 || f === 3 ? [x + c[0], z + c[2]] : [x + c[0] + z + c[2], y + py];
        s.uv.push(uv[0] * 0.5, uv[1] * 0.5);
        s.col.push(1, 1, 1);
      }
      s.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  newSet() { return { pos: [], nor: [], uv: [], col: [], idx: [] }; }

  // ---- 레이캐스트 (DDA) ----
  // solidBarrier: 보이지 않는 벽(건물 자리·맵 밖 땅)에서도 멈춘다 (캘 수 없음 표시용)
  raycast(o, d, maxDist, solidBarrier = false) {
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z);
    const tdx = sx ? Math.abs(1 / d.x) : Infinity;
    const tdy = sy ? Math.abs(1 / d.y) : Infinity;
    const tdz = sz ? Math.abs(1 / d.z) : Infinity;
    let tx = sx > 0 ? (x + 1 - o.x) * tdx : sx < 0 ? (o.x - x) * tdx : Infinity;
    let ty = sy > 0 ? (y + 1 - o.y) * tdy : sy < 0 ? (o.y - y) * tdy : Infinity;
    let tz = sz > 0 ? (z + 1 - o.z) * tdz : sz < 0 ? (o.z - z) * tdz : Infinity;
    let n = [0, 0, 0];
    let t = 0;
    while (t <= maxDist) {
      const id = this.get(x, y, z);
      if (id !== B.AIR && id !== B.LAVA && (solidBarrier || id !== B.BARRIER)) return { x, y, z, id, normal: n, dist: t };
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; n = [-sx, 0, 0]; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; n = [0, -sy, 0]; }
      else { z += sz; t = tz; tz += tdz; n = [0, 0, -sz]; }
    }
    return null;
  }

  serialize() {
    const diffs = [];
    for (const [i, id] of this.diffs) diffs.push(i, id);
    const ladders = [];
    for (const [i, l] of this.ladders) ladders.push([i, l.nx, l.nz]);
    const torches = [];
    for (const [i, t] of this.torches) torches.push([i, ...t.n]);
    return { diffs, ladders, torches };
  }

  // 카메라에서 위아래로 멀리 떨어진 청크는 그리지 않는다 (안개 너머)
  cull(camY, down, up = down) {
    for (const m of this.chunks) {
      if (!m) continue;
      const y0 = m.userData.cy * CS, y1 = y0 + CS;
      m.visible = y1 > camY - down && y0 < camY + up;
    }
  }

  dispose() {
    World.shadowDirty = true;
    for (const m of this.chunks) if (m) { this.scene.remove(m); m.geometry.dispose(); }
    for (const l of this.ladders.values()) this.scene.remove(l.mesh);
    for (const t of this.torches.values()) this.scene.remove(t.mesh);
    this.chunks = [];
    this.dirty.clear();
  }
}
