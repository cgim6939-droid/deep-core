// 블록과 광석 정의

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, DEEP: 4, CRYSTAL_ROCK: 5, HOT_ROCK: 6, BEDROCK: 7, PLANK: 8, TURF: 9,
  COAL: 10, COPPER: 11, IRON: 12, GOLD: 13, DIAMOND: 14, CRYSTAL: 15,
  LAVA: 16, COBBLE: 17, BARRIER: 18,
  LADDER: 20, TORCH: 21,
  SILVER: 22, EMERALD: 23, RUBY: 24, STARCORE: 25, MINEWALL: 26,
};

// 텍스처 아틀라스 칸 번호
export const TILE = {
  GRASS_TOP: 0, GRASS_SIDE: 1, DIRT: 2, STONE: 3, DEEP: 4, CRYSTAL_ROCK: 5, HOT_ROCK: 6, BEDROCK: 7,
  PLANK: 8, COAL: 9, COPPER: 10, IRON: 11, GOLD: 12, DIAMOND: 13, CRYSTAL: 14, COBBLE: 15,
  SILVER: 16, EMERALD: 17, RUBY: 18, STARCORE: 19, MINEWALL: 20,
};

// 광석 등급: 0 일반 · 1 고급 · 2 희귀 · 3 영웅 · 4 전설 · 5 신화
export const RARITY = [
  { name: '일반', color: '#c9c2b6' },
  { name: '고급', color: '#6fdc6f' },
  { name: '희귀', color: '#4aa8ff' },
  { name: '영웅', color: '#c27bff' },
  { name: '전설', color: '#ffb02e' },
  { name: '신화', color: '#ff4f7a' },
];

// price: 기본 판매가 (시세·지역에 따라 바뀜)
export const ORES = {
  coal: { name: '석탄', price: 6, color: '#3a3a3a', rarity: 0 },
  copper: { name: '구리', price: 14, color: '#e8925a', rarity: 0 },
  iron: { name: '철', price: 28, color: '#d9c2aa', rarity: 1 },
  silver: { name: '은', price: 55, color: '#e4ecf4', rarity: 1 },
  gold: { name: '금', price: 110, color: '#ffd84d', rarity: 2 },
  crystal: { name: '자수정', price: 190, color: '#c9a0ff', rarity: 2 },
  emerald: { name: '에메랄드', price: 340, color: '#3cf0a0', rarity: 3 },
  ruby: { name: '루비', price: 620, color: '#ff3d5e', rarity: 3 },
  diamond: { name: '다이아몬드', price: 1100, color: '#8ff4ff', rarity: 4 },
  starcore: { name: '별의 심장', price: 7000, color: '#fff0a8', rarity: 5 },
};
export const ORE_ORDER = ['coal', 'copper', 'iron', 'silver', 'gold', 'crystal', 'emerald', 'ruby', 'diamond', 'starcore'];

export const BLOCKS = [];
function def(id, o) {
  BLOCKS[id] = { id, solid: true, glow: false, drop: null, hardness: 1, time: 0.5, color: '#888', ...o };
}

// hardness = 필요한 채굴력, time = 속도 1일 때 캐는 데 걸리는 초
def(B.AIR, { name: '공기', solid: false });
def(B.GRASS, { name: '풀', hardness: 1, time: 0.35, tiles: [TILE.GRASS_SIDE, TILE.GRASS_TOP, TILE.DIRT], color: '#5aa33f' });
def(B.DIRT, { name: '흙', hardness: 1, time: 0.35, tiles: [TILE.DIRT], color: '#7a5232' });
def(B.STONE, { name: '돌', hardness: 2, time: 0.8, tiles: [TILE.STONE], color: '#80808a' });
def(B.DEEP, { name: '단단한 암반', hardness: 3, time: 1.2, tiles: [TILE.DEEP], color: '#4b4c5c' });
def(B.CRYSTAL_ROCK, { name: '수정 암석', hardness: 4, time: 1.5, tiles: [TILE.CRYSTAL_ROCK], color: '#3a2d52' });
def(B.HOT_ROCK, { name: '열암', hardness: 5, time: 1.8, tiles: [TILE.HOT_ROCK], glow: true, color: '#7a2a1c' });
def(B.BEDROCK, { name: '기반암', hardness: Infinity, tiles: [TILE.BEDROCK], color: '#2a2a2e' });
def(B.PLANK, { name: '나무 바닥', hardness: Infinity, tiles: [TILE.PLANK], color: '#a8773f' });
def(B.TURF, { name: '마을 잔디', hardness: Infinity, tiles: [TILE.GRASS_SIDE, TILE.GRASS_TOP, TILE.DIRT], color: '#5aa33f' });
def(B.COBBLE, { name: '돌길', hardness: Infinity, tiles: [TILE.COBBLE], color: '#8a8580' });
def(B.BARRIER, { name: '건물', hardness: Infinity, color: '#888' });
// 갱도 입구와 통로는 나무 버팀목으로 보강돼 있어 캘 수 없다 (생김새로 바로 구분)
def(B.MINEWALL, { name: '보강된 갱도 벽', hardness: Infinity, tiles: [TILE.MINEWALL], color: '#6a5a48' });
def(B.COAL, { name: '석탄', hardness: 1, time: 0.6, tiles: [TILE.COAL], drop: 'coal', color: '#2e2e2e' });
def(B.COPPER, { name: '구리', hardness: 2, time: 0.9, tiles: [TILE.COPPER], drop: 'copper', color: '#e8925a' });
def(B.IRON, { name: '철', hardness: 2, time: 1.1, tiles: [TILE.IRON], drop: 'iron', color: '#d9c2aa' });
def(B.SILVER, { name: '은', hardness: 3, time: 1.4, tiles: [TILE.SILVER], drop: 'silver', glow: true, color: '#e4ecf4' });
def(B.GOLD, { name: '금', hardness: 3, time: 1.6, tiles: [TILE.GOLD], drop: 'gold', glow: true, color: '#ffd84d' });
def(B.CRYSTAL, { name: '자수정', hardness: 4, time: 1.8, tiles: [TILE.CRYSTAL], drop: 'crystal', glow: true, color: '#c9a0ff' });
def(B.EMERALD, { name: '에메랄드', hardness: 4, time: 2.1, tiles: [TILE.EMERALD], drop: 'emerald', glow: true, color: '#3cf0a0' });
def(B.RUBY, { name: '루비', hardness: 5, time: 2.4, tiles: [TILE.RUBY], drop: 'ruby', glow: true, color: '#ff3d5e' });
def(B.DIAMOND, { name: '다이아몬드', hardness: 6, time: 2.8, tiles: [TILE.DIAMOND], drop: 'diamond', glow: true, color: '#8ff4ff' });
def(B.STARCORE, { name: '별의 심장', hardness: 7, time: 3.4, tiles: [TILE.STARCORE], drop: 'starcore', glow: true, color: '#fff0a8' });
def(B.LAVA, { name: '용암', solid: false, hardness: Infinity, lava: true, color: '#ff6a1a' });
def(B.LADDER, { name: '사다리', solid: false, hardness: 0, time: 0.15, color: '#a8773f' });
def(B.TORCH, { name: '횃불', solid: false, hardness: 0, time: 0.1, color: '#ffb347' });

export const isSolid = id => BLOCKS[id] ? BLOCKS[id].solid : true;
export const isOpaque = id => id !== B.AIR && id !== B.LADDER && id !== B.LAVA && id !== B.BARRIER && id !== B.TORCH;

// face: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z
export function tileFor(id, face) {
  const t = BLOCKS[id].tiles;
  if (t.length === 1) return t[0];
  if (face === 2) return t[1];
  if (face === 3) return t[2];
  return t[0];
}

// 광석 블록 id → 광석 키 (반짝임 효과용)
export const ORE_OF = {};
for (const b of BLOCKS) if (b && b.drop) ORE_OF[b.id] = b.drop;
