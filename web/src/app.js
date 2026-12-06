// Viewer bootstrap: renderer, cameras, modes, UI wiring, animation loop.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { LAYERS, loadHouse } from './model.js';
import { createPlayer } from './player.js';
import { createDims } from './dims.js';
import { createInspect } from './inspect.js';
import { createRooms } from './rooms.js';
import { createMeasure } from './measure.js';
import { createDoors } from './doors.js';
import { UNITS, getUnit, setUnit, fmtLen } from './units.js';

const $ = id => document.getElementById(id);
const TOUCH = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
if (TOUCH) document.body.classList.add('touch');

// ---------------------------------------------------------------- renderer, scene, cameras
const renderer = new THREE.WebGLRenderer({ antialias: !TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !TOUCH;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(innerWidth, innerHeight);
Object.assign(labelRenderer.domElement.style, { position: 'fixed', top: 0, left: 0, pointerEvents: 'none' });
renderer.domElement.after(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfd0e4);
const persp = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 500);
persp.rotation.order = 'YXZ';
const ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.05, 500);
let orthoOn = false;

scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.4));
scene.add(new THREE.AmbientLight(0xffffff, 1.3));   // indoors there is no sun: keep rooms readable
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-15, 25, 18);
sun.target.position.set(9, 0, 5);
sun.castShadow = !TOUCH;
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 80 });
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

// ---------------------------------------------------------------- shared state
const S = {
  renderer, scene, camera: persp, persp, ortho,
  meta: null, metaByOid: {}, byLayer: null, pickable: [], worldOctree: null,
  plasterMat: null, root: null,
};

// ---------------------------------------------------------------- orbit (inspect mode)
const orbit = new OrbitControls(persp, renderer.domElement);
orbit.enabled = true;
orbit.enableDamping = true;
orbit.dampingFactor = 0.08;
orbit.minDistance = 0.8;
orbit.maxDistance = 140;
orbit.maxPolarAngle = Math.PI * 0.495;
orbit.target.set(9, 1.4, 5);

let dims = null, rooms = null, inspect = null, measure = null, player = null, doors = null;
let mode = 'inspect';
let dimMode = 'selected';
let overlay = true;

// ---------------------------------------------------------------- load
const go = $('go'), bar = $('progress')?.firstElementChild, hud = $('hud');
loadHouse(scene, renderer, pct => { if (bar) bar.style.width = pct + '%'; }).then(res => {
  Object.assign(S, res);
  dims = createDims(S);
  measure = createMeasure(S);
  rooms = createRooms(S, {
    onWall: id => {
      const obj = S.pickable.find(o => o.userData.meta?.id === id);
      if (obj) { setMode('inspect'); inspect.select(obj); focusObject(obj); }
    },
    onRoom: () => { inspect.clear(); dims.clear(); },
  });
  inspect = createInspect(S, { onSelection });
  player = createPlayer(S);
  doors = createDoors(S);

  buildLayerUI();
  rooms.buildList($('rooms'));
  frameHouse();
  wireUI();
  if (bar) bar.style.width = '100%';
  go.disabled = false;
  go.textContent = 'Vezi casa';
  hud.innerHTML = '';
  updateHud();
}).catch(err => {
  console.error(err);
  if (hud) hud.textContent = 'Nu pot încărca modelul casei. Reîncarcă pagina.';
  if (go) { go.textContent = 'Eroare la încărcare'; go.disabled = true; }
});

// ---------------------------------------------------------------- layers
function buildLayerUI() {
  const box = $('layers');
  box.innerHTML = '';
  LAYERS.forEach(l => {
    const empty = l.key !== 'Tencuiala' && S.byLayer[l.key].length === 0;
    const lab = document.createElement('label');
    if (empty) lab.className = 'empty';
    lab.innerHTML = `<input type="checkbox" ${l.on ? 'checked' : ''}> <span>${l.name}${empty ? ' <small>(gol încă)</small>' : ''}</span>`;
    lab.querySelector('input').addEventListener('change', e => {
      l.on = e.target.checked;
      applyLayers();
      if (dimMode === 'all') dims.showAllWalls();
    });
    box.appendChild(lab);
  });
  applyLayers();
}

const plasterOn = new THREE.Color(0xebe8e1), plasterOff = new THREE.Color(0xa86d4e);
function applyLayers() {
  LAYERS.forEach(l => S.byLayer[l.key].forEach(o => { o.visible = l.on; }));
  if (S.plasterMat) S.plasterMat.color.copy(LAYERS.find(l => l.key === 'Tencuiala').on ? plasterOn : plasterOff);
}

// ---------------------------------------------------------------- camera helpers
function wallBounds() {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const e of Object.values(S.meta.objects)) {
    if (!e.type?.startsWith('Perete') || !e.props?.p1) continue;
    for (const [x, y] of [e.props.p1, e.props.p2]) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }
  if (!Number.isFinite(minX)) return { cx: 9, cy: 5, sx: 18, sy: 20 };
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, sx: maxX - minX, sy: maxY - minY };
}

function frameHouse() {
  const b = wallBounds();
  const target = new THREE.Vector3(b.cx, 1.4, -b.cy);
  const radius = Math.max(b.sx, b.sy) * 0.5;
  const dir = new THREE.Vector3(0.85, 0.8, 0.85).normalize();
  const cam = S.camera;
  cam.position.copy(target).addScaledVector(dir, radius * 1.85);
  orbit.target.copy(target);
  orbit.update();
  if (orthoOn) { syncOrtho(); ortho.position.copy(cam.position); ortho.quaternion.copy(cam.quaternion); }
}

function focusObject(object) {
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const dist = Math.max(0.9, Math.max(size.x, size.y, size.z) * 1.8);
  const dir = S.camera.position.clone().sub(orbit.target).normalize();
  orbit.target.copy(center);
  S.camera.position.copy(center).addScaledVector(dir, dist);
  orbit.update();
}

function syncOrtho() {
  const d = persp.position.distanceTo(orbit.target);
  const h = Math.max(0.5, d * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)));
  const w = h * persp.aspect;
  ortho.left = -w; ortho.right = w; ortho.top = h; ortho.bottom = -h;
  ortho.updateProjectionMatrix();
}

function setOrtho(on) {
  if (on === orthoOn || mode !== 'inspect') return;
  orthoOn = on;
  if (on) {
    syncOrtho();
    ortho.position.copy(persp.position);
    ortho.quaternion.copy(persp.quaternion);
    ortho.zoom = 1;
    S.camera = ortho;
  } else {
    persp.position.copy(ortho.position);
    persp.quaternion.copy(ortho.quaternion);
    S.camera = persp;
  }
  orbit.object = S.camera;
  orbit.update();
  $('bOrtho').classList.toggle('on', on);
}

// ---------------------------------------------------------------- modes + start overlay
const startEl = $('start');
function showStart(on) {
  overlay = on;
  startEl.style.display = on ? 'flex' : 'none';
}

function setMode(next) {
  if (next === mode) return;
  mode = next;
  inspect?.setHover(null);
  if (mode === 'walk') {
    setOrtho(false);
    orbit.enabled = false;
    showStart(false);
    $('cross').style.display = TOUCH ? 'block' : 'none';
    // keep the walk view clean: dimension lines live in inspect mode only
    inspect?.clear();
    dims?.clear();
    rooms?.clear();
    $('info').style.display = 'none';
    if (player) {
      player.reset();
      persp.position.copy(player.player.end).y += 0.05;
    }
    if (!TOUCH) startEl.style.display = 'none';
    document.body.classList.add('walk');
    document.body.classList.remove('inspect');
  } else {
    orbit.enabled = true;
    if (document.pointerLockElement) document.exitPointerLock();
    $('cross').style.display = 'none';
    showStart(false);
    document.body.classList.remove('walk');
    document.body.classList.add('inspect');
    // keep orbiting around what the walk camera was looking at, not a stale target
    if (player) {
      const dir = new THREE.Vector3();
      S.camera.getWorldDirection(dir);
      orbit.target.copy(S.camera.position).addScaledVector(dir, 6);
      orbit.target.y = Math.max(0.8, orbit.target.y);
    }
    S.camera = orthoOn ? ortho : persp;
    orbit.object = S.camera;
    if (dimMode === 'all') dims?.showAllWalls();
    updateHud();
  }
  $('mWalk').classList.toggle('on', mode === 'walk');
  $('mInspect').classList.toggle('on', mode === 'inspect');
}

go.onclick = () => {
  showStart(false);
  setMode('inspect');
  frameHouse();
};
$('goWalk').onclick = () => {
  showStart(false);
  mode = 'inspect';                 // force the switch below
  setMode('walk');
  if (!TOUCH) renderer.domElement.requestPointerLock?.();
};

// ---------------------------------------------------------------- panel + tools
function wireUI() {
  $('mWalk').onclick = () => {
    if (mode === 'walk') return;
    setMode('walk');
    if (!TOUCH) renderer.domElement.requestPointerLock?.();
  };
  $('mInspect').onclick = () => setMode('inspect');

  $('toggle').onclick = () => {
    const c = $('panel').classList.toggle('collapsed');
    $('toggle').textContent = c ? 'Straturi' : 'Ascunde';
    $('toggle').setAttribute('aria-expanded', String(!c));
  };

  document.querySelectorAll('#units [data-unit]').forEach(b => {
    b.classList.toggle('on', b.dataset.unit === getUnit());
    b.onclick = () => {
      setUnit(b.dataset.unit);
      document.querySelectorAll('#units [data-unit]').forEach(x => x.classList.toggle('on', x === b));
      dims.refresh();
      if (rooms.selected) rooms.renderInfo(rooms.selected);
      updateHud();
    };
  });

  document.querySelectorAll('#dimMode [data-dim]').forEach(b => {
    b.onclick = () => {
      dimMode = b.dataset.dim;
      document.querySelectorAll('#dimMode [data-dim]').forEach(x => x.classList.toggle('on', x === b));
      dims.clear();
      if (dimMode === 'all') dims.showAllWalls();
      else if (dimMode === 'selected') dims.showObjects(inspect.selection);
      updateHud();
    };
  });

  $('bOrtho').onclick = () => setOrtho(!orthoOn);
  $('bFull').onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };
  $('bReset').onclick = () => (mode === 'walk' ? player.reset() : frameHouse());
  $('bDim').onclick = () => measure.surfaceDims();
  $('bMeas').onclick = () => (measure.measuring ? measure.point() : measure.start());
  $('bClear').onclick = () => measure.clear();

  if (TOUCH && innerWidth < 700) $('toggle').click();
}

// ---------------------------------------------------------------- selection wiring
function onSelection(selection) {
  if (dimMode === 'selected') {
    if (selection.length) dims.showObjects(selection);
    else dims.clear();
  }
  updateHud(selection);
}

// ---------------------------------------------------------------- input: keyboard
const keys = {};
const clearKeys = () => { for (const k in keys) keys[k] = false; };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (e.code === 'KeyC' && mode === 'walk') measure.surfaceDims();
  else if (e.code === 'KeyC' && mode === 'inspect') measure.surfaceDims(inspect.pickCenter());
  if (e.code === 'KeyM') measure.start();
  if (e.code === 'KeyX') measure.clear();
  if (e.code === 'KeyR') (mode === 'walk' ? player.reset() : frameHouse());
  if (e.code === 'KeyU') {
    const i = UNITS.findIndex(u => u.key === getUnit());
    const b = document.querySelectorAll('#units [data-unit]')[(i + 1) % UNITS.length];
    b?.click();
  }
  if (e.code === 'KeyO') setOrtho(!orthoOn);
  if (e.code === 'KeyI') setMode('inspect');
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', clearKeys);

function keyInput() {
  if (TOUCH && stickId !== null) return;
  player.input.z = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  player.input.x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const len = Math.hypot(player.input.x, player.input.z);
  if (len > 1) { player.input.x /= len; player.input.z /= len; }
  player.input.run = !!(keys.ShiftLeft || keys.ShiftRight);
}

// ---------------------------------------------------------------- input: desktop look + clicks
const canvas = renderer.domElement;
const locked = () => document.pointerLockElement === canvas;
const SENS = 0.0022;
addEventListener('mousemove', e => {
  if (locked() && mode === 'walk') player.setLook(player.yaw - e.movementX * SENS, player.pitch - e.movementY * SENS);
});
document.addEventListener('pointerlockchange', () => {
  const on = locked();
  $('cross').style.display = on || (TOUCH && mode === 'walk') ? 'block' : 'none';
  if (!on) {
    clearKeys();
    if (mode === 'walk' && !TOUCH) showStart(true);
  }
});
document.addEventListener('pointerlockerror', () => {
  showStart(false);
  $('cross').style.display = 'block';
});

let down = null;
canvas.addEventListener('pointerdown', e => {
  down = { x: e.clientX, y: e.clientY, button: e.button };
});
canvas.addEventListener('pointerup', e => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const wasButton = down.button;
  down = null;
  if (mode !== 'inspect' || moved > 6 || wasButton !== 0) return;
  const hit = inspect.pick(e.clientX, e.clientY);
  if (measure.measuring) { measure.point(hit); return; }
  inspect.select(hit, e.shiftKey);
});
canvas.addEventListener('dblclick', e => {
  if (mode !== 'inspect') return;
  const hit = inspect.pick(e.clientX, e.clientY);
  if (hit) { inspect.select(hit); focusObject(hit); }
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (!locked() || mode !== 'walk') return;
  if (e.button === 2) measure.surfaceDims();
  if (e.button === 0 && measure.measuring) measure.point();
});

// ---------------------------------------------------------------- input: touch (walk)
let stickId = null, lookId = null;
const stickO = { x: 0, y: 0 }, lookP = { x: 0, y: 0 };
const stick = $('stick'), knob = stick?.firstElementChild, STICK_R = 50;
canvas.addEventListener('pointerdown', e => {
  if (!TOUCH || mode !== 'walk' || overlay) return;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  if (e.clientX < innerWidth / 2 && stickId === null) {
    stickId = e.pointerId; stickO.x = e.clientX; stickO.y = e.clientY;
    Object.assign(stick.style, { left: e.clientX + 'px', top: e.clientY + 'px', display: 'block' });
    knob.style.transform = '';
    $('hint').style.display = 'none';
  } else if (lookId === null) { lookId = e.pointerId; lookP.x = e.clientX; lookP.y = e.clientY; }
});
canvas.addEventListener('pointermove', e => {
  if (mode === 'walk' && e.pointerId === stickId) {
    let dx = e.clientX - stickO.x, dy = e.clientY - stickO.y;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    player.input.x = dx / STICK_R; player.input.z = -dy / STICK_R; player.input.run = d > STICK_R * 1.6;
  } else if (mode === 'walk' && e.pointerId === lookId) {
    player.setLook(player.yaw - (e.clientX - lookP.x) * 0.005, player.pitch - (e.clientY - lookP.y) * 0.005);
    lookP.x = e.clientX; lookP.y = e.clientY;
  }
});
function endPointer(e) {
  if (e.pointerId === stickId) {
    stickId = null;
    player.input.x = player.input.z = 0; player.input.run = false;
    stick.style.display = 'none';
  }
  if (e.pointerId === lookId) lookId = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

$('tDims').onclick = () => measure.surfaceDims();
$('tMeas').onclick = () => (measure.measuring ? measure.point() : measure.start());
$('tClear').onclick = () => measure.clear();

// ---------------------------------------------------------------- hover (inspect)
let lastHover = 0;
canvas.addEventListener('pointermove', e => {
  if (TOUCH || mode !== 'inspect' || !inspect || e.buttons) return;
  const now = performance.now();
  if (now - lastHover < 55) return;
  lastHover = now;
  inspect.setHover(inspect.pick(e.clientX, e.clientY));
});
canvas.addEventListener('pointerleave', () => inspect?.setHover(null));

// ---------------------------------------------------------------- HUD + loop
function levelName(feet) {
  return feet > 2.6 ? 'Etaj' : feet > -0.1 ? 'Parter' : 'Afară';
}

function updateHud(selection) {
  if (!hud) return;
  const unit = getUnit();
  if (mode === 'walk' && player) {
    const feet = player.player.start.y - 0.3;
    hud.innerHTML = `Nivel: <b>${levelName(feet)}</b> · picioare la ${fmtLen(feet)}<br>
      X ${persp.position.x.toFixed(2)} m · Z ${(-persp.position.z).toFixed(2)} m`;
    return;
  }
  const sel = selection || inspect?.selection || [];
  const name = sel.length === 1 ? (sel[0].userData.meta?.type || sel[0].name) : null;
  const count = sel.length > 1 ? `${sel.length} obiecte selectate` : null;
  hud.innerHTML = `Inspecție · unitate <b>${unit}</b>${dimMode !== 'off' ? ` · ${dims?.count || 0} cote` : ''}` +
    (name ? `<br>${name}` : '') + (count ? `<br>${count}` : '');
}

const clock = new THREE.Clock();
const STEPS = 5;
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  if (mode === 'walk' && player) {
    keyInput();
    for (let i = 0; i < STEPS; i++) player.update(dt / STEPS);
    updateHud();
  } else {
    orbit.update();
    if (orthoOn) {
      // keep the ortho frustum matched to the perspective framing distance
      syncOrtho();
    }
  }
  doors?.update(dt, S.camera, mode === 'walk');
  renderer.render(scene, S.camera);
  const showLabels = (dims?.count || 0) > 0 || measure?.hasMarks || rooms?.selected;
  if (showLabels) {
    dims?.updateVisibility?.(S.camera);
    labelRenderer.render(scene, S.camera);
  }
});

addEventListener('resize', () => {
  persp.aspect = innerWidth / innerHeight;
  persp.updateProjectionMatrix();
  syncOrtho();
  renderer.setSize(innerWidth, innerHeight);
  labelRenderer.setSize(innerWidth, innerHeight);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clearKeys(); clock.getDelta(); }
});

// ---------------------------------------------------------------- test handle
window.__casa = {
  S, orbit, get mode() { return mode; }, setMode,
  get player() { return player; }, get inspect() { return inspect; },
  get dims() { return dims; }, get rooms() { return rooms; }, get measure() { return measure; },
  get doors() { return doors; },
  frameHouse, setOrtho, setUnit, getUnit,
  get orthoOn() { return orthoOn; },
  get camera() { return S.camera; },
};
