// 월드 지형 생성 (three.js 없이 동작하는 순수 로직)
import { B } from './blocks.js';
import { makeNoise3, hash3 } from './noise.js';
import { WX, WY, WZ, SURF, VILLAGE_Z, VILLAGE_X, MINE, COVE, BLOCKERS, worldHeight, isPath, isVillage } from './layout.js';

export { WX, WY, WZ, SURF, VILLAGE_Z };
export const WORLD_VERSION = 3; // 3: 맵 64×64, 보강된 갱도 벽

export const idx = (x, y, z) => x + WX * (z + WZ * y);

// 블록 깊이(m) → 지층
export const STRATA = [
  { from: 0, name: '표토층' },
  { from: 40, name: '암반층' },
  { from: 110, name: '수정 동굴' },
  { from: 190, name: '열암층' },
];
export function strataName(depth) {
  let name = STRATA[0].name;
  for (const s of STRATA) if (depth >= s.from) name = s.name;
  return name;
}

// 광석 규칙 (희귀한 것부터 검사). th 가 낮을수록 많이 나온다.
const ORE_RULES = [
  { id: B.DIAMOND, d0: 185, d1: 238, f: 0.3, th: 0.73, off: 500 },
  { id: B.RUBY, d0: 168, d1: 238, f: 0.28, th: 0.68, off: 450 },
  { id: B.EMERALD, d0: 125, d1: 235, f: 0.26, th: 0.665, off: 650 },
  { id: B.CRYSTAL, d0: 108, d1: 192, f: 0.22, th: 0.55, off: 300 },
  { id: B.GOLD, d0: 85, d1: 230, f: 0.25, th: 0.57, off: 400 },
  { id: B.SILVER, d0: 50, d1: 200, f: 0.24, th: 0.5, off: 700 },
  { id: B.IRON, d0: 14, d1: 185, f: 0.2, th: 0.38, off: 200 },
  { id: B.COPPER, d0: 6, d1: 130, f: 0.2, th: 0.4, off: 100 },
  { id: B.COAL, d0: 2, d1: 90, f: 0.18, th: 0.38, off: 0 },
];
// 별의 심장: 가장 깊은 열암층에 한 칸씩 드물게 박혀 있다
const STARCORE = { d0: 205, chance: 0.0001 };

// 맵 테두리 칸 (캘 수 없음)
export const isEdge = (x, z) => x === 0 || z === 0 || x === WX - 1 || z === WZ - 1;

// shallow: 메뉴 배경용. 깊은 곳은 노이즈 없이 돌로 채워 빨리 만든다
export function generate(seed, shallow = false) {
  const data = new Uint8Array(WX * WY * WZ);
  const cave1 = makeNoise3(seed);
  const cave2 = makeNoise3(seed + 11);
  const cavern = makeNoise3(seed + 23);
  const ore = makeNoise3(seed + 37);
  const host = makeNoise3(seed + 51);

  const heights = new Int16Array(WX * WZ);
  for (let z = 0; z < WZ; z++) for (let x = 0; x < WX; x++) heights[x + WX * z] = worldHeight(x, z);

  for (let z = 0; z < WZ; z++) {
    for (let x = 0; x < WX; x++) {
      const h = heights[x + WX * z];
      const edge = isEdge(x, z);
      const village = isVillage(x, z);

      // 지표 위: 산
      for (let k = 0; k < h; k++) {
        const y = SURF + k;
        const fromTop = h - 1 - k;
        let id = fromTop === 0 ? B.GRASS : fromTop < 3 ? B.DIRT : B.STONE;
        if (id === B.STONE) {
          if (ore(x * 0.2 + 200, y * 0.2, z * 0.2 + 140) > 0.5) id = B.IRON;
          else if (ore(x * 0.2 + 100, y * 0.2, z * 0.2 + 70) > 0.45) id = B.COPPER;
          else if (ore(x * 0.18, y * 0.18, z * 0.18) > 0.38) id = B.COAL;
        }
        data[idx(x, y, z)] = id;
      }

      // 지표 아래
      for (let y = 0; y < SURF; y++) {
        const d = SURF - 1 - y;
        if (shallow && d > 20) { data[idx(x, y, z)] = B.STONE; continue; }
        let id;
        if (y === 0 || (edge && d >= 1)) id = B.BEDROCK;
        else if (village && d <= 2) id = d === 0 ? (isPath(x, z) ? B.COBBLE : B.TURF) : B.BEDROCK;
        else {
          const hn = host(x * 0.1, y * 0.1, z * 0.1);
          if (d === 0) id = h > 0 ? B.DIRT : isPath(x, z) ? B.COBBLE : B.GRASS;
          else if (d < 40) id = d > 18 && hn > 0.22 ? B.STONE : B.DIRT;
          else if (d < 75) id = B.STONE;
          else if (d < 110) id = d < 82 && hn > 0 ? B.STONE : B.DEEP;
          else if (d < 190) id = d < 116 && hn > 0.1 ? B.DEEP : B.CRYSTAL_ROCK;
          else id = d < 196 && hn > 0.1 ? B.CRYSTAL_ROCK : B.HOT_ROCK;

          // 동굴: 두 노이즈가 동시에 0 근처인 곳 = 굽이치는 터널, 큰 공동은 별도 노이즈
          const nearVillage = z < VILLAGE_Z + 3 && x < VILLAGE_X + 3 && d < 14;
          if (d > 6 && !nearVillage && !edge) {
            const a = cave1(x * 0.06, y * 0.09, z * 0.06);
            const b = cave2(x * 0.06, y * 0.09, z * 0.06);
            const tunnel = Math.abs(a) < 0.07 && Math.abs(b) < 0.07;
            const big = d > 60 && cavern(x * 0.045, y * 0.06, z * 0.045) > (d >= 110 && d < 190 ? 0.3 : 0.38);
            if (tunnel || big) id = B.AIR;
          }

          // 광석
          if (id !== B.AIR && id !== B.BEDROCK && id !== B.COBBLE) {
            if (id === B.HOT_ROCK && d >= STARCORE.d0 && hash3(x + seed % 997, y, z) < STARCORE.chance) id = B.STARCORE;
            else for (const r of ORE_RULES) {
              if (d < r.d0 || d > r.d1) continue;
              if (ore(x * r.f + r.off, y * r.f, z * r.f + r.off * 0.7) > r.th) { id = r.id; break; }
            }
          }
        }
        data[idx(x, y, z)] = id;
      }
    }
  }

  // 열암층 동굴 바닥의 용암 웅덩이
  const lava = makeNoise3(seed + 67);
  for (let y = 1; y <= (shallow ? 0 : SURF - 1 - 198); y++) {
    for (let z = 1; z < WZ - 1; z++) {
      for (let x = 1; x < WX - 1; x++) {
        const i = idx(x, y, z);
        if (data[i] !== B.AIR) continue;
        const below = data[idx(x, y - 1, z)];
        if (below === B.AIR || below === B.LAVA) continue;
        if (lava(x * 0.09, y * 0.09, z * 0.09) > 0.05) data[i] = B.LAVA;
      }
    }
  }

  const torches = carveMine(data);

  // 건물 자리: 보이지 않는 벽
  for (const [x0, x1, z0, z1] of BLOCKERS)
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) for (let y = SURF; y < SURF + 4; y++) data[idx(x, y, z)] = B.BARRIER;

  return { data, ladders: [], torches };
}

// 미리 파 둔 갱도: 수평 터널(나무 바닥) → 계단 → 지하 작업실
function carveMine(data) {
  const set = (x, y, z, id) => { if (x > 0 && z > 0 && x < WX - 1 && z < WZ - 1 && y > 0) data[idx(x, y, z)] = id; };
  const { x0, x1, face, flatEnd, stairs } = MINE;
  // 앞마당 바닥 정리
  for (let z = VILLAGE_Z; z < face; z++) for (let x = COVE.x0; x <= COVE.x1; x++) set(x, SURF - 1, z, isPath(x, z) ? B.COBBLE : B.GRASS);
  for (let z = face; z <= flatEnd; z++) {
    for (let x = x0; x <= x1; x++) {
      for (let y = SURF; y <= SURF + 2; y++) set(x, y, z, B.AIR);
      set(x, SURF - 1, z, B.PLANK);
    }
  }
  for (let k = 0; k < stairs; k++) {
    const z = flatEnd + 1 + k;
    for (let x = x0; x <= x1; x++) {
      for (let y = SURF - 1 - k; y <= SURF + 2 - k; y++) set(x, y, z, B.AIR);
      set(x, SURF - 2 - k, z, B.PLANK);
    }
  }
  // 작업실
  const fy = SURF - stairs; // 바닥 위 첫 칸 (마지막 계단과 같은 높이)
  const cz0 = flatEnd + stairs, cz1 = Math.min(WZ - 2, cz0 + 12);
  for (let z = cz0; z <= cz1; z++) for (let x = x0 - 2; x <= x1 + 2; x++) {
    for (let y = fy; y <= fy + 3; y++) set(x, y, z, B.AIR);
    set(x, fy - 1, z, B.PLANK);
  }
  // 입구와 통로(수평 갱도·계단)는 버팀목으로 보강: 둘러싼 벽·천장을 캘 수 없는 벽으로 바꾼다.
  // 작업실 벽은 그대로 두어 거기서부터 파 들어간다.
  const inside = (x, z) => x > 0 && z > 0 && x < WX - 1 && z < WZ - 1;
  const reinforce = (x, y, z) => {
    if (!inside(x, z) || y <= 0 || z < face) return; // 앞마당 바닥은 건드리지 않는다
    const i = idx(x, y, z), id = data[i];
    if (id === B.AIR || id === B.PLANK || id === B.TORCH || id === B.LADDER || id === B.MINEWALL) return;
    data[i] = B.MINEWALL;
  };
  const wrap = (x, y, z) => {
    for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) reinforce(x + dx, y + dy, z + dz);
  };
  for (let z = face; z <= flatEnd; z++) for (let x = x0; x <= x1; x++) for (let y = SURF; y <= SURF + 2; y++) wrap(x, y, z);
  for (let k = 0; k < stairs - 1; k++) {
    const z = flatEnd + 1 + k;
    for (let x = x0; x <= x1; x++) for (let y = SURF - 1 - k; y <= SURF + 2 - k; y++) wrap(x, y, z);
  }
  // 입구 둘레 (절벽 면)
  for (let x = x0 - 2; x <= x1 + 2; x++) for (let y = SURF; y <= SURF + 4; y++) reinforce(x, y, face);

  // 갱도 벽 횃불 [index, nx, ny, nz]
  const torches = [];
  const torch = (x, y, z, nx) => { data[idx(x, y, z)] = B.TORCH; torches.push([idx(x, y, z), nx, 0, 0]); };
  torch(x0, SURF + 1, face + 3, 1);
  torch(x1, SURF + 1, face + 6, -1);
  torch(x0, SURF - 4, flatEnd + 5, 1);
  torch(x0 - 2, fy + 1, cz0 + 1, 1);
  torch(x1 + 2, fy + 1, cz1, -1);
  return torches;
}

// 미리 파 둔 갱도 안 장식 위치 (village.js 가 씀)
export function mineFrames() {
  const { face, flatEnd, stairs } = MINE;
  const out = [];
  for (let z = face + 2; z <= flatEnd; z += 3) out.push({ z, y: SURF });
  for (let k = 2; k < stairs; k += 3) out.push({ z: flatEnd + 1 + k, y: SURF - 1 - k });
  return out;
}
