// 그래픽 연출: 후처리(블룸), 하늘, 구름, 맵 바깥 풍경, 동굴 먼지
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WX, WZ, SURF, terrainHeight, inWorld } from './layout.js';
import { TILE } from './blocks.js';
import { ATLAS_COLS, ATLAS_ROWS } from './textures.js';
import { makeRng } from './noise.js';
import { makeSoftDot, makeGrassTexture } from './textures.js';

// ---------- 후처리 ----------
export function makeComposer(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 2 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.45, 0.5, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return { composer, bloom };
}

// ---------- 하늘 ----------
export class Sky {
  constructor(scene) {
    this.uniforms = {
      top: { value: new THREE.Color('#3f8ee8') },
      horizon: { value: new THREE.Color('#cfe8ff') },
      bottom: { value: new THREE.Color('#9fc4e0') },
      sunDir: { value: new THREE.Vector3(0.5, 1, 0.35).normalize() },
      day: { value: 1 },
      dark: { value: new THREE.Color('#000') },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 top, horizon, bottom, sunDir, dark;
        uniform float day;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 c = h > 0.0 ? mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(horizon, bottom, clamp(-h * 4.0, 0.0, 1.0));
          float s = max(dot(normalize(vDir), sunDir), 0.0);
          c += vec3(1.0, 0.9, 0.7) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.25);
          gl_FragColor = vec4(mix(dark, c, day), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(350, 32, 16), mat);
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(camera, u, dark) {
    this.mesh.position.copy(camera.position);
    this.uniforms.day.value = 1 - u;
    this.uniforms.dark.value.copy(dark);
  }
}

// ---------- 맵 바깥 풍경: 넓은 들판, 나무, 언덕, 구름 ----------
const EXT = 60; // 맵 밖으로 복셀 지형을 이어 그리는 폭

// 맵 밖 지형: 월드와 같은 높이 함수를 써서 산이 맵 경계에서 끊기지 않는다
function buildOuterTerrain(material) {
  const pos = [], nor = [], uv = [], col = [], ind = [];
  const tileUV = t => [(t % ATLAS_COLS) / ATLAS_COLS, 1 - (Math.floor(t / ATLAS_COLS) + 1) / ATLAS_ROWS];
  const quad = (pts, n, tile, shade, vRepeat = 1) => {
    const base = pos.length / 3;
    const [u0, v0] = tileUV(tile);
    const I = 0.02;
    const UVS = [[0, 0], [1, 0], [1, vRepeat], [0, vRepeat]];
    for (let k = 0; k < 4; k++) {
      pos.push(...pts[k]); nor.push(...n);
      const uu = I + UVS[k][0] * (1 - 2 * I), vv = I + Math.min(1, UVS[k][1]) * (1 - 2 * I);
      uv.push(u0 + uu / ATLAS_COLS, v0 + vv / ATLAS_ROWS);
      col.push(shade, shade, shade);
    }
    ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const H = (x, z) => terrainHeight(x, z);
  for (let z = -EXT; z < WZ + EXT; z++) {
    for (let x = -EXT; x < WX + EXT; x++) {
      if (inWorld(x, z)) continue;
      const h = H(x, z), y = SURF + h;
      // 맵 밖 땅은 한 톤 어둡게: 캘 수 있는 곳과 한눈에 구분되게
      const tint = 0.6 + ((x * 73856093 ^ z * 19349663) >>> 0) % 100 / 1400;
      quad([[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], [x, y, z]], [0, 1, 0], TILE.GRASS_TOP, tint);
      // 옆면: 이웃이 더 낮으면 그만큼 내려 그린다 (한 칸씩)
      const sides = [
        [1, 0, (yy) => [[x + 1, yy, z + 1], [x + 1, yy, z], [x + 1, yy + 1, z], [x + 1, yy + 1, z + 1]], [1, 0, 0], 0.8],
        [-1, 0, (yy) => [[x, yy, z], [x, yy, z + 1], [x, yy + 1, z + 1], [x, yy + 1, z]], [-1, 0, 0], 0.8],
        [0, 1, (yy) => [[x, yy, z + 1], [x + 1, yy, z + 1], [x + 1, yy + 1, z + 1], [x, yy + 1, z + 1]], [0, 0, 1], 0.68],
        [0, -1, (yy) => [[x + 1, yy, z], [x, yy, z], [x, yy + 1, z], [x + 1, yy + 1, z]], [0, 0, -1], 0.68],
      ];
      for (const [dx, dz, f, n, sh] of sides) {
        const nh = H(x + dx, z + dz);
        if (nh >= h) continue;
        for (let k = nh; k < h; k++) {
          const top = h - 1 - k;
          quad(f(SURF + k), n, top === 0 ? TILE.GRASS_SIDE : top < 3 ? TILE.DIRT : TILE.STONE, sh * tint);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(ind);
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, material);
  m.receiveShadow = true;
  return m;
}

export class Scenery {
  constructor(scene, material) {
    this.group = new THREE.Group();
    const rng = makeRng(1234);
    const lambert = c => new THREE.MeshLambertMaterial({ color: c });

    this.group.add(buildOuterTerrain(material));

    // 그 바깥은 넓은 들판 (복셀 지형 영역만큼 구멍)
    const R = 340, A = -EXT, Bx = WX + EXT, Bz = WZ + EXT;
    const shape = new THREE.Shape([new THREE.Vector2(-R, -R), new THREE.Vector2(R, -R), new THREE.Vector2(R, R), new THREE.Vector2(-R, R)]);
    shape.holes.push(new THREE.Path([new THREE.Vector2(A, A), new THREE.Vector2(A, Bz), new THREE.Vector2(Bx, Bz), new THREE.Vector2(Bx, A)]));
    const groundGeo = new THREE.ShapeGeometry(shape);
    groundGeo.rotateX(Math.PI / 2);
    const uv = groundGeo.attributes.uv;
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i), pos.getZ(i));
    const grass = makeGrassTexture();
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: grass, side: THREE.DoubleSide }));
    ground.position.y = SURF;
    this.group.add(ground);

    // 복셀 나무
    const trunkGeo = new THREE.BoxGeometry(1, 1, 1);
    const leafGeo = new THREE.BoxGeometry(1, 1, 1);
    const trunks = [], leaves = [];
    const tries = 420;
    for (let i = 0; i < tries; i++) {
      const a = rng() * Math.PI * 2;
      const r = 28 + Math.pow(rng(), 0.8) * 140;
      const x = Math.floor(WX / 2 + Math.cos(a) * r) + 0.5, z = Math.floor(WZ / 2 + Math.sin(a) * r) + 0.5;
      if (x > -3 && x < WX + 3 && z > -3 && z < WZ + 3) continue;
      const gy = SURF + (Math.abs(x - WX / 2) < WX / 2 + EXT && Math.abs(z - WZ / 2) < WZ / 2 + EXT ? terrainHeight(Math.floor(x), Math.floor(z)) : 0);
      const h = 3 + Math.floor(rng() * 3);
      trunks.push([x, gy + h / 2, z, 0.7, h, 0.7]);
      const s = 2.6 + rng() * 1.4;
      leaves.push([x, gy + h + s * 0.35, z, s, s * 0.9, s, rng()]);
      if (rng() < 0.6) leaves.push([x, gy + h + s * 0.95, z, s * 0.6, s * 0.55, s * 0.6, rng()]);
    }
    const inst = (geo, mat, list, colorFn) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      const mx = new THREE.Matrix4(), c = new THREE.Color();
      list.forEach((t, i) => {
        mx.makeScale(t[3], t[4], t[5]).setPosition(t[0], t[1], t[2]);
        m.setMatrixAt(i, mx);
        if (colorFn) m.setColorAt(i, colorFn(c, t));
      });
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    inst(trunkGeo, lambert('#5b3b1e'), trunks);
    inst(leafGeo, lambert('#ffffff'), leaves, (c, t) => c.setHSL(0.27 + t[6] * 0.06, 0.5, 0.28 + t[6] * 0.1));

    // 먼 언덕 (안개에 묻혀 실루엣처럼 보인다)
    const hillMat = lambert('#4f8a3a');
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rng() * 0.2;
      const r = 200 + rng() * 60;
      const behind = Math.sin(a) > 0.2; // 산 쪽(+z)은 더 높은 봉우리
      const hill = new THREE.Mesh(new THREE.SphereGeometry(40 + rng() * 40, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), behind ? lambert('#5f7f58') : hillMat);
      hill.scale.y = behind ? 0.9 + rng() * 0.5 : 0.35 + rng() * 0.3;
      hill.position.set(WX / 2 + Math.cos(a) * r, SURF - 2, WZ / 2 + Math.sin(a) * r);
      this.group.add(hill);
    }

    // 구름: 납작한 상자 덩어리
    this.clouds = new THREE.Group();
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#c8d8ec', emissiveIntensity: 0.55, transparent: true, opacity: 0.92 });
    const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 26; i++) {
      const cl = new THREE.Group();
      const n = 3 + Math.floor(rng() * 4);
      for (let k = 0; k < n; k++) {
        const b = new THREE.Mesh(cloudGeo, cloudMat);
        b.scale.set(8 + rng() * 14, 2 + rng() * 1.5, 6 + rng() * 10);
        b.position.set((rng() - 0.5) * 18, rng() * 1.5, (rng() - 0.5) * 12);
        cl.add(b);
      }
      cl.position.set(WX / 2 + (rng() - 0.5) * 500, SURF + 55 + rng() * 30, WZ / 2 + (rng() - 0.5) * 500);
      this.clouds.add(cl);
    }
    this.group.add(this.clouds);
    scene.add(this.group);
  }

  update(dt, u) {
    this.group.visible = u < 0.999;
    for (const c of this.clouds.children) {
      c.position.x += dt * 1.6;
      if (c.position.x > WX / 2 + 260) c.position.x -= 520;
    }
  }
}

// ---------- 동굴 먼지 / 열암층 불씨 ----------
const DUST_N = 500;
const DUST_R = 9;
export class Dust {
  constructor(scene) {
    const pos = new Float32Array(DUST_N * 3);
    this.vel = new Float32Array(DUST_N * 3);
    for (let i = 0; i < DUST_N; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = (Math.random() - 0.5) * DUST_R * 2;
      this.vel[i * 3] = (Math.random() - 0.5) * 0.15;
      this.vel[i * 3 + 1] = (Math.random() - 0.5) * 0.1;
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.15;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.PointsMaterial({
      map: makeSoftDot(), size: 0.07, color: '#ffe8c0', transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.origin = new THREE.Vector3();
    this.inited = false;
    scene.add(this.points);
  }

  // strata 에 따라 색과 움직임이 달라진다
  update(dt, camera, u, strata) {
    this.mat.opacity = u * 0.75;
    this.points.visible = u > 0.01;
    if (!this.points.visible) return;
    const hot = strata === '열암층';
    const crystal = strata === '수정 동굴';
    this.mat.color.set(hot ? '#ff8a3a' : crystal ? '#c9a8ff' : '#ffe8c0');
    this.mat.size = hot ? 0.09 : 0.06;
    const rise = hot ? 0.9 : 0;

    const p = this.points.geometry.attributes.position.array;
    const c = camera.position;
    if (!this.inited) { this.inited = true; this.origin.copy(c); }
    // 입자는 월드 좌표에 머물고, 카메라 주위 상자 안으로 감싸 돈다
    for (let i = 0; i < DUST_N; i++) {
      const j = i * 3;
      p[j] += this.vel[j] * dt;
      p[j + 1] += (this.vel[j + 1] + rise) * dt;
      p[j + 2] += this.vel[j + 2] * dt;
      for (let k = 0; k < 3; k++) {
        const w = this.origin.getComponent(k) + p[j + k];
        const d = w - c.getComponent(k);
        if (d > DUST_R) p[j + k] -= DUST_R * 2;
        else if (d < -DUST_R) p[j + k] += DUST_R * 2;
      }
    }
    this.points.position.copy(this.origin);
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
