// 딥 코어 — 게임 진입점: 메뉴(로그인), 메인 루프
import * as THREE from 'three';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { B, BLOCKS, ORES, ORE_ORDER, RARITY, ORE_OF, isSolid, isOpaque } from './blocks.js';
import { SURF, idx, strataName, isEdge } from './worldgen.js';
import { WX, WZ, VILLAGE_Z, SPAWN } from './layout.js';
import { makeAtlas, makeLadderTexture, makeCrackTextures, makeLavaTexture } from './textures.js';
import { World } from './world.js';
import { Player } from './player.js';
import { buildVillage } from './village.js';
import { Effects } from './effects.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { GameState } from './state.js';
import { PICKS, BAGS } from './items.js';
import { MAPS } from './maps.js';
import { RODS } from './fish.js';
import { Fishing } from './fishing.js';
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
const mainPass = composer.passes[0]; // 장면을 그리는 패스 (낚시터로 가면 장면을 바꿔 낀다)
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

// 서버가 꺼져 있을 때만: 이 브라우저에만 저장하는 오프라인 플레이
let offlineMode = false;
$('btn-offline').addEventListener('click', () => { offlineMode = true; showPlayBox(); });
$('btn-logout').addEventListener('click', async () => {
  if (Storage.isGuest) { offlineMode = false; showAuth(); return; }
  await Storage.logout();
  showAuth();
});

// 로그인 창: 키자마자 뜬다 (로그인해야 플레이 가능)
function showAuth() {
  $('login-modal').classList.remove('hidden');
  $('play-box').classList.add('hidden');
  setTimeout(() => $('in-user').focus(), 50);
}

let savedRaw = null;
async function showPlayBox(msg = '') {
  $('login-modal').classList.add('hidden');
  $('play-box').classList.remove('hidden');
  const guest = Storage.isGuest;
  $('who-name').textContent = guest ? '오프라인 광부' : Storage.user;
  $('who-sub').textContent = guest ? '이 브라우저에만 저장돼요 (순위 제외)' : '계정에 자동 저장 중';
  $('avatar').textContent = guest ? '?' : Storage.user[0].toUpperCase();
  $('btn-logout').textContent = guest ? '로그인' : '로그아웃';
  $('play-err').textContent = msg;
  $('play-err').style.color = msg ? 'var(--good)' : '';
  $('btn-continue').disabled = true;
  $('btn-continue').textContent = '불러오는 중…';
  savedRaw = await Storage.load();
  $('btn-continue').disabled = false;
  $('btn-continue').textContent = savedRaw ? '▶ 이어하기' : '▶ 시작하기';
  $('savecard').classList.toggle('hidden', !savedRaw);
  if (savedRaw) {
    const pick = Number.isFinite(savedRaw.pick) ? savedRaw.pick : (savedRaw.lv && savedRaw.lv.tool) || 0;
    $('sv-gold').textContent = `${(savedRaw.gold || 0).toLocaleString()} G`;
    $('sv-depth').textContent = `${savedRaw.maxDepth || 0}m`;
    $('sv-pick').textContent = `${Math.min(pick, PICKS.length - 1) + 1}/${PICKS.length}`;
    $('sv-sync').textContent = savedRaw.savedAt ? `${timeAgo(savedRaw.savedAt)} 저장` : '';
  }
  loadRanks();
}

function timeAgo(t) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86400)}일 전`;
}

// ---------- 순위 ----------
let ranks = null, rankTab = 'gold';
async function loadRanks() {
  try { ranks = await Storage.leaderboard(); } catch { ranks = null; }
  drawRanks();
}
function drawRanks() {
  const list = $('rank-list');
  for (const b of $('rank-tabs').children) b.classList.toggle('on', b.dataset.r === rankTab);
  if (!ranks) { list.innerHTML = '<li class="rk-empty">순위를 불러올 수 없어요</li>'; return; }
  const rows = ranks[rankTab] || [];
  if (!rows.length) { list.innerHTML = '<li class="rk-empty">아직 기록이 없어요. 첫 번째가 되어 보세요!</li>'; return; }
  const medal = ['🥇', '🥈', '🥉'];
  list.innerHTML = rows.map((r, i) => {
    const v = rankTab === 'gold' ? `${r.value.toLocaleString()} G` : `${r.value.toLocaleString()} m`;
    const me = r.user === Storage.user ? ' me' : '';
    const top = i < 3 ? ` top${i + 1}` : '';
    const name = String(r.user).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    return `<li class="${top}${me}"><span class="rk-n">${medal[i] || i + 1}</span><span class="rk-u">${name}</span><span class="rk-v">${v}</span></li>`;
  }).join('');
}
$('rank-tabs').addEventListener('click', e => { const r = e.target.dataset && e.target.dataset.r; if (r) { rankTab = r; drawRanks(); } });
setInterval(() => { if (inMenu && !$('play-box').classList.contains('hidden')) loadRanks(); }, 30000);

(async () => {
  const ok = await checkServer();
  if (!ok) {
    $('auth-err').textContent = '계정 서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.';
    $('btn-auth').disabled = true;
    $('tab-login').disabled = $('tab-register').disabled = true;
    $('btn-offline').classList.remove('hidden');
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

$('btn-continue').addEventListener('click', () => startGame(false));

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
  // 게임 중이거나 저장이 없으면 '다시 시작'·저장 파일은 숨김 (메인 메뉴에서만)
  $('set-danger').classList.toggle('hidden', fromGame || !savedRaw);
  $('set-files').classList.toggle('hidden', fromGame);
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
$('btn-resume').addEventListener('click', e => { e.stopPropagation(); lock(); });
$('btn-respawn').addEventListener('click', respawnAfterDeath);
$('btn-tomenu').addEventListener('click', async e => {
  e.stopPropagation();
  if (state && world && !dead) state.save(world);
  await Storage.flush();
  location.reload();
});

async function startGame(fresh) {
  if (Storage.isGuest && !offlineMode) { showAuth(); return; }
  sound.init();
  applySettings();
  $('menu-loading').classList.remove('hidden');
  $('btn-continue').disabled = $('btn-new').disabled = $('btn-settings').disabled = true;
  await new Promise(r => setTimeout(r, 30));

  let saved = null, remade = false;
  const wipe = fresh; // '다시 시작'을 직접 눌렀을 때만 저장을 지운다
  const raw = fresh ? null : (savedRaw || await Storage.load());
  if (!fresh && !raw) fresh = true; // 저장이 정말 없을 때만 처음부터 (지울 것도 없음)
  if (fresh) { if (wipe) Storage.clear(); state = new GameState(Math.floor(Math.random() * 1e9)); }
  else {
    const r = GameState.fromSave(raw);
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

  fishing = new Fishing(camera, vm, sound, ui);
  fishing.onCatch = onCatch;
  Storage.onSync = ok => showSaved(ok);

  playing = true;
  inMenu = false;
  $('menu').classList.add('hidden');
  ui.show('hud', true);
  if (state.map === 1) setMode('fish');
  lock();
  if (remade) ui.toast('광산이 더 넓어져서 지형을 새로 만들었어요. 골드·곡괭이·광석은 그대로예요!', 'gold', 6000);
  else if (state.map !== 1) ui.toast(!fresh && saved ? `${state.day}일차, 다시 광산으로!` : '할아버지의 산골 마을에 도착했다. 광산 입구는 뒷산 절벽에 있다.', 'info', 4500);
  if (fresh) setTimeout(() => ui.toast('1~0 키로 아이템을 고르고, 사다리·횃불은 들고 우클릭으로 설치해요', 'info', 5000), 2000);
}

// ---------- 지역 이동 ----------
let mode = 'mine';          // 'mine' 광산 마을, 'fish' 낚시터
let fishing = null;
function setMode(m) {
  mode = m;
  state.map = m === 'fish' ? 1 : 0;
  if (m === 'fish') state.unlocked[1] = true;
  mainPass.scene = m === 'fish' ? fishing.scene : scene;
  $('hud').classList.toggle('fishmode', m === 'fish');
  mouseDown = false;
  for (const k in input) input[k] = false;
  hit = null; mining.key = -1; mining.t = 0;
  if (effects) { effects.target(null); effects.progress(null, 0); }
  wallHit = null; hitBad = false; ui.cls('crosshair', 'no', false); ui.cls('target', 'no', false);
  if (m === 'fish') fishing.enter(state);
  else { fishing.exit(); respawn(); }
}

async function travel(id) {
  if (!state.canTravel(id) || (id === 1) === (mode === 'fish')) return;
  closePanel();
  const fade = $('fade');
  fade.style.transition = 'opacity 0.5s';
  fade.style.opacity = 1;
  await new Promise(r => setTimeout(r, 550));
  setMode(id === 1 ? 'fish' : 'mine');
  autosave();
  fade.style.transition = 'opacity 1.2s';
  fade.style.opacity = 0;
  sound.discover();
  ui.toast(id === 1 ? '달빛 호수에 도착했다. 선창 끝에서 낚싯대를 던져 보자!' : '광산 마을로 돌아왔다.', 'gold', 4000);
}

// ---------- 자동 저장 ----------
let savedFlash = 0;
function autosave() {
  if (!state || dead) return;
  state.save(world);
  if (Storage.isGuest) showSaved(true);   // 계정이면 서버에 올라간 뒤 표시된다
}
function showSaved(ok) {
  const el = $('autosave');
  el.textContent = ok ? '💾 자동 저장됨' : '⚠ 저장 재시도 중…';
  el.classList.toggle('fail', !ok);
  el.classList.add('on');
  clearTimeout(savedFlash);
  savedFlash = setTimeout(() => el.classList.remove('on'), 1800);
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
  if (!locked && fishing) fishing.release();
  const paused = playing && !locked && !panel && !dead && $('settings').classList.contains('hidden');
  if (paused && state && world) {
    state.save(world);
    $('pause-save').textContent = Storage.isGuest ? '💾 이 브라우저에 저장됨' : `💾 ${Storage.user} 계정에 자동 저장됨`;
  }
  ui.show('overlay-pause', paused);
});
// 일시정지 중에는 화면 클릭으로 바로 돌아가지 않는다 (재개 버튼으로만)
canvas.addEventListener('click', () => { if (!locked && $('overlay-pause').classList.contains('hidden') && !panel && !dead) lock(); });

document.addEventListener('mousemove', e => {
  if (!locked) return;
  if (mode === 'fish') fishing.look(e.movementX * settings.sens, e.movementY * settings.sens);
  else player.look(e.movementX * settings.sens, e.movementY * settings.sens);
});
document.addEventListener('mousedown', e => {
  if (!locked) return;
  if (mode === 'fish') {
    if (e.button === 0) fishing.down();
    if (e.button === 2) fishing.cancel();
    return;
  }
  if (e.button === 0) mouseDown = true;
  if (e.button === 2) useItem();
});
document.addEventListener('mouseup', e => {
  if (e.button !== 0) return;
  mouseDown = false;
  if (mode === 'fish' && fishing) fishing.up();
});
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
    else if (locked && mode === 'fish') {
      if (fishing.cardOpen && fishing.phase === 'idle') { fishing.closeCard(); openPanel('fish'); }
      else if (fishing.busy()) ui.toast('낚시 중에는 어시장에 갈 수 없어요 (우클릭: 찌 거두기)', 'bad', 1600);
      else openPanel('fish');
    } else if (locked && nearSpot) openPanel(nearSpot.id);
    return;
  }
  if (e.code === 'Escape' && panel) { closePanel(); return; }
  const m = /^Digit(\d)$/.exec(e.code);
  if (m && locked) { sel = (Number(m[1]) + 9) % 10; return; }
  if (mode === 'fish') return;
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
  const tool = state.tool();
  const out = [
    { type: 'tool', tier: state.equip, name: tool.name },
    { type: 'ladder', name: '사다리', count: Infinity },
    { type: 'torch', name: '횃불', count: Infinity },
  ];
  // 가방 속 광석: 비싼 것부터 7칸
  const ores = ORE_ORDER.filter(o => state.bag[o]).reverse().slice(0, 7);
  for (const o of ores) {
    const n = state.bag[o];
    out.push({ type: 'ore', ore: o, color: ORES[o].color, name: `${ORES[o].name} ×${n} · ${RARITY[ORES[o].rarity].name}`, count: n, rarity: ORES[o].rarity });
  }
  while (out.length < 10) out.push(null);
  return out;
}

function heldTool() { return sel === 0 ? state.tool() : HAND; }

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
  if (d.act === 'buypick') {
    const p = state.nextPick();
    if (p && state.buyPick()) {
      sound.upgrade();
      ui.toast(`${p.name} 구매! 바로 장착했어요`, 'gold', 3000);
      if (state.allPicks()) ui.toast('곡괭이를 모두 모았다! 지도 탭을 확인해 보세요', 'gold', 5000);
    } else sound.deny();
  } else if (d.act === 'equip') {
    state.equip = Math.min(+d.i, state.pick);
    sel = 0;
    sound.place();
  } else if (d.act === 'buybag') {
    const b = state.nextBag();
    if (b && state.buyBag()) { sound.upgrade(); ui.toast(`${b.name} 구매! 이제 ${b.cap}칸`, 'gold'); } else sound.deny();
  } else if (d.act === 'travel') {
    travel(+d.map);
    return;
  } else if (d.act === 'sellfish') {
    const r = state.sellFish();
    if (r.count) { sound.coin(Math.min(30, r.count * 3)); ui.toast(`물고기 ${r.count}마리 판매 +${r.earned.toLocaleString()} G`, 'gold'); }
  } else if (d.act === 'buyrod') {
    const r = state.nextRod();
    if (r && state.buyRod()) { sound.upgrade(); ui.toast(`${r.name} 구매!`, 'gold'); vm.set({ type: 'rod', tier: state.rod }); } else sound.deny();
  } else if (d.act === 'upgrade') {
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
  // 보이지 않는 벽(맵 밖 땅·건물)이 더 가까우면 그건 캘 수 없는 곳
  const wall = world.raycast(eye, dir, REACH, true);
  wallHit = wall && wall.id === B.BARRIER && (!hit || wall.dist < hit.dist) ? wall : null;
  if (wallHit) hit = null;
  const tool = heldTool();
  // 사다리·횃불을 들고 있을 땐 캐는 게 아니라 설치하는 것이므로 빨간 표시를 하지 않는다
  hitBad = !!wallHit || (sel !== 1 && sel !== 2 && !!hit && hit.id !== B.LADDER && hit.id !== B.TORCH && (BLOCKS[hit.id].hardness > tool.power || isEdge(hit.x, hit.z)));
  effects.target(hit, hitBad);
}
let wallHit = null, hitBad = false;
function wallName(w) {
  return w.x < 0 || w.z < 0 || w.x >= WX || w.z >= WZ ? '맵 밖 땅' : '건물';
}

function deny(msg) {
  if (denyCd > 0) return;
  ui.toast(msg, 'bad', 2200);
  sound.deny();
  denyCd = 1.4;
}

function updateMining(dt) {
  if (mouseDown && wallHit) deny(`${wallName(wallHit)}은(는) 캘 수 없어요`);
  if (!mouseDown || !hit) { mining.key = -1; mining.t = 0; effects.progress(null, 0); return; }
  const key = idx(hit.x, hit.y, hit.z);
  if (key !== mining.key) { mining.key = key; mining.t = 0; mining.sfx = 0; }
  const def = BLOCKS[hit.id];
  const tool = heldTool();

  if (isEdge(hit.x, hit.z) && hit.id !== B.LADDER && hit.id !== B.TORCH) { deny('여기는 지도 끝이라 캘 수 없어요'); return; }
  if (def.hardness > tool.power) {
    const need = PICKS.find(p => p.power >= def.hardness);
    deny(def.hardness === Infinity
      ? `${def.name}은(는) 캘 수 없어요`
      : sel !== 0 ? `맨손으로는 무리예요 — 1번 칸의 곡괭이를 드세요`
        : `${def.name}: 채굴력 ${def.hardness} 필요 (지금 ${tool.power})${need ? ` — 강화소에서 ${need.name} 이상을 사세요` : ''}`);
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
    const first = !state.found[def.drop];
    state.found[def.drop] = true;
    if (ore.rarity >= 2) {
      // 희귀 광석: 빛기둥 + 화면 번쩍 + 큰 글씨
      effects.celebrate(x + 0.5, y + 0.5, z + 0.5, ore.color, ore.rarity);
      effects.kick(0.04 + ore.rarity * 0.025);
      sound.rare(ore.rarity);
      rareBanner(ore, first);
      if (ore.rarity >= 3) Storage.announce(def.drop); // 서버 전체에 소식
    } else if (first) {
      sound.discover();
      effects.burst(x + 0.5, y + 0.5, z + 0.5, ore.color, 40, 5);
    }
    if (first) ui.toast(`처음 발견! ${ore.name} — 오늘 시세 개당 ${state.price(def.drop).toLocaleString()} G`, 'gold', 4000);
  }
}

let bannerT = 0;
function rareBanner(ore, first) {
  const r = RARITY[ore.rarity];
  const el = $('rarebanner');
  el.style.setProperty('--rc', ore.rarity === 5 ? '#ff7ad0' : r.color);
  el.className = `on r${ore.rarity}`;
  el.querySelector('.rb-rar').textContent = `★ ${r.name} ★`;
  el.querySelector('.rb-name').textContent = ore.name;
  el.querySelector('.rb-sub').textContent = `${first ? '처음 발견! · ' : ''}개당 약 ${state.price(ORE_ORDER.find(o => ORES[o] === ore)).toLocaleString()} G`;
  clearTimeout(bannerT);
  bannerT = setTimeout(() => el.classList.remove('on'), 1500 + ore.rarity * 400);
  if (ore.rarity >= 3) {
    const f = $('rareflash');
    f.style.background = ore.rarity === 5
      ? 'radial-gradient(circle, rgba(255,255,255,0.9), rgba(255,120,220,0.5) 40%, rgba(120,160,255,0.3))'
      : `radial-gradient(circle, rgba(255,255,255,0.6), ${r.color}88 50%, transparent)`;
    f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  }
}

// 근처 노출된 희귀 광석이 반짝인다: 주변을 0.4초마다 훑어 목록을 만들고, 매 프레임 그 목록에서 반짝임을 뿌린다
let rareList = [], scanT = 0, nearRareT = 0, nearRareBest = 0;
const SPARKLE_R = 10;
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function scanRare() {
  rareList = [];
  const px = Math.floor(player.pos.x), py = Math.floor(player.pos.y + 1), pz = Math.floor(player.pos.z);
  for (let y = py - SPARKLE_R; y <= py + SPARKLE_R; y++)
    for (let z = pz - SPARKLE_R; z <= pz + SPARKLE_R; z++)
      for (let x = px - SPARKLE_R; x <= px + SPARKLE_R; x++) {
        const key = ORE_OF[world.get(x, y, z)];
        if (!key || ORES[key].rarity < 2) continue;
        const faces = FACES.filter(f => !isOpaque(world.get(x + f[0], y + f[1], z + f[2])));
        if (faces.length) rareList.push({ x, y, z, ore: ORES[key], faces });
      }
}
function updateGlints(dt) {
  if ((scanT -= dt) <= 0) { scanT = 0.4; scanRare(); }
  let best = null;
  for (const r of rareList) {
    const ore = r.ore;
    if (!best || ore.rarity > best.rarity) best = ore;
    const rate = ore.rarity === 5 ? 14 : 1.2 + ore.rarity * 1.3;
    if (Math.random() > dt * rate) continue;
    const f = r.faces[Math.floor(Math.random() * r.faces.length)];
    const gx = r.x + 0.5 + f[0] * 0.53 + (f[0] ? 0 : Math.random() - 0.5);
    const gy = r.y + 0.5 + f[1] * 0.53 + (f[1] ? 0 : Math.random() - 0.5);
    const gz = r.z + 0.5 + f[2] * 0.53 + (f[2] ? 0 : Math.random() - 0.5);
    const col = ore.rarity === 5 ? new THREE.Color().setHSL(Math.random(), 1, 0.65) : ore.color;
    effects.glint(gx, gy, gz, col, 0.5 + ore.rarity * 0.25, 0.6 + ore.rarity * 0.15);
  }
  if (best && best.rarity >= 4) {
    nearRareT = 1;
    if (best.rarity > nearRareBest) {
      nearRareBest = best.rarity;
      const el = $('nearrare');
      el.textContent = best.rarity === 5 ? '✦ 어딘가에서 무지갯빛이 강렬하게 새어 나온다… ✦' : `✦ 근처에서 ${best.name}의 빛이 반짝인다 ✦`;
      el.style.color = best.rarity === 5 ? '#ff9ae0' : RARITY[best.rarity].color;
      el.classList.add('on');
      sound.shimmer(best.rarity);
    }
  }
}
function tickNearRare(dt) {
  if (nearRareT > 0 && (nearRareT -= dt) <= 0) { nearRareBest = 0; $('nearrare').classList.remove('on'); }
}

// ---------- 서버 소식: 다른 광부가 희귀 광석을 캤을 때 ----------
let feedSeen = -1, feedBusy = false;
async function pollFeed() {
  if (!playing || feedBusy || Storage.isGuest) return;
  feedBusy = true;
  try {
    const { events, now } = await Storage.feed();
    const fresh = events.filter(e => e.id > feedSeen).reverse();
    // 처음 받아 올 때는 최근 30초 소식만 보여 준다
    for (const e of fresh) {
      if (feedSeen >= 0 || now - e.t < 30000) {
        if (e.user !== Storage.user) showFeed(e);
      }
    }
    for (const e of events) feedSeen = Math.max(feedSeen, e.id);
    if (feedSeen < 0) feedSeen = 0;
  } catch { /* 서버가 안 되면 조용히 넘어간다 */ }
  feedBusy = false;
}
setInterval(pollFeed, 8000);
function showFeed(e) {
  const ore = ORES[e.ore];
  if (!ore) return;
  const r = RARITY[ore.rarity];
  const box = $('feed');
  const d = document.createElement('div');
  d.className = `feeditem r${ore.rarity}`;
  d.style.setProperty('--rc', r.color);
  const name = document.createElement('b');
  name.textContent = e.user;
  d.append('📢 ', name, `님이 `);
  const o = document.createElement('span');
  o.className = 'fo';
  o.textContent = `${r.name} ${ore.name}`;
  d.append(o, '을(를) 캤습니다!');
  box.prepend(d);
  while (box.children.length > 3) box.lastChild.remove();
  sound.shimmer(ore.rarity);
  setTimeout(() => d.classList.add('out'), 7000);
  setTimeout(() => d.remove(), 7600);
}

// 낚시: 잡았을 때
function onCatch(kind, size, rarity) {
  if (rarity >= 3) {
    const f = $('rareflash');
    f.style.background = `radial-gradient(circle, rgba(255,255,255,0.7), ${RARITY[rarity].color}88 50%, transparent)`;
    f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  }
  autosave();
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
  const nx = state.nextPick();
  if (nx) {
    const lack = nx.price - state.gold;
    return lack > 0 ? `다음 목표 · ${nx.name} (${nx.price.toLocaleString()} G) — ${lack.toLocaleString()} G 더 필요` : `${nx.name} 구매 가능! 강화소로 가세요`;
  }
  if (!state.unlocked[1]) {
    const need = MAPS[1].need.gold - state.gold;
    return need > 0 ? `다음 목표 · ${MAPS[1].name} 가는 길: ${need.toLocaleString()} G 더 모으기` : `${MAPS[1].name}로 떠날 수 있어요! 강화소 → 지도`;
  }
  return '다음 목표 · 별의 심장을 찾아라 (강화소 → 지도에서 호수로 갈 수 있어요)';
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
  updateGlints(dt);
  tickNearRare(dt);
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
  if (wallHit) target = `⛔ ${wallName(wallHit)} · 캘 수 없음`;
  else if (hit) {
    const def = BLOCKS[hit.id];
    target = sel === 1 || sel === 2 ? `${def.name} · 우클릭: ${sel === 1 ? '사다리' : '횃불'} 설치`
      : isEdge(hit.x, hit.z) && hit.id !== B.LADDER && hit.id !== B.TORCH ? `⛔ ${def.name} · 지도 끝이라 캘 수 없음`
      : def.hardness === Infinity ? `⛔ ${def.name} · 캘 수 없음`
      : def.hardness > tool.power ? `🔒 ${def.name} · 채굴력 ${def.hardness} 필요 (지금 ${tool.power})`
      : def.name;
  }
  ui.cls('crosshair', 'no', hitBad);
  ui.cls('target', 'no', hitBad);
  const danger = Math.max(
    depth > 2 ? THREE.MathUtils.clamp(1 - state.oxygen / (o2max * 0.3), 0, 1) * 0.75 : 0,
    THREE.MathUtils.clamp(1 - state.health / 40, 0, 1) * 0.6,
  );
  const s = slots();
  ui.hotbar(s, sel);
  const cur = s[sel];
  const t = state.tool();
  const names = {
    0: [`${t.name}`, `채굴력 ${t.power} · 속도 ×${t.speed}`],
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

let fishHudT = 0;
function updateFishHud() {
  if ((fishHudT -= 1) > 0) return;
  fishHudT = 10;
  $('fh-net').innerHTML = `어망 <b>${state.fishCount()}</b>마리 · 약 <b>${state.fishValue().toLocaleString()} G</b><br>🎣 ${RODS[state.rod].name}`;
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
    get hit() { return hit; }, get fishing() { return fishing; }, get mode() { return mode; }, travel, setMode, autosave, renderer, scene, composer, bloom, input, start: startGame, openPanel, closePanel, onPanelAction, Storage, vm,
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
  if (playing && mode === 'fish') {
    fishing.update(dt, locked && !panel);
    bloom.strength = 0.32;
    renderer.toneMappingExposure = 1.1;
    vm.set({ type: 'rod', tier: state.rod });
    vm.update(dt, { rod: fishing.rodPose, light: 1, moving: false });
    updateFishHud();
    ui.hud({ gold: state.gold, day: state.day, fishOnly: true });
  } else if (playing) {
    if (locked && !panel && !dead) step(dt);
    world.update();
    updateLook(dt);
    updateHud();
  } else if (inMenu) {
    menuCamera(clock);
  }
  if (playing && !dead) {
    saveTimer += dt;
    if (saveTimer > 10) { saveTimer = 0; autosave(); }
  }
  if (mode === 'fish') { adaptResolution(dt); composer.render(); return; }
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
