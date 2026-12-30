// 상점 물건과 장비 데이터 (UI, 1인칭 모델, 상태가 함께 쓴다)

// 곡괭이 10종. 1→5단계는 3,000 G씩, 5→10단계는 6,000 G씩 비싸진다.
// power: 캘 수 있는 단단함, speed: 채굴 속도 배수
// look: 1인칭 모델과 아이콘 색 (head 머리, glow 빛나는 색, wood 손잡이, collar 이음쇠)
export const PICKS = [
  { name: '낡은 곡괭이', power: 2, speed: 1.0, price: 0,
    look: { head: '#6f6258', rough: 0.75, metal: 0.6, wood: '#7a5530', collar: '#4a3f38', grip: 'rope' },
    desc: '할아버지가 쓰던 곡괭이. 흙, 돌, 석탄, 구리, 철까지.' },
  { name: '구리 곡괭이', power: 3, speed: 1.25, price: 3000,
    look: { head: '#c87a45', rough: 0.35, metal: 0.9, wood: '#8a5a30', collar: '#5a3a28', grip: 'leather' },
    desc: '단단한 암반을 뚫는다. 은과 금을 캘 수 있다.' },
  { name: '철 곡괭이', power: 3, speed: 1.55, price: 6000,
    look: { head: '#a9b0b8', rough: 0.3, metal: 0.95, wood: '#7a4a28', collar: '#3a3d42', grip: 'leather' },
    desc: '묵직하고 튼튼하다. 훨씬 빨리 캔다.' },
  { name: '강철 곡괭이', power: 4, speed: 1.85, price: 9000,
    look: { head: '#d4dce6', rough: 0.18, metal: 1, wood: '#5a3520', collar: '#2a2d32', grip: 'leather', edge: '#f2faff' },
    desc: '수정 암석을 뚫는다. 자수정과 에메랄드를 캘 수 있다.' },
  { name: '은 곡괭이', power: 4, speed: 2.2, price: 12000,
    look: { head: '#eef3f8', rough: 0.08, metal: 1, wood: '#3a2418', collar: '#b9c4d0', grip: 'leather', edge: '#ffffff' },
    desc: '거울처럼 빛나는 은 날. 가볍고 빠르다.' },
  { name: '금 곡괭이', power: 5, speed: 2.6, price: 18000,
    look: { head: '#ffcf4a', rough: 0.15, metal: 1, wood: '#2a1a12', collar: '#7a4a10', grip: 'leather', edge: '#fff4c0' },
    desc: '열암층을 뚫는다. 루비를 캘 수 있다.' },
  { name: '자수정 곡괭이', power: 5, speed: 3.05, price: 24000,
    look: { head: '#b07cff', rough: 0.05, metal: 0.3, wood: '#24182e', collar: '#e0c8ff', grip: 'leather', glow: '#9a5cff', gem: true },
    desc: '보랏빛 결정으로 깎은 날. 은은하게 빛난다.' },
  { name: '에메랄드 곡괭이', power: 6, speed: 3.55, price: 30000,
    look: { head: '#2ee08a', rough: 0.05, metal: 0.3, wood: '#14261c', collar: '#d8ffe8', grip: 'leather', glow: '#20ff90', gem: true },
    desc: '다이아몬드를 캘 수 있는 첫 곡괭이.' },
  { name: '루비 곡괭이', power: 6, speed: 4.15, price: 36000,
    look: { head: '#ff3a5a', rough: 0.05, metal: 0.3, wood: '#2a1014', collar: '#ffd0d8', grip: 'leather', glow: '#ff2040', gem: true },
    desc: '불꽃처럼 타오르는 붉은 날.' },
  { name: '별의 곡괭이', power: 7, speed: 5.0, price: 42000,
    look: { head: '#ffffff', rough: 0.02, metal: 0.5, wood: '#0c0a18', collar: '#ffe08a', grip: 'leather', glow: '#ffffff', gem: true, rainbow: true },
    desc: '별의 심장을 캘 수 있는 유일한 곡괭이. 무지개빛으로 빛난다.' },
];

// 가방: 상점에서 차례로 산다
export const BAGS = [
  { name: '천 주머니', cap: 16, price: 0 },
  { name: '가죽 가방', cap: 24, price: 1500 },
  { name: '광부 배낭', cap: 32, price: 4000 },
  { name: '강화 배낭', cap: 45, price: 8000 },
  { name: '대형 배낭', cap: 60, price: 14000 },
  { name: '원정 배낭', cap: 80, price: 22000 },
  { name: '차원 배낭', cap: 100, price: 32000 },
  { name: '공허의 자루', cap: 130, price: 45000 },
];

// 강화소에서 올리는 장비 (골드 + 광석)
export const GEAR = {
  oxygen: {
    name: '산소통', icon: '🫧',
    levels: [
      { label: '작은 산소통', sec: 150 },
      { label: '산소통', sec: 220, cost: { gold: 900 } },
      { label: '큰 산소통', sec: 300, cost: { gold: 2800 } },
      { label: '압축 산소통', sec: 420, cost: { gold: 6500, ore: { iron: 10 } } },
      { label: '수정 산소통', sec: 560, cost: { gold: 13000, ore: { gold: 5 } } },
      { label: '무한 호흡기', sec: 780, cost: { gold: 26000, ore: { emerald: 4 } } },
    ],
    info: l => `${l.sec}초`,
  },
  lamp: {
    name: '헤드램프', icon: '🔦',
    levels: [
      { label: '촛불 램프', range: 13 },
      { label: '기름 램프', range: 17, cost: { gold: 700 } },
      { label: '전기 램프', range: 22, cost: { gold: 2400 } },
      { label: '탐조등', range: 28, cost: { gold: 6000, ore: { silver: 6 } } },
      { label: '수정 탐조등', range: 36, cost: { gold: 14000, ore: { crystal: 4 } } },
    ],
    info: l => `시야 ${l.range}m`,
  },
  suit: {
    name: '작업복', icon: '🦺',
    levels: [
      { label: '작업복', safe: 5 },
      { label: '덧댄 작업복', safe: 8, cost: { gold: 800 } },
      { label: '충격 흡수복', safe: 12, cost: { gold: 2600 } },
      { label: '강화 슈트', safe: 18, cost: { gold: 7000, ore: { iron: 12 } } },
      { label: '중력 슈트', safe: 28, cost: { gold: 16000, ore: { ruby: 3 } } },
    ],
    info: l => `${l.safe}m까지 낙하 안전`,
  },
};
export const GEAR_ORDER = ['oxygen', 'lamp', 'suit'];
