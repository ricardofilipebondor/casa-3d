// Dimension overlay: architectural lines, ticks and labels built from metadata.
// Walls are dimensioned on the plan centreline (length / thickness / height),
// openings along their parent wall (width / parapet / height); anything else gets
// the three extents of its world bounding box.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { fmtLen } from './units.js';

const ACCENT = 0xffb020;
const UP = new THREE.Vector3(0, 1, 0);
// Blender (x, y, z) -> three.js world (x, z, -y)
const w = (x, y, z) => new THREE.Vector3(x, z, -y);

export function createDims(S) {
  let group = null;
  let labels = [];
  const pos = [];
  let shown = [];
  let planOnly = false;
  let centre = null;

  function houseCentre() {
    if (centre) return centre;
    let sx = 0, sy = 0, n = 0;
    for (const e of Object.values(S.meta?.objects || {})) {
      const p = e.props;
      if (p && p.p1 && p.p2) {
        sx += (p.p1[0] + p.p2[0]) / 2;
        sy += (p.p1[1] + p.p2[1]) / 2;
        n++;
      }
    }
    centre = n ? [sx / n, sy / n] : [0, 0];
    return centre;
  }

  function reset() {
    if (group) {
      group.traverse(o => {
        if (o.isCSS2DObject) o.element?.remove();
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
      S.scene.remove(group);
    }
    labels.forEach(l => l.element?.remove());
    labels = [];
    pos.length = 0;
    group = new THREE.Group();
    group.name = 'Cotare';
    group.renderOrder = 20;
    S.scene.add(group);
  }

  function seg(a, b) { pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }

  function tick(p, dir) {
    const d = dir.clone().normalize();
    const perp = new THREE.Vector3().crossVectors(d, UP);
    if (perp.lengthSq() < 1e-6) perp.set(1, 0, 0);
    perp.normalize().multiplyScalar(0.09);
    seg(p.clone().sub(perp), p.clone().add(perp));
  }

  function label(p, text, cls = '') {
    const d = document.createElement('div');
    d.className = `dim-label ${cls}`.trim();
    d.textContent = text;
    const o = new CSS2DObject(d);
    o.position.copy(p);
    group.add(o);
    labels.push(o);
  }

  function wallDims(e, planOnly = false) {
    const p = e.props;
    const [x1, y1] = p.p1, [x2, y2] = p.p2;
    const z0 = p.z0 ?? e.dims.elevation, z1 = p.z1 ?? (z0 + p.height);
    const A = w(x1, y1, z0), B = w(x2, y2, z0);
    const mid = A.clone().add(B).multiplyScalar(0.5);
    let n = new THREE.Vector3(p.normal[0], 0, -p.normal[1]).normalize();
    const c = houseCentre();
    if (n.dot(mid.clone().sub(w(c[0], c[1], z0))) < 0) n.negate();   // outward side
    const off = (p.thickness || 0.2) / 2 + 0.45;
    const A2 = A.clone().addScaledVector(n, off);
    const B2 = B.clone().addScaledVector(n, off);

    seg(A, A2); seg(B, B2);          // extension lines
    seg(A2, B2);
    tick(A2, B2.clone().sub(A2));
    tick(B2, B2.clone().sub(A2));
    label(mid.clone().addScaledVector(n, off).setY(z0 + 0.18), fmtLen(p.length));

    // thickness, at the far end
    const T1 = B2.clone(), T2 = B2.clone().addScaledVector(n, p.thickness || 0.2);
    seg(T1, T2);
    tick(T1, n); tick(T2, n);
    label(T1.clone().add(T2).multiplyScalar(0.5).setY(z0 + 0.18), fmtLen(p.thickness || 0.2));

    // height, vertical at the far end (skipped in the plan view: every wall on a
    // level has the same height and the label would repeat dozens of times)
    if (!planOnly) {
      const BT = B2.clone(), TP = B2.clone().setY(z1);
      seg(BT, TP);
      label(BT.clone().add(TP).multiplyScalar(0.5).addScaledVector(n, 0.22), `H ${fmtLen(p.height)}`);
    }
  }

  function openingDims(e) {
    const p = e.props;
    const wall = S.metaByOid?.[p.wall];
    if (!wall || !wall.props?.p1) return false;
    const wp = wall.props;
    const [x1, y1] = wp.p1, [x2, y2] = wp.p2;
    const z0 = wp.z0 ?? 0;
    const A = w(x1, y1, z0), B = w(x2, y2, z0);
    const dir = B.clone().sub(A).setY(0).normalize();
    let n = new THREE.Vector3(wp.normal[0], 0, -wp.normal[1]).normalize();
    const mid = A.clone().add(B).multiplyScalar(0.5);
    const c = houseCentre();
    if (n.dot(mid.clone().sub(w(c[0], c[1], z0))) < 0) n.negate();
    const centreAlong = mid.clone().addScaledVector(dir, p.offset || 0);
    const a = centreAlong.clone().addScaledVector(dir, -(p.width || 1) / 2);
    const b = centreAlong.clone().addScaledVector(dir, (p.width || 1) / 2);
    const off = (wp.thickness || 0.2) / 2 + 0.28;
    const y = z0 + ((p.sill || 0) > 0 ? (p.sill || 0) + 0.12 : 0.12);
    const a2 = a.clone().addScaledVector(n, off).setY(y);
    const b2 = b.clone().addScaledVector(n, off).setY(y);
    seg(a.clone().setY(y), a2); seg(b.clone().setY(y), b2);
    seg(a2, b2);
    tick(a2, dir); tick(b2, dir);
    label(a2.clone().add(b2).multiplyScalar(0.5).setY(y + 0.14), fmtLen(p.width));

    const head = z0 + (p.head || 2.1);
    const vTop = b2.clone().setY(head);
    seg(b2.clone().setY(y), vTop);
    label(b2.clone().setY((y + head) / 2).addScaledVector(n, 0.2), `H ${fmtLen(head - z0)}`);
    if ((p.sill || 0) > 0.05) {
      const sill = z0 + p.sill;
      seg(b2.clone().setY(z0), b2.clone().setY(sill));
      label(b2.clone().setY(z0 + sill / 2).addScaledVector(n, 0.2), `p ${fmtLen(p.sill)}`);
    }
    return true;
  }

  function genericDims(e, object) {
    if (!object) return false;
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return false;
    const { min, max } = box;
    const sx = max.x - min.x, sy = max.y - min.y, sz = max.z - min.z;
    const lift = 0.12;
    const a = new THREE.Vector3(min.x, min.y - lift, min.z - lift);
    const bx = new THREE.Vector3(max.x, min.y - lift, min.z - lift);
    const bz = new THREE.Vector3(min.x, min.y - lift, max.z - lift);
    seg(a, bx); label(a.clone().add(bx).multiplyScalar(0.5).setY(min.y + 0.05), fmtLen(sx));
    seg(a, bz); label(a.clone().add(bz).multiplyScalar(0.5).setY(min.y + 0.05), fmtLen(sz));
    seg(bx, bx.clone().setY(max.y));
    label(bx.clone().setY((min.y + max.y) / 2), fmtLen(sy));
    return true;
  }

  function build(list, allWalls = false) {
    reset();
    shown = list;
    planOnly = allWalls;
    for (const item of list) {
      const e = item.entry || item.object?.userData.meta;
      if (!e) continue;
      if (e.type?.startsWith('Perete') && e.props?.p1) wallDims(e, planOnly);
      else if (e.props?.kind && e.props?.wall) openingDims(e);
      else genericDims(e, item.object);
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: ACCENT, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false,
    });
    const lines = new THREE.LineSegments(g, mat);
    lines.renderOrder = 21;
    lines.frustumCulled = false;
    group.add(lines);
  }

  function showObjects(objects) {
    build(objects.map(object => ({ object, entry: object.userData.meta })).filter(x => x.entry));
  }

  function showAllWalls() {
    // only dimension walls whose layer is actually visible, so hiding "Etaj" also
    // removes its dimensions instead of leaving floating labels behind
    const visible = new Set();
    for (const o of S.pickable) {
      if (o.visible && o.userData.meta) visible.add(o.userData.meta.id);
    }
    const entries = Object.values(S.meta?.objects || {})
      .filter(e => e.type?.startsWith('Perete') && (!visible.size || visible.has(e.id)));
    build(entries.map(entry => ({ entry })), true);
  }

  function refresh() { if (shown.length) build(shown, planOnly); }

  // smart visibility: hide labels that are far away or whose screen boxes overlap.
  // Sizes come from the real DOM once a label has been laid out; until then an
  // estimate from the character count is used.
  const _v = new THREE.Vector3();
  const GAP = 4;
  function updateVisibility(camera) {
    const el = S.renderer.domElement;
    const w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight;
    const placed = [];
    const items = labels.map(l => ({ l, d: camera.position.distanceTo(l.position) }))
      .sort((a, b) => a.d - b.d);
    for (const { l, d } of items) {
      const dom = l.element;
      if (!dom) { l.visible = false; continue; }
      if (d > 45) { l.visible = false; continue; }
      _v.copy(l.position).project(camera);
      const x = (_v.x * 0.5 + 0.5) * w, y = (-_v.y * 0.5 + 0.5) * h;
      let bw = dom.offsetWidth, bh = dom.offsetHeight;
      if (bw > 0) { l.userData.w = bw; l.userData.h = bh; }
      else { bw = l.userData.w || (dom.textContent.length * 7 + 16); bh = l.userData.h || 22; }
      bw += GAP; bh += GAP;
      const box = [x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2];
      const off = _v.z > 1 || box[2] < 0 || box[0] > w || box[3] < 0 || box[1] > h;
      const clash = placed.some(p =>
        !(box[2] < p[0] || box[0] > p[2] || box[3] < p[1] || box[1] > p[3]));
      l.visible = !off && !clash;
      if (l.visible) placed.push(box);
    }
  }

  return {
    showObjects,
    showAllWalls,
    clear: reset,
    refresh,
    updateVisibility,
    get count() { return labels.length; },
  };
}
