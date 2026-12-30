// 진행 상태, 경제(시세), 저장
import { ORES, ORE_ORDER } from './blocks.js';
import { PICKS, BAGS, GEAR } from './items.js';
import { FISH, FISH_ORDER, RODS } from './fish.js';
import { MAPS } from './maps.js';
import { Storage } from './storage.js';
import { WORLD_VERSION } from './worldgen.js';

export class GameState {
  constructor(seed) {
    this.seed = seed;
    this.gold = 0;
    this.day = 1;
    this.pick = 0;      // 가진 곡괭이 중 가장 좋은 것 (0~9, 차례로 산다)
    this.equip = 0;     // 들고 있는 곡괭이
    this.bagLv = 0;
    this.lv = { oxygen: 0, lamp: 0, suit: 0 };
    this.bag = {};
    this.market = {};   // 판매량에 따른 시세 하락 (0.6~1)
    this.dayMod = {};   // 오늘의 시세 변동 (±15%)
    this.maxDepth = 0;
    this.found = {};    // 처음 발견한 광석
    this.map = 0;       // 지금 있는 지역 (0 광산 마을, 1 낚시터)
    this.unlocked = { 0: true };
    // 낚시
    this.rod = 0;
    this.fish = {};     // 어망 속 물고기 { 종류: [크기cm, ...] }
    this.fishLog = {};  // 도감 { 종류: { n, best } }
    this.health = 100;
    this.oxygen = this.cur('oxygen').sec;
    for (const o of [...ORE_ORDER, ...FISH_ORDER]) this.market[o] = 1;
    this.rollDay();
  }

  // ---- 장비 ----
  cur(key) { return GEAR[key].levels[this.lv[key]]; }
  next(key) { return GEAR[key].levels[this.lv[key] + 1] || null; }
  tool() { return PICKS[this.equip]; }
  nextPick() { return PICKS[this.pick + 1] || null; }
  nextBag() { return BAGS[this.bagLv + 1] || null; }
  allPicks() { return this.pick === PICKS.length - 1; }

  bagCount() { return Object.values(this.bag).reduce((a, b) => a + b, 0); }
  bagCap() { return BAGS[this.bagLv].cap; }
  bagFull() { return this.bagCount() >= this.bagCap(); }
  bagValue() { return ORE_ORDER.reduce((s, o) => s + (this.bag[o] || 0) * this.price(o), 0); }

  rollDay() {
    for (const o of [...ORE_ORDER, ...FISH_ORDER]) this.dayMod[o] = 0.85 + Math.random() * 0.3;
  }

  // 광석 시세
  price(ore) {
    return Math.max(1, Math.round(ORES[ore].price * this.dayMod[ore] * this.market[ore]));
  }

  sell(ore, n = Infinity) {
    let earned = 0;
    const have = this.bag[ore] || 0;
    const count = Math.min(have, n);
    for (let i = 0; i < count; i++) {
      earned += this.price(ore);
      this.market[ore] = Math.max(0.6, this.market[ore] * 0.98);
    }
    this.bag[ore] = have - count;
    if (!this.bag[ore]) delete this.bag[ore];
    this.gold += earned;
    return { count, earned };
  }

  // 시세는 시간이 지나면 천천히 회복 (분당 +3%)
  tick(dt) {
    for (const o in this.market) this.market[o] = Math.min(1, this.market[o] + dt * 0.03 / 60);
  }

  sleep() {
    this.day += 1;
    for (const o in this.market) this.market[o] = 1;
    this.rollDay();
  }

  missing(cost) {
    const lack = [];
    if (this.gold < cost.gold) lack.push(`골드 ${(cost.gold - this.gold).toLocaleString()}`);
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

  buyPick() {
    const nx = this.nextPick();
    if (!nx || this.gold < nx.price) return false;
    this.gold -= nx.price;
    this.pick += 1;
    this.equip = this.pick;
    return true;
  }

  buyBag() {
    const nx = this.nextBag();
    if (!nx || this.gold < nx.price) return false;
    this.gold -= nx.price;
    this.bagLv += 1;
    return true;
  }

  // ---- 지역 ----
  mapReq(id) {
    const need = MAPS[id].need;
    if (!need) return { ok: true, picks: 0, gold: 0 };
    const picks = this.pick + 1;
    return { ok: picks >= need.picks && this.gold >= need.gold, picks, gold: this.gold, need };
  }
  canTravel(id) { return !!this.unlocked[id] || this.mapReq(id).ok; }

  // ---- 낚시 ----
  fishPrice(kind, size) {
    const f = FISH[kind];
    const sizeMul = size / ((f.size[0] + f.size[1]) / 2);
    return Math.max(1, Math.round(f.price * sizeMul * this.dayMod[kind] * this.market[kind]));
  }
  fishCount() { return Object.values(this.fish).reduce((a, l) => a + l.length, 0); }
  fishValue() {
    let s = 0;
    for (const [k, l] of Object.entries(this.fish)) for (const size of l) s += this.fishPrice(k, size);
    return s;
  }
  addFish(kind, size) {
    (this.fish[kind] || (this.fish[kind] = [])).push(size);
    const log = this.fishLog[kind] || { n: 0, best: 0 };
    const isNew = log.n === 0;
    const record = size > log.best;
    log.n += 1;
    log.best = Math.max(log.best, size);
    this.fishLog[kind] = log;
    return { isNew, record };
  }
  sellFish() {
    let earned = 0, count = 0;
    for (const [k, l] of Object.entries(this.fish)) {
      for (const size of l) {
        earned += this.fishPrice(k, size);
        this.market[k] = Math.max(0.6, this.market[k] * 0.985);
        count++;
      }
    }
    this.fish = {};
    this.gold += earned;
    return { count, earned };
  }
  nextRod() { return RODS[this.rod + 1] || null; }
  buyRod() {
    const nx = this.nextRod();
    if (!nx || this.gold < nx.price) return false;
    this.gold -= nx.price;
    this.rod += 1;
    return true;
  }

  serialize(world) {
    return {
      v: WORLD_VERSION, sv: 3,
      seed: this.seed, gold: this.gold, day: this.day,
      pick: this.pick, equip: this.equip, bagLv: this.bagLv, lv: this.lv, bag: this.bag,
      market: this.market, dayMod: this.dayMod, maxDepth: this.maxDepth, found: this.found,
      map: this.map, unlocked: this.unlocked, rod: this.rod, fish: this.fish, fishLog: this.fishLog,
      world: world ? world.serialize() : null,
    };
  }

  save(world) { return Storage.save(this.serialize(world)); }

  // raw: 저장 데이터. 맵 구조가 바뀐 예전 저장은 지형만 새로 만들고 골드·장비·광석은 그대로 둔다.
  static fromSave(raw) {
    if (!raw) return null;
    const s = new GameState(raw.seed);
    const lv = raw.lv || {};
    const num = (v, max, d = 0) => Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : d;
    Object.assign(s, {
      gold: Math.max(0, Math.floor(raw.gold || 0)), day: raw.day || 1,
      // 예전 저장(sv 없음)은 lv.tool / lv.bag 단계를 그대로 곡괭이·가방 단계로 옮긴다
      pick: num(raw.sv ? raw.pick : lv.tool, PICKS.length - 1),
      bagLv: num(raw.sv ? raw.bagLv : lv.bag, BAGS.length - 1),
      lv: {
        oxygen: num(lv.oxygen, GEAR.oxygen.levels.length - 1),
        lamp: num(lv.lamp, GEAR.lamp.levels.length - 1),
        suit: num(lv.suit, GEAR.suit.levels.length - 1),
      },
      bag: {}, market: { ...s.market }, dayMod: { ...s.dayMod },
      maxDepth: raw.maxDepth || 0, found: {},
      map: num(raw.map, MAPS.length - 1),
      unlocked: { ...s.unlocked, ...(raw.unlocked || {}) },
      rod: num(raw.rod, RODS.length - 1),
      fish: {}, fishLog: {},
    });
    s.equip = num(raw.sv ? raw.equip : s.pick, s.pick, s.pick);
    for (const o of ORE_ORDER) {
      if (raw.bag && raw.bag[o] > 0) s.bag[o] = Math.floor(raw.bag[o]);
      if (raw.found && raw.found[o]) s.found[o] = true;
    }
    for (const k of [...ORE_ORDER, ...FISH_ORDER]) {
      if (raw.market && Number.isFinite(raw.market[k])) s.market[k] = raw.market[k];
      if (raw.dayMod && Number.isFinite(raw.dayMod[k])) s.dayMod[k] = raw.dayMod[k];
    }
    for (const k of FISH_ORDER) {
      if (raw.fish && Array.isArray(raw.fish[k])) s.fish[k] = raw.fish[k].filter(Number.isFinite);
      if (raw.fishLog && raw.fishLog[k]) s.fishLog[k] = { n: raw.fishLog[k].n || 0, best: raw.fishLog[k].best || 0 };
    }
    if (!s.canTravel(s.map)) s.map = 0;
    s.oxygen = s.cur('oxygen').sec;
    const sameMap = raw.v === WORLD_VERSION;
    return { state: s, world: sameMap ? raw.world : null, remade: !sameMap };
  }
}
