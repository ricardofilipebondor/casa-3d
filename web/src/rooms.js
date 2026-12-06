// Rooms derived from the wall-centreline planar graph (see build_house.detect_rooms).
// Selecting a room draws its floor polygon and reports geometry-derived stats.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { fmtArea, fmtLen, fmtVol } from './units.js';

const ACCENT = 0xe0a84a;

export function createRooms(S, hooks = {}) {
  const group = new THREE.Group();
  group.name = 'Camere';
  S.scene.add(group);
  let selected = null;
  const info = document.getElementById('info');
  const infoBody = document.getElementById('infoBody');
  const infoTitle = document.getElementById('infoTitle');
  const infoCount = document.getElementById('infoCount');

  function roomOpenings(room) {
    return Object.values(S.meta?.objects || {}).filter(e =>
      e.props?.kind && room.walls?.includes(e.props.wall));
  }

  function clear() {
    selected = null;
    while (group.children.length) {
      const c = group.children.pop();
      c.traverse?.(o => { if (o.isCSS2DObject) o.element.remove(); });
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
    document.querySelectorAll('.room-item.on').forEach(b => b.classList.remove('on'));
  }

  function draw(room) {
    clear();
    selected = room;
    const shape = new THREE.Shape(room.polygon.map(p => new THREE.Vector2(p[0], p[1])));
    const geo = new THREE.ShapeGeometry(shape);
    const mat = new THREE.MeshBasicMaterial({
      color: ACCENT, transparent: true, opacity: 0.18, side: THREE.DoubleSide,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = room.z + 0.02;
    mesh.renderOrder = 5;
    group.add(mesh);

    const pts = room.polygon.map(p => new THREE.Vector3(p[0], room.z + 0.03, -p[1]));
    const outline = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: ACCENT, depthTest: false, transparent: true, opacity: 0.9 }));
    outline.renderOrder = 22;
    group.add(outline);

    const cx = room.polygon.reduce((s, p) => s + p[0], 0) / room.polygon.length;
    const cy = room.polygon.reduce((s, p) => s + p[1], 0) / room.polygon.length;
    const el = document.createElement('div');
    el.className = 'room-tag';
    el.innerHTML = `<b>${room.name}</b><span>${fmtArea(room.area)}</span>`;
    const tag = new CSS2DObject(el);
    tag.position.set(cx, room.z + 1.45, -cy);
    group.add(tag);

    document.querySelectorAll('.room-item').forEach(b => {
      b.classList.toggle('on', b.dataset.room === room.id);
    });
    hooks.onRoom?.(room);
    renderInfo(room);
  }

  function renderInfo(room) {
    const ops = roomOpenings(room);
    const delta = room.label_area
      ? ((room.area - room.label_area) / room.label_area) * 100
      : null;
    info.style.display = 'block';
    infoTitle.textContent = room.name;
    infoCount.textContent = room.floor;
    infoBody.innerHTML = `
      <div class="sub">${room.id} · cameră derivată din axele pereților</div>
      <div class="badge-row"><span class="badge geom">derivat din geometrie · ±2 cm</span></div>
      <div class="kvs">
        <div class="kv"><span>Suprafață</span><b>${fmtArea(room.area)}</b></div>
        <div class="kv"><span>Perimetru</span><b>${fmtLen(room.perimeter)}</b></div>
        <div class="kv"><span>Înălțime liberă</span><b>${fmtLen(room.height)}</b></div>
        <div class="kv"><span>Volum</span><b>${fmtVol(room.volume)}</b></div>
        <div class="kv"><span>Gabarit</span><b>${fmtLen(room.bbox[0])} × ${fmtLen(room.bbox[1])}</b></div>
      </div>
      ${room.label_area ? `<p class="note">Eticheta din plan declară ${fmtArea(room.label_area)}
        (${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%). Diferența vine din axele pereților și din
        poziționarea etichetei, nu dintr-o măsurătoare pe teren.</p>` : ''}
      <h3>Pereți (${room.walls?.length || 0})</h3>
      <div class="chips">${(room.walls || []).map(w => `<button class="chip link" data-wall="${w}">${w}</button>`).join('')}</div>
      <h3>Goluri (${ops.length})</h3>
      <div class="openings">${ops.map(o => `<div class="op"><b>${o.props.type || o.type}</b>
        <span>${fmtLen(o.props.width)} · parapet ${fmtLen(o.props.sill)} · H ${fmtLen(o.props.head)}</span></div>`).join('') || '<span class="note">niciun gol pe pereții camerei</span>'}</div>
      <p class="note">Aria este calculată pe poligonul interior (axele pereților retrase cu jumătate
        din grosime). Spațiile neînchise (garaj, balcon) nu au poligon.</p>`;
  }

  function buildList(container) {
    container.innerHTML = '';
    const floors = [...new Set(S.meta.rooms.map(r => r.floor))];
    for (const floor of floors) {
      const h = document.createElement('div');
      h.className = 'floor-head';
      h.textContent = floor;
      container.appendChild(h);
      for (const room of S.meta.rooms.filter(r => r.floor === floor)) {
        const b = document.createElement('button');
        b.className = 'room-item';
        b.dataset.room = room.id;
        b.innerHTML = `<span>${room.name}</span><b>${room.area.toFixed(1)} m²</b>`;
        b.onclick = () => (selected?.id === room.id ? (clear(), info.style.display = 'none') : draw(room));
        container.appendChild(b);
      }
    }
    container.addEventListener('click', e => {
      const b = e.target.closest('[data-wall]');
      if (b) hooks.onWall?.(b.dataset.wall);
    });
  }

  return {
    buildList, draw, clear, renderInfo,
    get selected() { return selected; },
  };
}
