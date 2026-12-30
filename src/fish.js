// 낚시터(달빛 호수) 데이터
// rarity 는 광석과 같은 등급표(blocks.js RARITY)를 쓴다.
// price: 평균 크기일 때 값. size: [최소, 최대] cm
// move: 미니게임에서 물고기가 얼마나 날뛰는지 (0 얌전 ~ 1 미쳐 날뜀)
export const FISH = {
  minnow:   { name: '피라미',     rarity: 0, price: 900,    size: [6, 14],    move: 0.18, weight: 30, color: '#b8c4cc', fin: '#7a8a96' },
  crucian:  { name: '붕어',       rarity: 0, price: 1500,   size: [15, 32],   move: 0.25, weight: 26, color: '#c9a25a', fin: '#8a6a30' },
  carp:     { name: '잉어',       rarity: 1, price: 4200,   size: [30, 75],   move: 0.34, weight: 16, color: '#e08a3a', fin: '#a04a20' },
  catfish:  { name: '메기',       rarity: 1, price: 6500,   size: [40, 110],  move: 0.4,  weight: 11, color: '#5a5048', fin: '#3a322c' },
  trout:    { name: '무지개송어', rarity: 2, price: 14000,  size: [35, 80],   move: 0.52, weight: 7,  color: '#8ec9a8', fin: '#ff8ab0', stripe: '#ff6a9a' },
  mandarin: { name: '쏘가리',     rarity: 2, price: 21000,  size: [25, 60],   move: 0.6,  weight: 5,  color: '#d8b04a', fin: '#5a4020', spots: '#3a2a10' },
  sturgeon: { name: '철갑상어',   rarity: 3, price: 60000,  size: [90, 220],  move: 0.68, weight: 2.6, color: '#6a7a88', fin: '#3a4650' },
  goldcarp: { name: '황금 잉어',  rarity: 4, price: 180000, size: [45, 95],   move: 0.78, weight: 1.1, color: '#ffd23a', fin: '#ff9a1a', shine: true },
  moon:     { name: '달빛 장어',  rarity: 4, price: 260000, size: [80, 170],  move: 0.86, weight: 0.7, color: '#bfe8ff', fin: '#7ab8ff', shine: true },
  lord:     { name: '호수의 주인', rarity: 5, price: 1500000, size: [250, 480], move: 0.95, weight: 0.12, color: '#2a3a4a', fin: '#ff4f7a', shine: true },
};
export const FISH_ORDER = ['minnow', 'crucian', 'carp', 'catfish', 'trout', 'mandarin', 'sturgeon', 'goldcarp', 'moon', 'lord'];

// 낚싯대: bar 잡는 칸 크기(트랙 대비), reel 끌어올리는 속도, luck 희귀 물고기 배수, wait 입질 대기 배수
export const RODS = [
  { name: '대나무 낚싯대', price: 0,        bar: 0.24, reel: 1.0,  luck: 1.0, wait: 1.0,  color: '#c9a86a', line: '#e8e8e8' },
  { name: '카본 낚싯대',   price: 80000,    bar: 0.27, reel: 1.15, luck: 1.4, wait: 0.85, color: '#2a2a30', line: '#e8f0ff' },
  { name: '강철 릴 낚싯대', price: 250000,  bar: 0.3,  reel: 1.3,  luck: 2.0, wait: 0.72, color: '#9aa6b4', line: '#c8f0ff' },
  { name: '황금 낚싯대',   price: 700000,   bar: 0.33, reel: 1.5,  luck: 3.0, wait: 0.6,  color: '#ffcf4a', line: '#fff0b0' },
  { name: '별의 낚싯대',   price: 2000000,  bar: 0.37, reel: 1.75, luck: 4.5, wait: 0.5,  color: '#ffffff', line: '#ffd0f0' },
];

// 이번에 걸릴 물고기를 뽑는다. 좋은 낚싯대일수록, 멀리 던질수록 희귀한 물고기가 잘 문다.
// power: 던진 힘 0~1
export function rollFish(rod, power, rnd = Math.random) {
  const luck = RODS[rod].luck * (0.75 + power * 0.5);
  let total = 0;
  const w = FISH_ORDER.map(k => {
    const f = FISH[k];
    const v = f.weight * (f.rarity >= 2 ? Math.pow(luck, 0.6 + f.rarity * 0.25) : 1);
    total += v;
    return v;
  });
  let r = rnd() * total;
  for (let i = 0; i < FISH_ORDER.length; i++) { r -= w[i]; if (r <= 0) return FISH_ORDER[i]; }
  return FISH_ORDER[0];
}

export function rollSize(kind, rnd = Math.random) {
  const [a, b] = FISH[kind].size;
  // 큰 놈은 드물게: 작은 쪽으로 치우친 분포
  const t = Math.pow(rnd(), 1.6);
  return Math.round((a + (b - a) * t) * 10) / 10;
}
