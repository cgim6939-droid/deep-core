// HUD와 마을 시설 패널 (DOM)
import { ORES, ORE_ORDER, RARITY } from './blocks.js';
import { PICKS, BAGS, GEAR, GEAR_ORDER } from './items.js';
import { FISH, FISH_ORDER, RODS } from './fish.js';
import { MAPS } from './maps.js';
import { drawFish } from './fishing.js';

const $ = id => document.getElementById(id);

// ---------- 핫바 아이콘 (캔버스로 그림) ----------
const TOOL_COLORS = ['#8a7c70', '#c9d1da', '#dfeeff', '#e0a21a', '#5a3a3a', '#e8ecf2'];
function drawIcon(c, item) {
  const S = 88;
  c.clearRect(0, 0, S, S);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const shadow = () => { c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 6; c.shadowOffsetY = 3; };
  shadow();
  if (!item) return;
  if (item.type === 'tool') {
    const L = PICKS[Math.min(item.tier, PICKS.length - 1)].look;
    // 곡괭이: 대각선 손잡이 + 굽은 머리
    c.lineCap = 'round';
    c.strokeStyle = '#1e120a'; c.lineWidth = 12;
    c.beginPath(); c.moveTo(18, 78); c.lineTo(50, 24); c.stroke();
    c.strokeStyle = L.wood; c.lineWidth = 7;
    c.beginPath(); c.moveTo(18, 78); c.lineTo(50, 24); c.stroke();
    c.strokeStyle = L.grip === 'rope' ? '#c8b088' : '#3a2a20'; c.lineWidth = 9;
    c.beginPath(); c.moveTo(18, 78); c.lineTo(27, 63); c.stroke();
    const head = () => { c.beginPath(); c.moveTo(14, 36); c.quadraticCurveTo(48, 2, 84, 46); };
    c.lineCap = 'butt';
    if (L.glow) { c.shadowColor = L.glow; c.shadowBlur = 18; c.shadowOffsetY = 0; }
    c.strokeStyle = '#141418'; c.lineWidth = 15; head(); c.stroke();
    c.shadowColor = 'transparent';
    let g = c.createLinearGradient(14, 10, 84, 46);
    if (L.rainbow) ['#ff5a7a', '#ffb02e', '#fff06a', '#5affb0', '#5ac8ff', '#b07cff'].forEach((col, i) => g.addColorStop(i / 5, col));
    else { g.addColorStop(0, L.head); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.55, L.head); g.addColorStop(1, L.head); }
    c.strokeStyle = g; c.lineWidth = 10; head(); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(22, 28); c.quadraticCurveTo(48, 5, 74, 32); c.stroke();
    c.fillStyle = L.collar; c.strokeStyle = '#141418'; c.lineWidth = 2;
    c.fillRect(43, 17, 13, 12); c.strokeRect(43, 17, 13, 12);
    if (L.gem) { c.fillStyle = '#fff'; for (const [x, y] of [[80, 26], [26, 12]]) { c.fillRect(x - 1, y - 6, 2, 12); c.fillRect(x - 6, y - 1, 12, 2); } }
  } else if (item.type === 'rod') {
    const R = RODS[Math.min(item.tier, RODS.length - 1)];
    c.strokeStyle = '#1e1e22'; c.lineWidth = 7; c.beginPath(); c.moveTo(16, 76); c.quadraticCurveTo(50, 40, 76, 8); c.stroke();
    c.strokeStyle = R.color; c.lineWidth = 4; c.beginPath(); c.moveTo(16, 76); c.quadraticCurveTo(50, 40, 76, 8); c.stroke();
    c.fillStyle = '#c8ccd2'; c.beginPath(); c.arc(30, 62, 8, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(76, 8); c.lineTo(78, 60); c.stroke();
    c.fillStyle = '#ff3a2a'; c.beginPath(); c.arc(78, 62, 5, 0, 7); c.fill();
  } else if (item.type === 'ladder') {
    c.strokeStyle = '#5a3a1c'; c.lineWidth = 9;
    for (const x of [28, 60]) { c.beginPath(); c.moveTo(x, 10); c.lineTo(x, 78); c.stroke(); }
    c.strokeStyle = '#b07a42'; c.lineWidth = 5;
    for (const x of [28, 60]) { c.beginPath(); c.moveTo(x, 10); c.lineTo(x, 78); c.stroke(); }
    for (let y = 20; y < 78; y += 15) { c.strokeStyle = '#5a3a1c'; c.lineWidth = 8; c.beginPath(); c.moveTo(28, y); c.lineTo(60, y); c.stroke(); c.strokeStyle = '#c99050'; c.lineWidth = 4; c.beginPath(); c.moveTo(28, y); c.lineTo(60, y); c.stroke(); }
  } else if (item.type === 'torch') {
    c.strokeStyle = '#3a2210'; c.lineWidth = 10; c.beginPath(); c.moveTo(44, 80); c.lineTo(44, 38); c.stroke();
    c.strokeStyle = '#8a5a30'; c.lineWidth = 6; c.beginPath(); c.moveTo(44, 80); c.lineTo(44, 38); c.stroke();
    c.fillStyle = '#2a1d14'; c.beginPath(); c.roundRect(36, 30, 16, 12, 3); c.fill();
    c.shadowColor = '#ff9a3c'; c.shadowBlur = 20; c.shadowOffsetY = 0;
    const g = c.createRadialGradient(44, 22, 2, 44, 22, 18);
    g.addColorStop(0, '#fff6c0'); g.addColorStop(0.5, '#ffb347'); g.addColorStop(1, 'rgba(255,90,20,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(44, 2); c.quadraticCurveTo(60, 22, 52, 32); c.lineTo(36, 32); c.quadraticCurveTo(28, 22, 44, 2); c.fill();
  } else if (item.type === 'ore') {
    // 각진 보석/광석 덩어리 (희귀할수록 빛난다)
    const col = item.color;
    const rar = ORES[item.ore] ? ORES[item.ore].rarity : 0;
    if (rar >= 2) { c.shadowColor = col; c.shadowBlur = 6 + rar * 4; c.shadowOffsetY = 0; }
    c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 3;
    const P = [[44, 12], [70, 28], [72, 56], [46, 76], [18, 62], [16, 32]];
    c.beginPath(); P.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); c.stroke();
    c.shadowColor = 'transparent';
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.moveTo(44, 12); c.lineTo(70, 28); c.lineTo(46, 38); c.lineTo(16, 32); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.moveTo(46, 38); c.lineTo(72, 56); c.lineTo(46, 76); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(34, 26, 4, 0, 7); c.fill();
    if (rar >= 4) { c.fillStyle = '#fff'; c.fillRect(66, 6, 2, 14); c.fillRect(60, 12, 14, 2); }
  }
}
export { drawIcon };

const rarTag = r => `<span class="rar" style="color:${RARITY[r].color}">${RARITY[r].name}</span>`;
const won = n => `${n.toLocaleString()} G`;

function bagText(state) {
  const parts = ORE_ORDER.filter(o => state.bag[o]).map(o => `${ORES[o].name} ${state.bag[o]}`);
  return parts.length ? parts.join(', ') : '비어 있음';
}

export class UI {
  constructor() {
    this.toasts = $('toasts');
    this.pickups = $('pickups');
    this.panelBody = $('panel-body');
    this.handlers = null;
    this.tabs = { upgrade: 'picks', fish: 'net' };
    this.panelBody.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled || !this.handlers) return;
      if (b.dataset.act === 'tab') { this.tabs[this.kind] = b.dataset.tab; this.render(this.state); return; }
      this.handlers.action(b.dataset);
    });
    $('panel-close').addEventListener('click', () => this.handlers && this.handlers.close());
  }

  show(id, on) { $(id).classList.toggle('hidden', !on); }

  toast(msg, kind = 'info', dur = 2600) {
    const d = document.createElement('div');
    d.className = `toast ${kind}`;
    d.textContent = msg;
    this.toasts.appendChild(d);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
    setTimeout(() => d.classList.add('out'), dur);
    setTimeout(() => d.remove(), dur + 400);
  }

  pickup(text, color) {
    const d = document.createElement('div');
    d.className = 'pickup';
    d.textContent = text;
    d.style.color = color;
    this.pickups.appendChild(d);
    setTimeout(() => d.remove(), 1000);
  }

  // 바뀐 값만 DOM 에 쓴다 (매 프레임 다시 쓰면 레이아웃이 계속 다시 계산된다)
  text(id, v) {
    const c = this.cache || (this.cache = {});
    if (c[id] === v) return;
    c[id] = v;
    $(id).textContent = v;
  }
  css(id, prop, v) {
    const c = this.cache || (this.cache = {});
    const k = `${id}.${prop}`;
    if (c[k] === v) return;
    c[k] = v;
    $(id).style.setProperty(prop, v);
  }
  cls(id, name, on) {
    const c = this.cache || (this.cache = {});
    const k = `${id}:${name}`;
    if (c[k] === on) return;
    c[k] = on;
    $(id).classList.toggle(name, on);
  }

  hud(h) {
    if (h.fishOnly) {
      this.text('gold', `${h.gold.toLocaleString()} G`);
      this.text('day', `${h.day}일차`);
      return;
    }
    this.text('depth', `${h.depth}m`);
    this.text('strata', h.strata);
    this.text('gold', `${h.gold.toLocaleString()} G`);
    this.text('day', `${h.day}일차`);
    this.css('hp-fill', 'width', `${Math.round(h.health)}%`);
    this.css('o2-fill', 'width', `${Math.round(h.oxygen / h.oxygenMax * 200) / 2}%`);
    this.text('o2-text', `${Math.ceil(h.oxygen)}초`);
    this.css('bag-fill', 'width', `${Math.round(Math.min(1, h.bag / h.cap) * 100)}%`);
    this.text('bag-text', `${h.bag}/${h.cap}`);
    this.cls('bag-fill', 'full', h.bag >= h.cap);
    this.text('tool', h.tool);
    this.text('toolhint', h.toolhint || '');
    this.text('target', h.target);
    this.text('interact', h.interact);
    this.cls('interact', 'hidden', !h.interact);
    this.text('goal', h.goal);
    this.text('combo', h.combo > 0 ? `콤보 ×${(1 + h.combo).toFixed(2)}` : '');
    const danger = Math.round(h.danger * 50) / 50;
    this.css('vignette', 'opacity', String(danger));
    this.css('vignette', 'display', danger > 0 ? 'block' : 'none');
    this.css('minering', '--p', `${Math.round(Math.min(1, h.mining) * 90) * 4}deg`);
    this.cls('minering', 'hidden', h.mining <= 0);
  }

  // slots: 10개 { type, tier?, color?, name, count?, empty? }
  hotbar(slots, sel) {
    const bar = $('hotbar');
    if (!this.slotEls) {
      this.slotEls = [];
      for (let i = 0; i < 10; i++) {
        const d = document.createElement('div');
        d.className = 'slot';
        d.innerHTML = `<span class="num">${(i + 1) % 10}</span><canvas width="88" height="88"></canvas><span class="cnt"></span>`;
        bar.appendChild(d);
        this.slotEls.push({ el: d, cv: d.querySelector('canvas').getContext('2d'), cnt: d.querySelector('.cnt'), key: null });
      }
    }
    slots.forEach((s, i) => {
      const e = this.slotEls[i];
      const key = s ? `${s.type}:${s.tier ?? ''}:${s.color ?? ''}` : '';
      if (key !== e.key) {
        drawIcon(e.cv, s); e.key = key;
        const rc = s && s.rarity >= 2 ? RARITY[s.rarity].color : '';
        e.el.style.boxShadow = rc ? `inset 0 0 14px ${rc}66` : '';
        e.el.style.borderColor = rc ? `${rc}aa` : '';
      }
      const cnt = s && s.count !== undefined ? (s.count === Infinity ? '∞' : String(s.count)) : '';
      if (e.cntV !== cnt) { e.cnt.textContent = cnt; e.cntV = cnt; }
      const st = `${i === sel}${!!(s && s.empty)}`;
      if (e.st !== st) {
        e.st = st;
        e.el.classList.toggle('sel', i === sel);
        e.el.classList.toggle('empty', !!(s && s.empty));
      }
    });
    if (sel !== this.lastSel || (slots[sel] && slots[sel].name) !== this.lastName) {
      this.lastSel = sel;
      this.lastName = slots[sel] && slots[sel].name;
      const n = $('itemname');
      n.textContent = this.lastName || '';
      n.classList.remove('fade');
      clearTimeout(this.nameTimer);
      this.nameTimer = setTimeout(() => n.classList.add('fade'), 1600);
    }
  }

  flash() {
    const v = $('hurt');
    v.classList.remove('on');
    void v.offsetWidth;
    v.classList.add('on');
  }

  openPanel(kind, state, handlers) {
    this.handlers = handlers;
    this.kind = kind;
    this.render(state);
    this.show('panel', true);
  }

  closePanel() {
    this.handlers = null;
    this.kind = null;
    this.show('panel', false);
  }

  render(state) {
    const kind = this.kind;
    if (!kind) return;
    this.state = state;
    const titles = { upgrade: '⚒ 강화소', shop: '💎 광석 판매대', home: '🏠 집', fish: '🎣 어시장' };
    $('panel-title').textContent = titles[kind];
    $('panel-gold').textContent = won(state.gold);
    $('panel').classList.toggle('wide', kind === 'upgrade' || kind === 'fish');
    $('panel').classList.toggle('forge', kind === 'upgrade');
    if (kind === 'upgrade') this.panelBody.innerHTML = this.forgeHtml(state);
    if (kind === 'shop') this.panelBody.innerHTML = this.shopHtml(state);
    if (kind === 'home') this.panelBody.innerHTML = this.homeHtml(state);
    if (kind === 'fish') this.panelBody.innerHTML = this.fishHtml(state);
    // 카드 속 그림
    for (const cv of this.panelBody.querySelectorAll('canvas[data-pick]')) drawIcon(cv.getContext('2d'), { type: 'tool', tier: +cv.dataset.pick });
    for (const cv of this.panelBody.querySelectorAll('canvas[data-rod]')) drawIcon(cv.getContext('2d'), { type: 'rod', tier: +cv.dataset.rod });
    for (const cv of this.panelBody.querySelectorAll('canvas[data-fish]')) drawFish(cv.getContext('2d'), cv.dataset.fish, cv.width, cv.height);
  }

  tabBar(kind, list) {
    const cur = this.tabs[kind];
    return `<div class="ptabs">${list.map(([k, label]) => `<button data-act="tab" data-tab="${k}" class="${k === cur ? 'on' : ''}">${label}</button>`).join('')}</div>`;
  }

  // ---------- 강화소: 곡괭이 상점 · 가방 · 장비 강화 · 지도 ----------
  forgeHtml(state) {
    const tab = this.tabs.upgrade;
    let html = this.tabBar('upgrade', [['picks', '⛏ 곡괭이 상점'], ['bags', '🎒 가방'], ['gear', '⚙ 장비 강화'], ['map', '🗺 지도']]);
    if (tab === 'picks') {
      html += `<p class="sub">곡괭이는 차례대로 살 수 있어요. 산 곡괭이는 언제든 바꿔 들 수 있어요. (보유 ${state.pick + 1}/${PICKS.length})</p><div class="cards">`;
      PICKS.forEach((p, i) => {
        const owned = i <= state.pick, next = i === state.pick + 1, eq = i === state.equip;
        const cls = ['pcard', owned ? 'owned' : '', eq ? 'equipped' : '', next ? 'next' : '', !owned && !next ? 'locked' : '', p.look.gem ? 'gem' : ''].join(' ');
        let btn;
        if (eq) btn = '<button disabled>장착 중</button>';
        else if (owned) btn = `<button data-act="equip" data-i="${i}">장착</button>`;
        else if (next) btn = `<button class="primary" data-act="buypick" ${state.gold >= p.price ? '' : 'disabled'}>구매</button>`;
        else btn = '<button disabled>이전 곡괭이 필요</button>';
        html += `<div class="${cls}" style="--gc:${p.look.glow || p.look.head}">
          <span class="tier">${i + 1}단계</span>
          <canvas width="88" height="88" data-pick="${i}"></canvas>
          <div class="pname" style="color:${p.look.gem ? p.look.head : 'var(--ink)'}">${p.name}</div>
          <div class="pstat">채굴력 ${p.power} · 속도 ×${p.speed}</div>
          <div class="pdesc">${p.desc}</div>
          <div class="price">${owned ? '보유 중' : p.price ? won(p.price) : '기본'}</div>
          ${btn}
        </div>`;
      });
      return html + '</div>';
    }
    if (tab === 'bags') {
      html += `<p class="sub">큰 가방일수록 한 번에 많이 캐 올 수 있어요. 지금: <b>${BAGS[state.bagLv].name}</b> (${state.bagCap()}칸)</p><div class="cards">`;
      BAGS.forEach((b, i) => {
        const owned = i <= state.bagLv, next = i === state.bagLv + 1, cur = i === state.bagLv;
        const btn = cur ? '<button disabled>사용 중</button>' : owned ? '<button disabled>보유</button>'
          : next ? `<button class="primary" data-act="buybag" ${state.gold >= b.price ? '' : 'disabled'}>구매</button>` : '<button disabled>이전 가방 필요</button>';
        html += `<div class="pcard ${cur ? 'equipped' : owned ? 'owned' : next ? 'next' : 'locked'}">
          <span class="tier">${i + 1}단계</span>
          <div style="font-size:40px;text-align:center">🎒</div>
          <div class="pname">${b.name}</div>
          <div class="pstat">광석 ${b.cap}칸</div>
          <div class="price">${owned ? '보유 중' : b.price ? won(b.price) : '기본'}</div>
          ${btn}
        </div>`;
      });
      return html + '</div>';
    }
    if (tab === 'gear') {
      html += `<p class="sub">가방 속 광석: ${bagText(state)}<br>장비 강화에는 골드와 가방 속 광석이 함께 쓰여요.</p>`;
      for (const key of GEAR_ORDER) {
        const u = GEAR[key];
        const cur = state.cur(key);
        const nx = state.next(key);
        let cost = '', btn = '<button disabled>최고 단계</button>';
        if (nx) {
          const c = nx.cost;
          const parts = [`<span class="${state.gold >= c.gold ? 'ok' : 'lack'}">${won(c.gold)}</span>`];
          for (const [o, n] of Object.entries(c.ore || {})) {
            const have = state.bag[o] || 0;
            parts.push(`<span class="${have >= n ? 'ok' : 'lack'}">${ORES[o].name} ${n} <small>(보유 ${have})</small></span>`);
          }
          cost = parts.join(' + ');
          btn = `<button class="primary" data-act="upgrade" data-key="${key}" ${state.missing(c).length === 0 ? '' : 'disabled'}>강화</button>`;
        }
        html += `
          <div class="row up">
            <div class="up-head"><b>${u.icon} ${u.name}</b> <span class="lv">Lv.${state.lv[key] + 1}/${u.levels.length}</span></div>
            <div class="up-cur">${cur.label} · ${u.info(cur)}</div>
            <div class="up-next">${nx ? `다음: <b>${nx.label}</b> · ${u.info(nx)}` : '더 강화할 수 없어요'}</div>
            <div class="up-cost">${cost}</div>
            <div class="up-btn">${btn}</div>
          </div>`;
      }
      return html;
    }
    // 지도
    html += '<p class="sub">새로운 지역으로 떠날 수 있어요. 한 번 열린 지역은 언제든 오갈 수 있어요.</p>';
    for (const m of MAPS) {
      const here = state.map === m.id;
      const req = state.mapReq(m.id);
      const open = state.canTravel(m.id);
      let reqHtml = '';
      if (m.need && !state.unlocked[m.id]) {
        const pk = Math.min(1, req.picks / m.need.picks), gd = Math.min(1, req.gold / m.need.gold);
        reqHtml = `<div class="req">
          <div class="${pk >= 1 ? 'done' : ''}">⛏ 곡괭이 ${req.picks}/${m.need.picks}개 모으기<div class="rbar"><i style="width:${pk * 100}%"></i></div></div>
          <div class="${gd >= 1 ? 'done' : ''}">💰 ${won(Math.min(req.gold, m.need.gold))} / ${won(m.need.gold)} 가지고 있기<div class="rbar"><i style="width:${gd * 100}%"></i></div></div>
        </div>`;
      }
      const btn = here ? '<button disabled>지금 여기</button>' : `<button class="primary" data-act="travel" data-map="${m.id}" ${open ? '' : 'disabled'}>${open ? '떠나기' : '🔒 잠김'}</button>`;
      html += `<div class="mapcard ${here ? 'here' : ''}"><div class="micon">${m.icon}</div>
        <div><h3>${m.name} <small style="color:var(--muted);font-size:12px">${m.sub}</small></h3><p>${m.desc}</p>${reqHtml}</div>
        <div>${btn}</div></div>`;
    }
    return html;
  }

  shopHtml(state) {
    const total = state.bagValue();
    let html = `<p class="sub">같은 광석을 많이 팔수록 값이 내려가요. 하루가 지나면 회복됩니다.<br>장비 강화에 필요한 광석은 남겨 두세요.</p>`;
    html += `<div class="row shop head"><span>광석</span><span>보유</span><span>오늘 시세</span><span></span></div>`;
    for (const o of ORE_ORDER) {
      const have = state.bag[o] || 0;
      if (!have && !state.found[o]) continue;
      const p = state.price(o);
      const base = ORES[o].price;
      const trend = p > base * 1.03 ? '<span class="up-t">▲</span>' : p < base * 0.97 ? '<span class="down-t">▼</span>' : '<span class="flat-t">–</span>';
      html += `<div class="row shop">
        <span style="color:${ORES[o].color}">${ORES[o].name}${rarTag(ORES[o].rarity)}</span>
        <span>${have}</span>
        <span>${won(p)} ${trend}</span>
        <span class="btns">
          <button data-act="sell" data-ore="${o}" data-n="1" ${have ? '' : 'disabled'}>1개</button>
          <button data-act="sell" data-ore="${o}" data-n="all" ${have ? '' : 'disabled'}>전부</button>
        </span></div>`;
    }
    if (!Object.keys(state.found).length) html += `<p class="sub">아직 캔 광석이 없어요. 뒷산의 광산 입구로 들어가 보세요.</p>`;
    html += `<div class="actions">
      <button class="primary" data-act="sellall" ${total ? '' : 'disabled'}>가방 전부 팔기 (약 ${won(total)})</button>
    </div>
    <p class="sub">곡괭이와 가방은 강화소에서 살 수 있어요.</p>`;
    return html;
  }

  // ---------- 어시장: 어망 팔기 · 낚싯대 · 도감 ----------
  fishHtml(state) {
    const tab = this.tabs.fish;
    let html = this.tabBar('fish', [['net', '🐟 어망'], ['rods', '🎣 낚싯대'], ['book', '📖 도감'], ['go', '🗺 지도']]);
    if (tab === 'net') {
      const rows = [];
      for (const k of FISH_ORDER) {
        const l = state.fish[k];
        if (!l || !l.length) continue;
        const sum = l.reduce((a, size) => a + state.fishPrice(k, size), 0);
        rows.push(`<div class="row shop"><span style="color:${RARITY[FISH[k].rarity].color}">${FISH[k].name}${rarTag(FISH[k].rarity)}</span>
          <span>${l.length}마리</span><span>최대 ${Math.max(...l)}cm</span><span style="text-align:right;color:var(--gold);font-weight:800">${won(sum)}</span></div>`);
      }
      html += rows.length ? `<div class="row shop head"><span>물고기</span><span>마리</span><span>크기</span><span style="text-align:right">값</span></div>${rows.join('')}`
        : '<p class="sub">어망이 비어 있어요. 선창 끝에서 낚싯대를 던져 보세요!</p>';
      html += `<div class="actions"><button class="primary" data-act="sellfish" ${state.fishCount() ? '' : 'disabled'}>전부 팔기 (약 ${won(state.fishValue())})</button></div>
        <p class="sub">클수록 비싸게 팔려요. 같은 물고기를 많이 팔면 값이 조금씩 내려가요.</p>`;
      return html;
    }
    if (tab === 'rods') {
      html += '<p class="sub">좋은 낚싯대일수록 잡는 칸이 넓고, 빨리 끌어올리고, 희귀한 물고기가 잘 물어요.</p><div class="cards">';
      RODS.forEach((r, i) => {
        const owned = i <= state.rod, next = i === state.rod + 1, cur = i === state.rod;
        const btn = cur ? '<button disabled>사용 중</button>' : owned ? '<button disabled>보유</button>'
          : next ? `<button class="primary" data-act="buyrod" ${state.gold >= r.price ? '' : 'disabled'}>구매</button>` : '<button disabled>이전 낚싯대 필요</button>';
        html += `<div class="pcard ${cur ? 'equipped' : owned ? 'owned' : next ? 'next' : 'locked'}">
          <span class="tier">${i + 1}단계</span>
          <canvas width="88" height="88" data-rod="${i}"></canvas>
          <div class="pname">${r.name}</div>
          <div class="pstat">잡는 칸 ${Math.round(r.bar * 100)}% · 릴 ×${r.reel} · 행운 ×${r.luck}</div>
          <div class="price">${owned ? '보유 중' : r.price ? won(r.price) : '기본'}</div>
          ${btn}
        </div>`;
      });
      return html + '</div>';
    }
    if (tab === 'book') {
      const got = FISH_ORDER.filter(k => state.fishLog[k]).length;
      html += `<p class="sub">도감 ${got}/${FISH_ORDER.length}</p><div class="book">`;
      for (const k of FISH_ORDER) {
        const f = FISH[k], log = state.fishLog[k];
        html += `<div class="bk ${log ? '' : 'unknown'}"><canvas width="240" height="132" data-fish="${k}"></canvas>
          <b style="color:${log ? RARITY[f.rarity].color : 'var(--muted)'}">${log ? f.name : '???'}</b>
          ${log ? `${RARITY[f.rarity].name} · ${log.n}마리 · 최대 ${log.best}cm` : RARITY[f.rarity].name}</div>`;
      }
      return html + '</div>';
    }
    html += `<div class="mapcard"><div class="micon">⛏</div><div><h3>${MAPS[0].name}</h3><p>${MAPS[0].desc}</p></div>
      <div><button class="primary" data-act="travel" data-map="0">돌아가기</button></div></div>`;
    return html;
  }

  homeHtml(state, asking = false) {
    const warn = `<div class="sleepwarn${asking ? ' strong' : ''}">
        <b>⚠ 잠을 자면 광산이 초기화돼요</b>
        <span>파 놓은 굴, 설치한 사다리·횃불이 모두 사라지고 광석이 새로 묻혀요.<br>
        골드, 강화, 가방 속 광석, 발견 기록은 그대로 남아요.</span>
      </div>`;
    if (asking) return `${warn}
      <p class="sub" style="text-align:center;font-size:15px;color:var(--ink)">정말 잘까요?</p>
      <div class="actions">
        <button class="dangerbtn" data-act="sleep">잠자기 (광산 초기화)</button>
        <button data-act="sleep-cancel">취소</button>
      </div>`;
    return `<p class="sub">잠을 자면 하루가 지나고 시세가 회복돼요. 진행 상황도 저장됩니다.</p>
      ${warn}
      <div class="stats">
        <div><span>최고 깊이</span><b>${state.maxDepth}m</b></div>
        <div><span>발견한 광석</span><b>${Object.keys(state.found).length}/${ORE_ORDER.length}</b></div>
        <div><span>오늘</span><b>${state.day}일차</b></div>
      </div>
      <div class="actions">
        <button class="primary" data-act="sleep-ask">잠자기 (다음 날)</button>
        <button data-act="save">저장만 하기</button>
      </div>`;
  }
}
