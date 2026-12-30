// HUD와 마을 시설 패널 (DOM)
import { ORES, ORE_ORDER } from './blocks.js';
import { UPG, UPG_ORDER } from './state.js';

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
    const t = item.tier;
    if (t <= 2) {
      // 곡괭이: 대각선 손잡이 + 초승달 머리
      c.strokeStyle = '#3a2210'; c.lineWidth = 11;
      c.beginPath(); c.moveTo(20, 72); c.lineTo(58, 30); c.stroke();
      c.strokeStyle = t === 2 ? '#5a3520' : '#9a6a38'; c.lineWidth = 7;
      c.beginPath(); c.moveTo(20, 72); c.lineTo(58, 30); c.stroke();
      c.strokeStyle = t === 0 ? '#c8b088' : '#3a2a20'; c.lineWidth = 9;
      c.beginPath(); c.moveTo(20, 72); c.lineTo(30, 61); c.stroke();
      const g = c.createLinearGradient(20, 10, 70, 60);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, TOOL_COLORS[t]); g.addColorStop(1, '#3a3d44');
      c.fillStyle = g; c.strokeStyle = '#1e1e22'; c.lineWidth = 3;
      c.beginPath();
      c.moveTo(18, 22); c.quadraticCurveTo(48, 8, 78, 50); c.quadraticCurveTo(56, 26, 62, 30);
      c.quadraticCurveTo(52, 22, 54, 20); c.quadraticCurveTo(40, 14, 18, 22);
      c.closePath(); c.fill(); c.stroke();
      if (t === 2) { c.fillStyle = '#e0b040'; c.beginPath(); c.arc(56, 28, 5, 0, 7); c.fill(); }
    } else if (t <= 4) {
      const body = t === 3 ? '#e0a21a' : '#4a2e2e';
      c.fillStyle = body; c.strokeStyle = '#1e1e22'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(30, 28, 40, 22, 8); c.fill(); c.stroke();
      c.fillStyle = '#2a2c30'; c.beginPath(); c.roundRect(46, 46, 12, 26, 5); c.fill(); c.stroke();
      const g = c.createLinearGradient(8, 30, 30, 48);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, t === 3 ? '#8a939d' : '#c9a040');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(30, 31); c.lineTo(8, 39); c.lineTo(30, 47); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2;
      for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(14 + i * 6, 36 - i); c.lineTo(17 + i * 6, 43 + i); c.stroke(); }
    } else {
      c.fillStyle = '#e8ecf2'; c.strokeStyle = '#1e1e22'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(24, 30, 48, 18, 9); c.fill(); c.stroke();
      c.fillStyle = '#20242c'; c.beginPath(); c.roundRect(48, 44, 12, 26, 5); c.fill(); c.stroke();
      c.shadowColor = '#4af0ff'; c.shadowBlur = 16; c.shadowOffsetY = 0;
      c.fillStyle = '#9ffaff'; c.beginPath(); c.arc(22, 39, 7, 0, 7); c.fill();
      c.fillRect(30, 37, 34, 3);
    }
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
    // 각진 보석/광석 덩어리
    const col = item.color;
    c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 3;
    const P = [[44, 12], [70, 28], [72, 56], [46, 76], [18, 62], [16, 32]];
    c.beginPath(); P.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); c.stroke();
    c.shadowColor = 'transparent';
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.moveTo(44, 12); c.lineTo(70, 28); c.lineTo(46, 38); c.lineTo(16, 32); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.moveTo(46, 38); c.lineTo(72, 56); c.lineTo(46, 76); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(34, 26, 4, 0, 7); c.fill();
  }
}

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
    this.panelBody.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled || !this.handlers) return;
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
      if (key !== e.key) { drawIcon(e.cv, s); e.key = key; }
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
    this.show('panel', false);
  }

  render(state) {
    const kind = this.kind;
    const titles = { upgrade: '강화장', shop: '광석 판매대', home: '집' };
    $('panel-title').textContent = titles[kind];
    $('panel-gold').textContent = `${state.gold.toLocaleString()} G`;
    if (kind === 'upgrade') this.panelBody.innerHTML = this.upgradeHtml(state);
    if (kind === 'shop') this.panelBody.innerHTML = this.shopHtml(state);
    if (kind === 'home') this.panelBody.innerHTML = this.homeHtml(state);
  }

  upgradeHtml(state) {
    let html = `<p class="sub">가방 속 광석: ${bagText(state)}<br>강화에는 골드와 가방 속 광석이 함께 쓰입니다.</p>`;
    for (const key of UPG_ORDER) {
      const u = UPG[key];
      const cur = state.cur(key);
      const nx = state.next(key);
      let cost = '', btn = '<button disabled>최고 단계</button>';
      if (nx) {
        const c = nx.cost;
        const parts = [`<span class="${state.gold >= c.gold ? 'ok' : 'lack'}">${c.gold.toLocaleString()} G</span>`];
        for (const [o, n] of Object.entries(c.ore || {})) {
          const have = state.bag[o] || 0;
          parts.push(`<span class="${have >= n ? 'ok' : 'lack'}">${ORES[o].name} ${n} <small>(보유 ${have})</small></span>`);
        }
        cost = parts.join(' + ');
        const can = state.missing(c).length === 0;
        btn = `<button class="primary" data-act="upgrade" data-key="${key}" ${can ? '' : 'disabled'}>강화</button>`;
      }
      html += `
        <div class="row up">
          <div class="up-head"><b>${u.name}</b> <span class="lv">Lv.${state.lv[key] + 1}/${u.levels.length}</span></div>
          <div class="up-cur">${cur.label} · ${u.info(cur)}</div>
          <div class="up-next">${nx ? `다음: <b>${nx.label}</b> · ${u.info(nx)}` : '더 강화할 수 없어요'}</div>
          <div class="up-cost">${cost}</div>
          <div class="up-btn">${btn}</div>
        </div>`;
    }
    return html;
  }

  shopHtml(state) {
    const total = state.bagValue();
    let html = `<p class="sub">같은 광석을 많이 팔수록 값이 내려가요. 하루가 지나면 회복됩니다.<br>강화에 필요한 광석은 남겨 두세요.</p>`;
    html += `<div class="row shop head"><span>광석</span><span>보유</span><span>오늘 시세</span><span></span></div>`;
    for (const o of ORE_ORDER) {
      const have = state.bag[o] || 0;
      if (!have && !state.found[o]) continue;
      const p = state.price(o);
      const base = ORES[o].price;
      const trend = p > base * 1.03 ? '<span class="up-t">▲</span>' : p < base * 0.97 ? '<span class="down-t">▼</span>' : '<span class="flat-t">–</span>';
      html += `<div class="row shop">
        <span style="color:${ORES[o].color}">${ORES[o].name}</span>
        <span>${have}</span>
        <span>${p} G ${trend}</span>
        <span class="btns">
          <button data-act="sell" data-ore="${o}" data-n="1" ${have ? '' : 'disabled'}>1개</button>
          <button data-act="sell" data-ore="${o}" data-n="all" ${have ? '' : 'disabled'}>전부</button>
        </span></div>`;
    }
    if (!Object.keys(state.found).length) html += `<p class="sub">아직 캔 광석이 없어요. 뒷산의 광산 입구로 들어가 보세요.</p>`;
    html += `<div class="actions">
      <button class="primary" data-act="sellall" ${total ? '' : 'disabled'}>가방 전부 팔기 (약 ${total.toLocaleString()} G)</button>
    </div>
    <p class="sub">사다리와 횃불은 무제한이에요. 핫바 2·3번 칸을 들고 우클릭하세요.</p>`;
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
