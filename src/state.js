// 진행 상태, 강화 데이터, 경제(시세), 저장
import { ORES, ORE_ORDER } from './blocks.js';
import { Storage } from './storage.js';
import { WORLD_VERSION } from './worldgen.js';

// 강화장 데이터. levels[0]은 시작 장비, 이후 단계마다 cost가 붙는다.
export const UPG = {
  tool: {
    name: '도구',
    levels: [
      { label: '낡은 곡괭이', power: 2, speed: 1.0 },
      { label: '강철 곡괭이', power: 3, speed: 1.3, cost: { gold: 80, ore: { copper: 4 } } },
      { label: '정련 곡괭이', power: 3, speed: 1.8, cost: { gold: 220, ore: { iron: 5 } } },
      { label: '채굴 드릴', power: 4, speed: 2.4, cost: { gold: 550, ore: { iron: 10 } } },
      { label: '강화 드릴', power: 5, speed: 3.0, cost: { gold: 1300, ore: { gold: 6 } } },
      { label: '레이저 커터', power: 6, speed: 4.2, cost: { gold: 3200, ore: { diamond: 4 } } },
    ],
    info: l => `채굴력 ${l.power} · 속도 ×${l.speed}`,
  },
  bag: {
    name: '가방',
    levels: [
      { label: '천 가방', cap: 16 },
      { label: '가죽 가방', cap: 26, cost: { gold: 40 } },
      { label: '광부 배낭', cap: 38, cost: { gold: 130 } },
      { label: '강화 배낭', cap: 52, cost: { gold: 320, ore: { iron: 3 } } },
      { label: '대형 배낭', cap: 72, cost: { gold: 750, ore: { crystal: 3 } } },
      { label: '차원 배낭', cap: 99, cost: { gold: 1600, ore: { gold: 3 } } },
    ],
    info: l => `광석 ${l.cap}개`,
  },
  oxygen: {
    name: '산소통',
    levels: [
      { label: '작은 산소통', sec: 150 },
      { label: '산소통', sec: 220, cost: { gold: 50 } },
      { label: '큰 산소통', sec: 300, cost: { gold: 160 } },
      { label: '압축 산소통', sec: 420, cost: { gold: 380, ore: { iron: 4 } } },
      { label: '수정 산소통', sec: 560, cost: { gold: 850, ore: { crystal: 4 } } },
      { label: '무한 호흡기', sec: 780, cost: { gold: 1700, ore: { gold: 4 } } },
    ],
    info: l => `${l.sec}초`,
  },
  lamp: {
    name: '헤드램프',
    levels: [
      { label: '촛불 램프', range: 13 },
      { label: '기름 램프', range: 17, cost: { gold: 40 } },
      { label: '전기 램프', range: 22, cost: { gold: 140 } },
      { label: '탐조등', range: 28, cost: { gold: 340, ore: { copper: 6 } } },
      { label: '수정 탐조등', range: 36, cost: { gold: 800, ore: { crystal: 3 } } },
    ],
    info: l => `시야 ${l.range}m`,
  },
  suit: {
    name: '작업복',
    levels: [
      { label: '작업복', safe: 5 },
      { label: '덧댄 작업복', safe: 8, cost: { gold: 60 } },
      { label: '충격 흡수복', safe: 12, cost: { gold: 190 } },
      { label: '강화 슈트', safe: 18, cost: { gold: 460, ore: { iron: 4 } } },
      { label: '중력 슈트', safe: 28, cost: { gold: 1100, ore: { gold: 3 } } },
    ],
    info: l => `${l.safe}m까지 낙하 안전`,
  },
};
export const UPG_ORDER = ['tool', 'bag', 'oxygen', 'lamp', 'suit'];


export class GameState {
  constructor(seed) {
    this.seed = seed;
    this.gold = 0;
    this.day = 1;
    this.lv = { tool: 0, bag: 0, oxygen: 0, lamp: 0, suit: 0 };
    this.bag = {};
    this.market = {};   // 판매량에 따른 시세 하락 (0.6~1)
    this.dayMod = {};   // 오늘의 시세 변동 (±15%)
    this.maxDepth = 0;
    this.found = {};    // 처음 발견한 광석
    this.health = 100;
    this.oxygen = this.cur('oxygen').sec;
    for (const o of ORE_ORDER) this.market[o] = 1;
    this.rollDay();
  }

  cur(key) { return UPG[key].levels[this.lv[key]]; }
  next(key) { return UPG[key].levels[this.lv[key] + 1] || null; }

  bagCount() { return Object.values(this.bag).reduce((a, b) => a + b, 0); }
  bagCap() { return this.cur('bag').cap; }
  bagFull() { return this.bagCount() >= this.bagCap(); }
  bagValue() { return ORE_ORDER.reduce((s, o) => s + (this.bag[o] || 0) * this.price(o), 0); }

  rollDay() {
    for (const o of ORE_ORDER) this.dayMod[o] = 0.85 + Math.random() * 0.3;
  }

  price(ore) {
    return Math.max(1, Math.round(ORES[ore].price * this.dayMod[ore] * this.market[ore]));
  }

  sell(ore, n = Infinity) {
    let earned = 0;
    const have = this.bag[ore] || 0;
    const count = Math.min(have, n);
    for (let i = 0; i < count; i++) {
      earned += this.price(ore);
      this.market[ore] = Math.max(0.6, this.market[ore] * 0.97);
    }
    this.bag[ore] = have - count;
    if (!this.bag[ore]) delete this.bag[ore];
    this.gold += earned;
    return { count, earned };
  }

  // 시세는 시간이 지나면 천천히 회복 (분당 +3%)
  tick(dt) {
    for (const o of ORE_ORDER) this.market[o] = Math.min(1, this.market[o] + dt * 0.03 / 60);
  }

  sleep() {
    this.day += 1;
    for (const o of ORE_ORDER) this.market[o] = 1;
    this.rollDay();
  }

  missing(cost) {
    const lack = [];
    if (this.gold < cost.gold) lack.push(`골드 ${cost.gold - this.gold}`);
    for (const [o, n] of Object.entries(cost.ore || {})) {
      const have = this.bag[o] || 0;
      if (have < n) lack.push(`${ORES[o].name} ${n - have}`);
    }
    return lack;
  }

  upgrade(key) {
    const nx = this.next(key);
    if (!nx || this.missing(nx.cost).length) return false;
    this.gold -= nx.cost.gold;
    for (const [o, n] of Object.entries(nx.cost.ore || {})) {
      this.bag[o] -= n;
      if (!this.bag[o]) delete this.bag[o];
    }
    this.lv[key] += 1;
    if (key === 'oxygen') this.oxygen = this.cur('oxygen').sec;
    return true;
  }

  serialize(world) {
    return {
      v: WORLD_VERSION,
      seed: this.seed, gold: this.gold, day: this.day, lv: this.lv, bag: this.bag,
      market: this.market, dayMod: this.dayMod, maxDepth: this.maxDepth, found: this.found,
      world: world.serialize(),
    };
  }

  save(world) { return Storage.save(this.serialize(world)); }

  // raw: 저장 데이터. 맵 구조가 바뀐 예전 저장은 지형만 새로 만들고 골드·강화·광석은 그대로 둔다.
  static fromSave(raw) {
    if (!raw) return null;
    const s = new GameState(raw.seed);
    Object.assign(s, {
      gold: raw.gold || 0, day: raw.day || 1, lv: { ...s.lv, ...raw.lv }, bag: raw.bag || {},
      market: { ...s.market, ...raw.market }, dayMod: { ...s.dayMod, ...raw.dayMod },
      maxDepth: raw.maxDepth || 0, found: raw.found || {},
    });
    s.oxygen = s.cur('oxygen').sec;
    const sameMap = raw.v === WORLD_VERSION;
    return { state: s, world: sameMap ? raw.world : null, remade: !sameMap };
  }
}
