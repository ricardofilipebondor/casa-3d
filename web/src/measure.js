// Measuring: surface width x height at a hit, and distance between two points.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { fmtLen } from './units.js';

export function createMeasure(S) {
  const ray = new THREE.Raycaster();
  const marks = new THREE.Group();
  marks.name = 'Masuratori';
  S.scene.add(marks);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffb020, depthTest: false });
  const measureEl = document.getElementById('measure');
  let measureA = null;
  let measuring = false;

  const say = html => { measureEl.style.display = 'block'; measureEl.innerHTML = html; };
  const hide = () => { measureEl.style.display = 'none'; };

  function hitAt(clientX, clientY) {
    const el = S.renderer.domElement;
    const r = el.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(
      ((clientX - r.left) / r.width) * 2 - 1,
      -((clientY - r.top) / r.height) * 2 + 1), S.camera);
    ray.far = 60;
    return ray.intersectObjects(S.pickable.filter(o => o.visible), false)[0] || null;
  }

  function centerHit() {
    ray.setFromCamera(new THREE.Vector2(0, 0), S.camera);
    ray.far = 60;
    return ray.intersectObjects(S.pickable.filter(o => o.visible), false)[0] || null;
  }

  function addLine(a, b, text) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), lineMat);
    l.renderOrder = 10;
    marks.add(l);
    const d = document.createElement('div');
    d.className = 'dim-label';
    d.textContent = text;
    const o = new CSS2DObject(d);
    o.position.copy(a).add(b).multiplyScalar(0.5);
    marks.add(o);
  }

  function surfaceDims(hit) {
    const h = hit || centerHit();
    if (!h) { say('Nu țintești nicio suprafață.'); return; }
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize();
    const p = h.point.clone().addScaledVector(n, 0.02);
    const up = Math.abs(n.y) > 0.7 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const t = new THREE.Vector3().crossVectors(n, up).normalize();
    const u = new THREE.Vector3().crossVectors(t, n).normalize();
    const ends = [t, t.clone().negate(), u, u.clone().negate()].map(dir => {
      const r = hitAtRay(p, dir);
      return r ? r.point : p.clone().addScaledVector(dir, 30);
    });
    const w = ends[0].distanceTo(ends[1]), ht = ends[2].distanceTo(ends[3]);
    addLine(ends[0], ends[1], fmtLen(w));
    addLine(ends[2], ends[3], fmtLen(ht));
    say(`Suprafață: <b>${fmtLen(w)}</b> × <b>${fmtLen(ht)}</b> · la ${fmtLen(h.distance)} de tine`);
  }

  function hitAtRay(origin, direction) {
    ray.set(origin, direction);
    ray.far = 60;
    return ray.intersectObjects(S.pickable.filter(o => o.visible), false)[0] || null;
  }

  function start() {
    measuring = true;
    measureA = null;
    say('Măsurare: alege punctul 1.');
  }

  function point(hit) {
    if (!measuring) return false;
    const h = hit || centerHit();
    if (!h) { say('Nu țintești nicio suprafață.'); return true; }
    if (!measureA) {
      measureA = h.point.clone();
      say('Alege punctul 2.');
      return true;
    }
    const d = measureA.distanceTo(h.point);
    addLine(measureA, h.point.clone(), fmtLen(d));
    say(`Distanță: <b>${fmtLen(d)}</b>`);
    measureA = null;
    measuring = false;
    return true;
  }

  function clear() {
    while (marks.children.length) {
      const c = marks.children.pop();
      c.element?.remove();
      c.geometry?.dispose();
    }
    hide();
    measureA = null;
    measuring = false;
  }

  return {
    surfaceDims, start, point, clear, hitAt, centerHit,
    get measuring() { return measuring; },
    get hasMarks() { return marks.children.length > 0; },
    hide,
  };
}
