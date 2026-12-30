// 마을·광산 배치 (지형 생성과 마을 장식이 함께 쓴다, three.js 없음)
import { makeNoise3 } from './noise.js';

export const WX = 64, WZ = 64, WY = 272;   // 땅속을 넓게 (예전 48×48)
export const SURF = 240;          // 지표면 높이: 플레이어는 y = SURF 위에 선다
export const VILLAGE_Z = 22;      // z < VILLAGE_Z 는 마을
export const MOUNT_Z = 21;        // 산이 솟기 시작하는 곳
export const VILLAGE_X = 48;      // 마을은 x < 48 (오른쪽은 산이 감싼다)
export const MOUNT_X = 50;        // 오른쪽 산이 솟기 시작하는 곳
export const isVillage = (x, z) => z < VILLAGE_Z && x < VILLAGE_X;
export const MAX_H = 28;          // 산 최고 높이 (SURF 위)

// 광산: 산 절벽에 뚫린 수평 갱도 → 내려가는 계단 → 지하 작업실
export const MINE = { x0: 23, x1: 25, face: 27, flatEnd: 34, stairs: 9 };
export const COVE = { x0: 19, x1: 29 }; // 갱도 앞을 깎아 만든 작은 마당

export const SPAWN = { x: 24.5, z: 16.5, yaw: Math.PI };

// 마을 건물 (중심, 크기, 정면 방향). 충돌 상자도 여기서 나온다.
export const BUILDINGS = {
  home: { x: 24, z: 4.5, sx: 9, sz: 6, face: 'z+' },     // x 19.5~28.5, z 1.5~7.5
  upgrade: { x: 8.5, z: 12, sx: 7, sz: 8, face: 'x+' },  // x 5~12, z 8~16
  shop: { x: 40, z: 12, sx: 5, sz: 7, face: 'x-' },      // 창고 x 37.5~42.5, 카운터는 x 36 근처
};

export const SPOTS = [
  { id: 'upgrade', name: '강화소 (곡괭이·가방·지도)', x: 15.6, z: 12 },
  { id: 'shop', name: '광석 판매대', x: 33.8, z: 12 },
  { id: 'home', name: '집', x: 24, z: 9.6 },
];

// 지나갈 수 없는 칸 [x0, x1, z0, z1] (정수 칸, 양끝 포함)
export const BLOCKERS = [
  [19, 28, 1, 7],      // 집
  [5, 11, 8, 15],      // 강화장 건물
  [13, 13, 13, 13],    // 모루
  [12, 12, 9, 9],      // 담금질 물통
  [37, 42, 8, 15],     // 판매대 창고
  [35, 36, 9, 14],     // 판매대 카운터
];

const smooth = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
const tn1 = makeNoise3(777), tn2 = makeNoise3(778), tn3 = makeNoise3(779);

// 산 높이 (지표면 위로 몇 칸). 월드 안팎에서 같은 식을 써서 맵 밖 풍경과 이어진다.
export function mountainHeight(x, z) {
  // 뒷산(z) + 마을 오른쪽을 감싸는 산(x)
  const t = Math.max(smooth((z - MOUNT_Z) / 12), smooth((x - MOUNT_X) / 10));
  if (t <= 0) return 0;
  const n = tn1(x * 0.045, 0.5, z * 0.045);
  const m = tn2(x * 0.13, 1.5, z * 0.13);
  const h = t * (19 + n * 9) + m * 2.5 * t;
  return Math.max(0, Math.min(MAX_H, Math.floor(h)));
}

function hillHeight(x, z) {
  const v = tn3(x * 0.028, 2.5, z * 0.028);
  return Math.max(0, Math.floor(v * 9 - 1.5));
}

export function inWorld(x, z) { return x >= 0 && z >= 0 && x < WX && z < WZ; }

// 월드 안의 지표 높이
export function worldHeight(x, z) {
  if (z < MOUNT_Z && x < MOUNT_X) return 0;
  const inCove = x >= COVE.x0 && x <= COVE.x1 && z < MINE.face;
  if (inCove) return 0;
  let h = mountainHeight(x, z);
  if (x >= MINE.x0 - 3 && x <= MINE.x1 + 3 && z >= MINE.face && z <= MINE.flatEnd + 2) h = Math.max(h, 7);
  return h;
}

// 맵 밖 풍경 높이 (월드 안이면 worldHeight)
export function terrainHeight(x, z) {
  if (inWorld(x, z)) return worldHeight(x, z);
  return Math.max(mountainHeight(x, z), hillHeight(x, z));
}

// 마을 돌길
export function isPath(x, z) {
  const cx = x + 0.5, cz = z + 0.5;
  if (Math.hypot(cx - 24.5, cz - 14.5) < 4.6) return true;            // 광장
  if (cx > 22.5 && cx < 26.5 && cz > 7 && cz < MINE.face) return true; // 집 → 광산
  if (cz > 11 && cz < 14 && cx > 12 && cx < 36) return true;          // 강화장 ↔ 판매대
  if (x >= COVE.x0 + 1 && x <= COVE.x1 - 1 && z >= VILLAGE_Z && z < MINE.face) return true; // 광산 앞마당
  return false;
}
