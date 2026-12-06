// Inspect mode: hover outline, click / shift-click selection, info panel.
import * as THREE from 'three';
import { fmtLen } from './units.js';

const YELLOW = 0xe0a84a;
const HOVER = 0x9ad7ff;

export function createInspect(S, hooks = {}) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const selGroup = new THREE.Group();
  selGroup.name = 'Selectie';
  S.scene.add(selGroup);
  const hoverBox = new THREE.Box3Helper(new THREE.Box3(), HOVER);
  hoverBox.visible = false;
  hoverBox.renderOrder = 30;
  S.scene.add(hoverBox);
  let selection = [];
  let hover = null;
  const boxCache = new WeakMap();

  const info = document.getElementById('info');
  const infoBody = document.getElementById('infoBody');
  const infoTitle = document.getElementById('infoTitle');
  const infoCount = document.getElementById('infoCount');

  function boxOf(object) {
    if (!boxCache.has(object)) boxCache.set(object, new THREE.Box3().setFromObject(object));
    return boxCache.get(object);
  }

  function pick(clientX, clientY) {
    const el = S.renderer.domElement;
    const r = el.getBoundingClientRect();
    pointer.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(pointer, S.camera);
    raycaster.far = 200;
    const hits = raycaster.intersectObjects(S.pickable.filter(o => o.visible), false);
    return hits[0]?.object || null;
  }

  function pickCenter() {
    pointer.set(0, 0);
    raycaster.setFromCamera(pointer, S.camera);
    raycaster.far = 200;
    return raycaster.intersectObjects(S.pickable.filter(o => o.visible), false)[0] || null;
  }

  function setHover(object) {
    if (object === hover) return;
    hover = object;
    if (!object) { hoverBox.visible = false; return; }
    hoverBox.box.copy(boxOf(object));
    hoverBox.visible = true;
    hoverBox.updateMatrixWorld(true);
  }

  function drawSelection() {
    while (selGroup.children.length) {
      const c = selGroup.children.pop();
      c.geometry?.dispose();
      c.material?.dispose?.();
    }
    for (const o of selection) {
      const h = new THREE.Box3Helper(boxOf(o).clone(), YELLOW);
      h.renderOrder = 25;
      h.material.depthTest = false;
      h.material.transparent = true;
      h.material.opacity = 0.95;
      selGroup.add(h);
    }
  }

  function badge(e) {
    const conf = e.confidence || '';
    if (e.source === 'plan' || conf.includes('trasat') || conf === 'trasat') {
      return '<span class="badge plan">trasat din plan · ±10 cm</span>';
    }
    if (conf.includes('derivat') || e.source === 'geometry') {
      return '<span class="badge geom">derivat din geometrie · ±2 cm</span>';
    }
    return '<span class="badge">sursă necunoscută</span>';
  }

  function row(label, value) {
    if (value == null || value === '') return '';
    return `<div class="kv"><span>${label}</span><b>${value}</b></div>`;
  }

  function describeObject(e, object) {
    const d = e.dims || {};
    const p = e.props || {};
    const box = object ? boxOf(object) : null;
    const size = box ? box.getSize(new THREE.Vector3()) : null;
    const rows = [
      row('Lungime', fmtLen(d.length)),
      row('Lățime', fmtLen(d.width)),
      row('Înălțime', fmtLen(d.height)),
      row('Grosime', fmtLen(d.thickness)),
      row('Cotă pardoseală', fmtLen(d.elevation)),
      row('Până la tavan', d.ceilingOffset != null ? fmtLen(d.ceilingOffset) : null),
    ].join('');
    const rooms = e.room ? e.room.split(' / ').map(r => `<span class="chip">${r}</span>`).join(' ') : '';
    let openings = '';
    if (p.openings?.length) {
      openings = `<h3>Goluri (${p.openings.length})</h3><div class="openings">` +
        p.openings.map(o => `<div class="op"><b>${o.type}</b><span>${fmtLen(o.width)} · parapet ${fmtLen(o.sill)} · H ${fmtLen(o.head)}</span></div>`).join('') +
        '</div>';
    }
    let extra = '';
    if (p.kind) extra = row('Tip gol', p.type) + row('Parapet', fmtLen(p.sill)) + row('Înălțime gol', fmtLen(p.head));
    const loc = box ? `${box.min.x.toFixed(2)} … ${box.max.x.toFixed(2)} m` : '—';
    const locZ = box ? `${box.min.z.toFixed(2)} … ${box.max.z.toFixed(2)} m` : '—';
    return `
      <div class="sub">${e.id} · ${e.category}${e.floor ? ' · ' + e.floor : ''}</div>
      <div class="badge-row">${badge(e)}</div>
      <div class="kvs">${rows}${extra}</div>
      ${rooms ? `<h3>Camere</h3><div class="chips">${rooms}</div>` : ''}
      ${openings}
      <h3>Poziție</h3>
      <div class="kvs">${row('X', loc)}${row('Z', locZ)}${row('Volum bbox', size ? (size.x * size.y * size.z).toFixed(2) + ' m³' : null)}</div>
      <p class="note">Cotele „din geometrie” sunt calculate din model (±2 cm). Cele „trasate” provin din planurile pixel-trasate (±10 cm) și nu sunt verificate pe teren.</p>`;
  }

  function renderInfo() {
    if (!selection.length) {
      info.style.display = 'none';
      return;
    }
    info.style.display = 'block';
    if (selection.length === 1) {
      const o = selection[0];
      const e = o.userData.meta;
      infoTitle.textContent = e ? (e.type || e.name) : o.name;
      infoCount.textContent = '';
      infoBody.innerHTML = e ? describeObject(e, o) : `<div class="sub">${o.name}</div><p class="note">Fără metadate.</p>`;
    } else {
      infoTitle.textContent = 'Selecție multiplă';
      infoCount.textContent = `${selection.length} obiecte`;
      infoBody.innerHTML = `<div class="chips">${selection.map(o => {
        const e = o.userData.meta;
        return `<span class="chip">${e ? e.type : o.name}</span>`;
      }).join('')}</div><p class="note">Cotele afișate aparțin fiecărui obiect selectat.</p>`;
    }
    hooks.onSelection?.(selection);
  }

  function select(object, additive = false) {
    if (!object) { clear(); return; }
    if (additive) {
      const i = selection.indexOf(object);
      if (i >= 0) selection.splice(i, 1);
      else selection.push(object);
    } else {
      selection = [object];
    }
    drawSelection();
    renderInfo();
  }

  function clear() {
    selection = [];
    drawSelection();
    renderInfo();
  }

  function add(object) {
    if (!object || selection.includes(object)) return;
    selection.push(object);
    drawSelection();
    renderInfo();
  }

  document.getElementById('infoClose')?.addEventListener('click', clear);

  return {
    pick, pickCenter, setHover, select, add, clear,
    get selection() { return selection; },
    get hover() { return hover; },
    render: renderInfo,
  };
}
