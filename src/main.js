// 딥 코어 — 게임 진입점: 메뉴(로그인), 메인 루프
import * as THREE from 'three';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { B, BLOCKS, ORES, ORE_ORDER, isSolid } from './blocks.js';
import { SURF, idx, strataName, isEdge } from './worldgen.js';
import { WX, WZ, VILLAGE_Z, SPAWN } from './layout.js';
import { makeAtlas, makeLadderTexture, makeCrackTextures, makeLavaTexture } from './textures.js';
import { World } from './world.js';
import { Player } from './player.js';
import { buildVillage } from './village.js';
import { Effects } from './effects.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { GameState, UPG } from './state.js';
import { Storage, checkServer } from './storage.js';
import { makeComposer, Sky, Scenery, Dust } from './graphics.js';
import { ViewModel } from './viewmodel.js';

const REACH = 4.5;
const HAND = { power: 1, speed: 0.45 };

// ---------- 렌더러와 장면 ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
// 설정 (이 브라우저에 저장)
const SETTINGS_KEY = 'deepcore-settings';
const QUALITY = { low: { ratio: 0.75, bloom: false, label: '부드럽게' }, mid: { ratio: 1, bloom: true, label: '균형' }, high: { ratio: 1.25, bloom: true, label: '선명하게' } };
const settings = Object.assign({ sens: 1, fov: 75, vol: 70, quality: 'high' },
  (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; } })());
if (!QUALITY[settings.quality]) settings.quality = 'high';
let MAX_RATIO = Math.min(window.devicePixelRatio, QUALITY[settings.quality].ratio);
let pixelRatio = MAX_RATIO;
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 420);
scene.add(camera);

const SKY = new THREE.Color('#cfe8ff'); // 지평선 색 = 안개 색
const DARK = {
  표토층: new THREE.Color('#07060a'),
  암반층: new THREE.Color('#050608'),
  '수정 동굴': new THREE.Color('#0b0716'),
  열암층: new THREE.Color('#160503'),
};
scene.background = SKY.clone();
scene.fog = new THREE.Fog(SKY.clone(), 60, 300);

const hemi = new THREE.HemisphereLight('#dfefff', '#5a4632', 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff2dc', 2.2);
// 그림자: 마을과 산을 덮는 직교 카메라
sun.target.position.set(WX / 2, SURF, WZ / 2);
sun.position.set(WX / 2 + 0.5 * 70, SURF + 70, WZ / 2 + 0.35 * 70);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 20, far: 170 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
const headlamp = new THREE.SpotLight('#ffe9c4', 5, 14, 0.8, 0.55, 1);
headlamp.position.set(0.15, -0.1, 0);
headlamp.target.position.set(0, 0, -1);
camera.add(headlamp, headlamp.target);
const fillLight = new THREE.PointLight('#ffd9a0', 0.6, 5, 1);
camera.add(fillLight);

// 횃불 빛: 개수가 고정된 조명을 가까운 횃불에 나눠 준다 (셰이더 재컴파일 없음)
const TORCH_LIGHTS = 4;
const torchLights = [];
for (let i = 0; i < TORCH_LIGHTS; i++) {
  const l = new THREE.PointLight('#ffa858', 0, 10, 1.4);
  scene.add(l);
  torchLights.push(l);
}

const atlas = makeAtlas();
const materials = {
  solid: new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true }),
  glow: new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, emissive: 0xffffff, emissiveMap: atlas, emissiveIntensity: 0.5 }),
  lava: (() => { const t = makeLavaTexture(); return new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.3, 1.2, 1.1) }); })(),
  ladder: new THREE.MeshLambertMaterial({ map: makeLadderTexture(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }),
};

const { composer, bloom } = makeComposer(renderer, scene, camera);
const vm = new ViewModel(renderer);
const vmPass = new RenderPass(vm.scene, vm.camera);
vmPass.clear = false;
vmPass.clearDepth = true;
composer.insertPass(vmPass, 1);
const sky = new Sky(scene);
const scenery = new Scenery(scene, materials.solid);
const dust = new Dust(scene);
const village = buildVillage(scene);

// ---------- 게임 상태 ----------
const ui = new UI();
const sound = new Sound();
let state, world, player, effects;
let playing = false, locked = false, panel = null, dead = false, inMenu = true;
let hit = null, nearSpot = null, dive = null, lastStrata = '';
const mining = { key: -1, t: 0, sfx: 0 };
let combo = 0, lastBreak = -10, denyCd = 0, warnCd = 0, saveTimer = 0, clock = 0, hintShown = false;
let sel = 0;
const input = { forward: false, back: false, left: false, right: false, jump: false, down: false };
let mouseDown = false;
const eye = new THREE.Vector3();
const dir = new THREE.Vector3();
const $ = id => document.getElementById(id);

// ---------- 메뉴 배경: 미리보기 월드 + 천천히 도는 카메라 ----------
let preview = new World(scene, materials, 20240601, null, true);
preview.buildAll(null, 13);

function makeEmbers() {
  const box = $('embers');
  for (let i = 0; i < 40; i++) {
    const e = document.createElement('div');
    e.className = 'ember';
    e.style.left = `${Math.random() * 100}%`;
    e.style.setProperty('--dx', `${(Math.random() - 0.5) * 200}px`);
    e.style.animationDuration = `${6 + Math.random() * 10}s`;
    e.style.animationDelay = `${-Math.random() * 14}s`;
    const s = 2 + Math.random() * 3;
    e.style.width = e.style.height = `${s}px`;
    box.appendChild(e);
  }
}
makeEmbers();

// ---------- 로그인 ----------
Storage.init();
let registerMode = false;
function setTab(reg) {
  registerMode = reg;
  $('tab-login').classList.toggle('on', !reg);
  $('tab-register').classList.toggle('on', reg);
  $('pw2-field').classList.toggle('hidden', !reg);
  $('btn-auth').textContent = reg ? '회원가입하고 시작' : '로그인';
  $('in-pw').autocomplete = reg ? 'new-password' : 'current-password';
  $('auth-err').textContent = '';
}
$('tab-login').addEventListener('click', () => setTab(false));
$('tab-register').addEventListener('click', () => setTab(true));

$('login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const user = $('in-user').value.trim(), pw = $('in-pw').value;
  const err = $('auth-err');
  err.textContent = '';
  if (registerMode && pw !== $('in-pw2').value) { err.textContent = '비밀번호가 서로 달라요'; return; }
  $('btn-auth').disabled = true;
  try {
    const r = await Storage.login(user, pw, registerMode);
    $('in-pw').value = $('in-pw2').value = '';
    await showPlayBox(r.moved ? '이 브라우저에 있던 기존 진행 상황을 계정으로 옮겼어요!' : '');
  } catch (ex) {
    err.textContent = ex.message;
  } finally {
    $('btn-auth').disabled = false;
  }
});

let guestMode = false;
$('btn-guest').addEventListener('click', () => { guestMode = true; showPlayBox(); });
$('btn-logout').addEventListener('click', async () => {
  if (Storage.isGuest) { guestMode = false; showAuth(); return; }
  await Storage.logout();
  showAuth();
});

function showAuth() {
  $('auth-form').classList.remove('hidden');
  $('play-box').classList.add('hidden');
  setTimeout(() => $('in-user').focus(), 50);
}

let savedRaw = null;
async function showPlayBox(msg = '') {
  $('auth-form').classList.add('hidden');
  $('play-box').classList.remove('hidden');
  const guest = Storage.isGuest;
  $('who-name').textContent = guest ? '게스트 광부' : Storage.user;
  $('who-sub').textContent = guest ? '이 브라우저에만 저장돼요' : '계정에 자동 저장 중';
  $('avatar').textContent = guest ? '?' : Storage.user[0].toUpperCase();
  $('btn-logout').textContent = guest ? '← 로그인 화면으로' : '로그아웃';
  $('play-err').textContent = msg;
  $('play-err').style.color = msg ? 'var(--good)' : '';
  savedRaw = await Storage.load();
  $('btn-continue').textContent = savedRaw ? '이어하기' : '시작하기';
  $('savecard').classList.toggle('hidden', !savedRaw);
  if (savedRaw) {
    $('sv-day').textContent = `${savedRaw.day || 1}일차`;
    $('sv-gold').textContent = `${(savedRaw.gold || 0).toLocaleString()} G`;
    $('sv-depth').textContent = `${savedRaw.maxDepth || 0}m`;
  }
}

(async () => {
  const ok = await checkServer();
  if (!ok) {
    // 게임 서버 없이 열렸으면 로그인은 막고 게스트만 허용
    $('auth-err').textContent = '계정 서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요. (게스트로는 플레이 가능)';
    $('btn-auth').disabled = true;
    $('tab-login').disabled = $('tab-register').disabled = true;
  }
  if (ok && Storage.token && await Storage.verify()) showPlayBox();
  else showAuth();
  $('fade').style.opacity = 0;
})();

// 저장 파일 내보내기/가져오기: 다른 주소(예: 로컬 → 배포 사이트)로 진행 상황을 옮길 때
$('btn-export').addEventListener('click', () => {
  if (!savedRaw) { $('play-err').style.color = ''; $('play-err').textContent = '내보낼 저장이 없어요'; return; }
  const blob = new Blob([JSON.stringify(savedRaw)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `deepcore-save-${savedRaw.day || 1}일차.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('btn-import').addEventListener('click', () => $('file-import').click());
$('file-import').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let data = null;
  try { data = JSON.parse(await f.text()); } catch { /* 아래에서 처리 */ }
  if (!data || typeof data !== 'object' || typeof data.seed !== 'number' || typeof data.gold !== 'number') {
    $('play-err').style.color = ''; $('play-err').textContent = '딥 코어 저장 파일이 아니에요'; return;
  }
  if (savedRaw && !confirm(`지금 저장(${savedRaw.day || 1}일차, ${(savedRaw.gold || 0).toLocaleString()} G)을 가져온 파일(${data.day || 1}일차, ${data.gold.toLocaleString()} G)로 바꿀까요?`)) return;
  Storage.save(data);
  await Storage.flush();
  await showPlayBox('저장 파일을 가져왔어요!');
});

$('btn-continue').addEventListener('click', () => startGame(!savedRaw));

// ── 설정 창 ──
function applySettings() {
  camera.fov = settings.fov;
  camera.updateProjectionMatrix();
  if (sound.master) sound.master.gain.value = 0.35 * settings.vol / 70;
  const q = QUALITY[settings.quality];
  bloom.enabled = q.bloom;
  MAX_RATIO = Math.min(window.devicePixelRatio, q.ratio);
  if (pixelRatio > MAX_RATIO) { pixelRatio = MAX_RATIO; renderer.setPixelRatio(pixelRatio); composer.setPixelRatio(pixelRatio); }
  $('out-sens').textContent = `${settings.sens.toFixed(2)}×`;
  $('out-fov').textContent = `${settings.fov}°`;
  $('out-vol').textContent = `${settings.vol}%`;
  $('out-quality').textContent = q.label;
  for (const b of $('set-quality').children) b.classList.toggle('on', b.dataset.q === settings.quality);
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 무시 */ }
}
let settingsFromGame = false;
function openSettings(fromGame) {
  settingsFromGame = fromGame;
  $('set-sens').value = settings.sens; $('set-fov').value = settings.fov; $('set-vol').value = settings.vol;
  // 게임 중이거나 저장이 없으면 '다시 시작'은 숨김 (메인 메뉴에서만)
  $('set-danger').classList.toggle('hidden', fromGame || !savedRaw);
  applySettings();
  $('settings').classList.remove('hidden');
}
function closeSettings() {
  $('settings').classList.add('hidden');
  if (settingsFromGame) $('overlay-pause').classList.remove('hidden');
}
$('btn-settings').addEventListener('click', () => openSettings(false));
$('btn-pause-settings').addEventListener('click', e => { e.stopPropagation(); $('overlay-pause').classList.add('hidden'); openSettings(true); });
$('btn-settings-close').addEventListener('click', closeSettings);
$('settings').addEventListener('click', e => { if (e.target.id === 'settings') closeSettings(); });
for (const [id, key] of [['set-sens', 'sens'], ['set-fov', 'fov'], ['set-vol', 'vol']])
  $(id).addEventListener('input', e => { settings[key] = +e.target.value; applySettings(); });
$('set-quality').addEventListener('click', e => { const q = e.target.dataset && e.target.dataset.q; if (q) { settings.quality = q; applySettings(); } });
$('btn-new').addEventListener('click', () => {
  if (savedRaw && !confirm(`정말 처음부터 다시 시작할까요?\n${savedRaw.day || 1}일차, ${(savedRaw.gold || 0).toLocaleString()} G 진행이 지워져요.`)) return;
  $('settings').classList.add('hidden');
  startGame(true);
});
applySettings();
$('overlay-pause').addEventListener('click', lock);
$('btn-respawn').addEventListener('click', respawnAfterDeath);
$('btn-tomenu').addEventListener('click', async e => {
  e.stopPropagation();
  if (state && world && !dead) state.save(world);
  await Storage.flush();
  location.reload();
});

async function startGame(fresh) {
  sound.init();
  applySettings();
  $('menu-loading').classList.remove('hidden');
  $('btn-continue').disabled = $('btn-new').disabled = $('btn-settings').disabled = true;
  await new Promise(r => setTimeout(r, 30));

  let saved = null, remade = false;
  if (fresh) { Storage.clear(); state = new GameState(Math.floor(Math.random() * 1e9)); }
  else {
    const r = GameState.fromSave(savedRaw || await Storage.load());
    if (r) { state = r.state; saved = r.world; remade = r.remade; }
    else state = new GameState(Math.floor(Math.random() * 1e9));
  }

  preview.dispose();
  preview = null;
  world = new World(scene, materials, state.seed, saved);
  world.buildAll();
  player = new Player(world);
  effects = new Effects(scene, makeCrackTextures());
  respawn();
  state.save(world);

  playing = true;
  inMenu = false;
  $('menu').classList.add('hidden');
  ui.show('hud', true);
  lock();
  if (remade) ui.toast('마을 뒤에 산이 생겨 지형을 새로 만들었어요. 골드·강화·광석은 그대로예요!', 'gold', 6000);
  else ui.toast(!fresh && saved ? `${state.day}일차, 다시 광산으로!` : '할아버지의 산골 마을에 도착했다. 광산 입구는 뒷산 절벽에 있다.', 'info', 4500);
  if (fresh) setTimeout(() => ui.toast('1~0 키로 아이템을 고르고, 사다리·횃불은 들고 우클릭으로 설치해요', 'info', 5000), 2000);
}

function respawn() {
  player.spawn(SPAWN.x, SURF, SPAWN.z, SPAWN.yaw);
  state.health = 100;
  state.oxygen = state.cur('oxygen').sec;
  dive = null;
}

// ---------- 입력 ----------
function lock() {
  if (!playing || panel || dead) return;
  const p = canvas.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
}

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (!locked) { mouseDown = false; for (const k in input) input[k] = false; }
  const paused = playing && !locked && !panel && !dead;
  if (paused && state && world) {
    state.save(world);
    $('pause-save').textContent = Storage.isGuest ? '이 브라우저에 저장됨' : `${Storage.user} 계정에 저장됨`;
  }
  ui.show('overlay-pause', paused);
});
canvas.addEventListener('click', () => { if (!locked) lock(); });

document.addEventListener('mousemove', e => { if (locked) player.look(e.movementX * settings.sens, e.movementY * settings.sens); });
document.addEventListener('mousedown', e => {
  if (!locked) return;
  if (e.button === 0) mouseDown = true;
  if (e.button === 2) useItem();
});
document.addEventListener('mouseup', e => { if (e.button === 0) mouseDown = false; });
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('wheel', e => {
  if (!locked) return;
  sel = (sel + (e.deltaY > 0 ? 1 : -1) + 10) % 10;
}, { passive: true });

const KEYS = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'jump', ShiftLeft: 'down', ShiftRight: 'down', KeyC: 'down',
};
document.addEventListener('keydown', e => {
  if (!playing) return;
  if (e.code === 'KeyE' && !e.repeat) {
    if (panel) closePanel();
    else if (locked && nearSpot) openPanel(nearSpot.id);
    return;
  }
  if (e.code === 'Escape' && panel) { closePanel(); return; }
  const m = /^Digit(\d)$/.exec(e.code);
  if (m && locked) { sel = (Number(m[1]) + 9) % 10; return; }
  if (KEYS[e.code] && locked) { input[KEYS[e.code]] = true; e.preventDefault(); }
});
document.addEventListener('keyup', e => { if (KEYS[e.code]) input[KEYS[e.code]] = false; });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  vm.resize(camera.aspect);
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
window.addEventListener('beforeunload', () => { if (playing && !dead) { state.save(world); Storage.flush(); } });

// ---------- 핫바 ----------
function slots() {
  const tool = state.cur('tool');
  const out = [
    { type: 'tool', tier: state.lv.tool, name: tool.label },
    { type: 'ladder', name: '사다리', count: Infinity },
    { type: 'torch', name: '횃불', count: Infinity },
  ];
  for (const o of ORE_ORDER) {
    const n = state.bag[o] || 0;
    out.push(n || state.found[o] ? { type: 'ore', ore: o, color: ORES[o].color, name: `${ORES[o].name} ×${n}`, count: n, empty: !n } : null);
  }
  out.push(null);
  return out;
}

function heldTool() { return sel === 0 ? state.cur('tool') : HAND; }

// ---------- 시설 패널 ----------
function openPanel(id) {
  panel = id;
  mouseDown = false;
  for (const k in input) input[k] = false;
  document.exitPointerLock();
  ui.openPanel(id, state, { action: onPanelAction, close: closePanel });
}

// 잠자기: 하루가 지나고 광산(지형·광석·사다리·횃불)을 새로 만든다. 골드·강화·가방은 유지.
let sleeping = false;
async function sleepAndReset() {
  if (sleeping) return;
  sleeping = true;
  const fade = $('fade');
  fade.style.transition = 'opacity 0.6s';
  fade.style.opacity = 1;
  await new Promise(r => setTimeout(r, 650));
  state.sleep();
  state.seed = Math.floor(Math.random() * 1e9);
  world.dispose();
  world = new World(scene, materials, state.seed, null);
  world.buildAll();
  player.world = world;
  hit = null; mining.key = -1; mining.t = 0;
  effects.target(null);
  respawn();
  World.shadowDirty = true;
  state.save(world);
  await new Promise(r => setTimeout(r, 250));
  fade.style.transition = 'opacity 1.2s';
  fade.style.opacity = 0;
  sound.discover();
  ui.toast(`${state.day}일차 아침. 광산이 새로 정비되고 시세가 새로 정해졌어요. (저장됨)`, 'good', 4500);
  sleeping = false;
}

function closePanel() {
  panel = null;
  ui.closePanel();
  lock();
}

function onPanelAction(d) {
  if (d.act === 'upgrade') {
    if (state.upgrade(d.key)) {
      sound.upgrade();
      ui.toast(`${state.cur(d.key).label} 강화 완료!`, 'gold');
    } else sound.deny();
  } else if (d.act === 'sell') {
    const r = state.sell(d.ore, d.n === 'all' ? Infinity : 1);
    if (r.count) { sound.coin(r.count); ui.toast(`${ORES[d.ore].name} ${r.count}개 판매 +${r.earned} G`, 'good', 1800); }
  } else if (d.act === 'sellall') {
    let sum = 0, n = 0;
    for (const o of Object.keys(state.bag)) { const r = state.sell(o); sum += r.earned; n += r.count; }
    sound.coin(n);
    ui.toast(`광석 ${n}개 판매 +${sum.toLocaleString()} G`, 'good');
  } else if (d.act === 'sleep-ask' || d.act === 'sleep-cancel') {
    ui.panelBody.innerHTML = ui.homeHtml(state, d.act === 'sleep-ask');
    return;
  } else if (d.act === 'sleep') {
    closePanel();
    sleepAndReset();
    return;
  } else if (d.act === 'save') {
    ui.toast(state.save(world) ? (Storage.isGuest ? '이 브라우저에 저장했어요' : '계정에 저장했어요') : '저장에 실패했어요', 'info', 1500);
  }
  state.save(world);
  ui.render(state);
}

// ---------- 채굴 ----------
function aim() {
  player.eyePos(eye);
  const cp = Math.cos(player.pitch);
  dir.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
  hit = world.raycast(eye, dir, REACH);
  effects.target(hit);
}

function deny(msg) {
  if (denyCd > 0) return;
  ui.toast(msg, 'bad', 2200);
  sound.deny();
  denyCd = 1.4;
}

function updateMining(dt) {
  if (!mouseDown || !hit) { mining.key = -1; mining.t = 0; effects.progress(null, 0); return; }
  const key = idx(hit.x, hit.y, hit.z);
  if (key !== mining.key) { mining.key = key; mining.t = 0; mining.sfx = 0; }
  const def = BLOCKS[hit.id];
  const tool = heldTool();

  if (isEdge(hit.x, hit.z) && hit.id !== B.LADDER && hit.id !== B.TORCH) { deny('여기는 지도 끝이라 캘 수 없어요'); return; }
  if (def.hardness > tool.power) {
    deny(def.hardness === Infinity
      ? `${def.name}은(는) 캘 수 없어요`
      : sel !== 0 ? `맨손으로는 무리예요 — 1번 칸의 곡괭이를 드세요`
        : `${def.name}: 채굴력 ${def.hardness} 필요 (지금 ${tool.power}) — 강화장에서 도구를 강화하세요`);
    return;
  }
  if (def.drop && state.bagFull()) { deny('가방이 가득 찼어요! 마을로 올라가 판매하세요'); return; }
  if (sel !== 0 && !hintShown && def.hardness > 0) { hintShown = true; ui.toast('맨손은 느려요. 1번 칸 곡괭이를 들면 훨씬 빨라요', 'info', 2600); }

  const boosted = clock - lastBreak < 1.2 ? 1 + combo : 1;
  mining.t += dt * tool.speed * boosted / def.time;
  mining.sfx -= dt;
  if (mining.sfx <= 0) {
    mining.sfx = 0.16;
    sound.hit(def.hardness);
    const n = hit.normal;
    effects.burst(hit.x + 0.5 + n[0] * 0.55, hit.y + 0.5 + n[1] * 0.55, hit.z + 0.5 + n[2] * 0.55, def.color, 3, 2, 0.25);
    effects.kick(0.012);
  }
  effects.progress(hit, mining.t);
  if (mining.t >= 1) breakBlock(def);
}

function breakBlock(def) {
  const { x, y, z } = hit;
  mining.key = -1; mining.t = 0;
  effects.progress(null, 0);

  if (hit.id === B.LADDER) { world.removeLadder(x, y, z); sound.place(); return; }
  if (hit.id === B.TORCH) { world.removeTorch(x, y, z); sound.place(); return; }

  world.set(x, y, z, B.AIR);
  effects.burst(x + 0.5, y + 0.5, z + 0.5, def.color, 14, 3.5);
  sound.crumble(def.hardness);
  effects.kick(0.045);
  combo = clock - lastBreak < 1.2 ? Math.min(0.3, combo + 0.05) : 0;
  lastBreak = clock;

  // 위에 붙어 있던 횃불은 같이 떨어진다
  if (world.get(x, y + 1, z) === B.TORCH) world.removeTorch(x, y + 1, z);

  if (def.drop) {
    const ore = ORES[def.drop];
    state.bag[def.drop] = (state.bag[def.drop] || 0) + 1;
    sound.pickup(ore.price);
    ui.pickup(`+1 ${ore.name}`, ore.color);
    if (!state.found[def.drop]) {
      state.found[def.drop] = true;
      sound.discover();
      effects.burst(x + 0.5, y + 0.5, z + 0.5, ore.color, 40, 5);
      ui.toast(`처음 발견! ${ore.name} — 오늘 시세 개당 ${state.price(def.drop)} G`, 'gold', 4000);
    }
  }
}

// 우클릭: 든 아이템 쓰기
function useItem() {
  if (sel === 1) placeLadder();
  else if (sel === 2) placeTorch();
}

function placeLadder() {
  aim();
  if (!hit) return;
  let x, y, z, nx, nz;
  if (hit.id === B.LADDER) {
    // 사다리를 보고 우클릭하면 위(또는 아래)로 이어 붙인다
    const l = world.ladderAt(hit.x, hit.y, hit.z);
    if (!l) return;
    const dy = player.pitch > -0.2 ? 1 : -1;
    y = hit.y + dy;
    while (world.get(hit.x, y, hit.z) === B.LADDER) y += dy;
    x = hit.x; z = hit.z; nx = l.nx; nz = l.nz;
  } else {
    const n = hit.normal;
    if (n[1] !== 0) { deny('사다리는 벽에만 붙일 수 있어요'); return; }
    x = hit.x + n[0]; y = hit.y; z = hit.z + n[2]; nx = n[0]; nz = n[2];
  }
  if (world.get(x, y, z) !== B.AIR) { sound.deny(); return; }
  if (!isSolid(world.get(x - nx, y, z - nz)) || world.get(x - nx, y, z - nz) === B.BARRIER) { deny('사다리 뒤에 벽이 있어야 해요'); return; }
  world.addLadder(x, y, z, nx, nz);
  vm.placed();
  sound.place();
}

function placeTorch() {
  aim();
  if (!hit || hit.id === B.LADDER || hit.id === B.TORCH) return;
  const n = hit.normal;
  if (n[1] < 0) { deny('횃불은 천장에 붙일 수 없어요'); return; }
  const x = hit.x + n[0], y = hit.y + n[1], z = hit.z + n[2];
  if (world.get(x, y, z) !== B.AIR) { sound.deny(); return; }
  if (hit.id === B.BARRIER) return;
  world.addTorch(x, y, z, n[0], n[1], n[2]);
  vm.placed();
  sound.place();
}

// ---------- 생존 ----------
function damage(amount, cause) {
  if (dead) return;
  state.health -= amount;
  if (amount >= 3) { ui.flash(); sound.hurt(); }
  if (state.health <= 0) die(cause);
}

function die(cause) {
  dead = true;
  const lost = state.bagCount();
  state.bag = {};
  mouseDown = false;
  document.exitPointerLock();
  $('death-cause').textContent = cause === '산소' ? '산소가 바닥났다…' : cause === '용암' ? '용암에 빠졌다…' : '너무 높은 곳에서 떨어졌다…';
  $('death-loss').textContent = lost ? `가방 속 광석 ${lost}개를 잃었습니다. 골드와 장비는 그대로예요.` : '잃은 광석은 없어요.';
  ui.show('overlay-death', true);
  ui.show('overlay-pause', false);
}

function respawnAfterDeath() {
  dead = false;
  respawn();
  state.save(world);
  ui.show('overlay-death', false);
  lock();
}

function onLanding(speed) {
  const safe = state.cur('suit').safe;
  const safeSpeed = Math.sqrt(2 * 25 * safe);
  if (speed > safeSpeed) {
    damage((speed - safeSpeed) * 4, '낙하');
    effects.kick(0.15);
  }
}

// ---------- 목표 안내 ----------
function goalText(depth) {
  const o2 = state.cur('oxygen').sec;
  if (depth > 2 && state.oxygen < o2 * 0.3) return '산소 부족! 지금 지상으로 올라가세요';
  if (state.bagFull()) return '가방이 가득! 마을 판매대에서 광석을 파세요';
  if (state.maxDepth < 3) return '뒷산 절벽의 광산 입구로 들어가 보자';
  const nx = state.next('tool');
  if (nx) {
    const lack = state.missing(nx.cost);
    return lack.length ? `다음 목표 · ${nx.label}: ${lack.join(', ')} 더 필요` : `${nx.label} 강화 가능! 강화장으로 가세요`;
  }
  return '다음 목표 · 열암층 깊은 곳의 다이아몬드를 찾아라';
}

// ---------- 메인 루프 ----------
function step(dt) {
  const landed = player.update(dt, input);
  if (landed) onLanding(landed);

  const depth = Math.max(0, SURF - player.pos.y);
  const depthM = Math.floor(depth);
  if (depthM > state.maxDepth) state.maxDepth = depthM;
  const strata = strataName(depthM);
  if (strata !== lastStrata) {
    if (lastStrata && depthM > 0) ui.toast(`${strata}에 들어섰다`, 'info', 2200);
    lastStrata = strata;
  }

  // 산소와 체력
  const o2max = state.cur('oxygen').sec;
  if (depth > 2) {
    state.oxygen -= dt;
    if (state.oxygen <= 0) { state.oxygen = 0; damage(10 * dt, '산소'); }
    else if (state.oxygen < o2max * 0.25 && (warnCd -= dt) <= 0) { sound.warn(); warnCd = 1.5; }
  } else {
    state.oxygen = Math.min(o2max, state.oxygen + 60 * dt);
    state.health = Math.min(100, state.health + 15 * dt);
  }

  // 용암
  if (player.forEachCell(player.pos.x, player.pos.y, player.pos.z, (x, y, z) => world.get(x, y, z) === B.LAVA)) {
    damage(45 * dt, '용암');
    if ((warnCd -= dt) <= 0) { ui.toast('앗 뜨거워! 용암에서 빠져나오세요', 'bad', 1200); warnCd = 1; }
  }

  // 하강 기록
  if (depth > 5) {
    if (!dive) dive = { max: 0, bag: state.bagCount() };
    dive.max = Math.max(dive.max, depthM);
  } else if (depth < 0.5 && dive) {
    const got = state.bagCount() - dive.bag;
    ui.toast(`귀환! 최고 깊이 ${dive.max}m · 광석 ${got}개 (약 ${state.bagValue().toLocaleString()} G어치)`, 'good', 4000);
    dive = null;
    state.save(world);
  }

  aim();
  updateMining(dt);

  nearSpot = depth < 1 ? village.spots.find(s => Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < 3.2) || null : null;

  state.tick(dt);
  denyCd -= dt;
  saveTimer += dt;
  if (saveTimer > 20) { saveTimer = 0; state.save(world); }
}

// 가까운 횃불에 조명 배정
function updateTorchLights(time) {
  const cp = camera.position;
  const list = world ? [...world.torches.values()] : [];
  list.sort((a, b) => a.pos.distanceToSquared(cp) - b.pos.distanceToSquared(cp));
  for (let i = 0; i < TORCH_LIGHTS; i++) {
    const l = torchLights[i], t = list[i];
    if (t && t.pos.distanceTo(cp) < 40) { l.position.copy(t.pos); l.intensity = 4.5 * (t.flicker || 1); }
    else l.intensity = 0;
  }
  if (world) world.animate(time);
}

function updateLook(dt) {
  const eyeDepth = SURF - (player.pos.y + player.eye);
  const u = THREE.MathUtils.clamp((eyeDepth - 0.5) / 7, 0, 1);
  const dark = DARK[strataName(Math.max(0, Math.floor(eyeDepth)))];
  applyAtmosphere(u, dark, state.cur('lamp').range);

  player.eyePos(camera.position);
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  effects.update(dt, camera);
  dust.update(dt, camera, THREE.MathUtils.clamp((eyeDepth - 3) / 6, 0, 1), strataName(Math.max(0, Math.floor(eyeDepth))));

  const s = slots();
  const cur = s[sel];
  vm.set(cur && !(cur.type === 'ore' && !cur.count) ? cur : null);
  const moving = (input.forward || input.back || input.left || input.right) && player.onGround;
  vm.update(dt, { mining: mouseDown && !!hit && locked, speed: heldTool().speed, moving, light: 1 - u * 0.8 });
}

function applyAtmosphere(u, dark, lampRange) {
  sun.intensity = 2.2 * (1 - u);
  hemi.intensity = THREE.MathUtils.lerp(1.3, 0.14, u);
  scene.background.lerpColors(SKY, dark, u);
  scene.fog.color.copy(scene.background);
  scene.fog.near = THREE.MathUtils.lerp(60, 2, u);
  scene.fog.far = THREE.MathUtils.lerp(300, lampRange * 2.2, u);
  // 해는 움직이지 않으므로 그림자는 지형이 바뀔 때만 다시 그린다
  if (u < 1 && World.shadowDirty) { renderer.shadowMap.needsUpdate = true; World.shadowDirty = false; }
  bloom.strength = THREE.MathUtils.lerp(0.3, 0.55, u);
  headlamp.distance = lampRange * 1.6;
  headlamp.intensity = THREE.MathUtils.lerp(1, 7, u);
  renderer.toneMappingExposure = THREE.MathUtils.lerp(1.15, 1.35, u);
  materials.glow.emissiveIntensity = 0.45 + Math.sin(clock * 2.2) * 0.12;
  materials.lava.map.offset.set(clock * 0.05, clock * 0.11);
  sky.update(camera, u, dark);
  scenery.update(1 / 60, u);
}

function updateHud() {
  const depth = Math.max(0, Math.floor(SURF - player.pos.y));
  const o2max = state.cur('oxygen').sec;
  const tool = heldTool();
  let target = '';
  if (hit) {
    const def = BLOCKS[hit.id];
    target = def.hardness > tool.power
      ? `${def.name} · ${def.hardness === Infinity ? '캘 수 없음' : `채굴력 ${def.hardness} 필요`}`
      : def.name;
  }
  const danger = Math.max(
    depth > 2 ? THREE.MathUtils.clamp(1 - state.oxygen / (o2max * 0.3), 0, 1) * 0.75 : 0,
    THREE.MathUtils.clamp(1 - state.health / 40, 0, 1) * 0.6,
  );
  const s = slots();
  ui.hotbar(s, sel);
  const cur = s[sel];
  const t = state.cur('tool');
  const names = {
    0: [`${t.label}`, `채굴력 ${t.power} · 속도 ×${t.speed}`],
    1: ['사다리 (무제한)', '우클릭: 벽에 설치'],
    2: ['횃불 (무제한)', '우클릭: 바닥이나 벽에 설치'],
  };
  const [toolName, toolhint] = names[sel] || [cur ? cur.name : '빈 손', '맨손 (채굴력 1)'];
  const above = player.pos.y >= SURF - 0.5;
  ui.hud({
    depth, strata: depth > 0 ? strataName(depth) : above && player.pos.z >= VILLAGE_Z ? '뒷산' : '지상 마을',
    gold: state.gold, day: state.day,
    health: Math.max(0, state.health), oxygen: state.oxygen, oxygenMax: o2max,
    bag: state.bagCount(), cap: state.bagCap(),
    tool: toolName, toolhint,
    target, interact: nearSpot ? `E · ${nearSpot.name}` : '',
    goal: goalText(depth), combo: clock - lastBreak < 1.2 ? combo : 0,
    danger, mining: mining.t,
  });
}

// 메뉴 카메라: 마을 위에서 산과 광산 입구를 천천히 둘러본다
function menuCamera(t) {
  const a = Math.sin(t * 0.06) * 0.5;
  camera.position.set(24 + Math.sin(a) * 20, SURF + 12 + Math.sin(t * 0.09) * 1.5, 2 - Math.cos(a) * 4);
  camera.lookAt(24 + Math.sin(a) * 6, SURF + 4, 24);
  applyAtmosphere(0, DARK.표토층, 13);
  vm.set(null);
}

// 개발용: 주소 끝에 ?debug 를 붙이면 콘솔에서 상태를 만질 수 있다
if (location.search.includes('debug')) {
  window.dc = {
    get state() { return state; }, get player() { return player; }, get world() { return world; },
    get hit() { return hit; }, renderer, scene, composer, bloom, input, start: startGame, openPanel, closePanel, onPanelAction, Storage, vm,
    setLocked(v) { locked = v; }, setMouse(v) { mouseDown = v; }, setSel(v) { sel = v; }, useItem,
    simulate(sec) { for (let t = 0; t < sec; t += 1 / 60) { clock += 1 / 60; step(1 / 60); world.update(); } },
  };
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  village.update(dt);
  if (playing) {
    if (locked && !panel && !dead) step(dt);
    world.update();
    updateLook(dt);
    updateHud();
  } else if (inMenu) {
    menuCamera(clock);
  }
  updateTorchLights(clock);
  // 지상에서는 발밑 깊은 곳을, 지하에서는 안개 너머를 그리지 않는다
  const surface = camera.position.y > SURF - 1;
  if (world) world.cull(camera.position.y, surface ? 40 : Math.min(scene.fog.far, 64) + 16, surface ? 64 : Math.min(scene.fog.far, 64) + 16);
  if (preview) preview.cull(camera.position.y, 40, 64);
  adaptResolution(dt);
  composer.render();
}

// 프레임이 느리면 해상도를 조금씩 낮추고, 여유가 생기면 다시 올린다
let frameAcc = 0, frameN = 0;
function adaptResolution(dt) {
  frameAcc += dt; frameN++;
  if (frameAcc < 1) return;
  const ms = frameAcc / frameN * 1000;
  frameAcc = 0; frameN = 0;
  let next = pixelRatio;
  if (ms > 24 && pixelRatio > 0.55) next = Math.max(0.55, pixelRatio - (ms > 40 ? 0.15 : 0.08));
  else if (ms < 14 && pixelRatio < MAX_RATIO) next = Math.min(MAX_RATIO, pixelRatio + 0.05);
  if (next !== pixelRatio) {
    pixelRatio = next;
    renderer.setPixelRatio(pixelRatio);
    composer.setPixelRatio(pixelRatio);
  }
}
requestAnimationFrame(frame);
