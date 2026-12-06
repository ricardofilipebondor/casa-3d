// Swinging door leaves: each exported DOOR_* mesh is re-parented to a pivot at its
// hinge and swings open automatically when the walk camera comes close.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const OPEN_ANGLE = THREE.MathUtils.degToRad(100);
const OPEN_DIST = 1.7;    // start opening when the camera is this close (metres, horizontal)
const CLOSE_DIST = 2.5;   // close again once the camera is farther than this
const SPEED = 9;          // exponential ease, 1/s

export function createDoors(S) {
  const doors = [];
  S.scene.updateMatrixWorld(true);
  S.root?.updateMatrixWorld(true);

  // house centre in Blender XY, used to decide which side of a wall is "outside"
  let sx = 0, sy = 0, n = 0;
  for (const e of Object.values(S.meta?.objects || {})) {
    if (e.props?.p1 && e.props?.p2) {
      sx += (e.props.p1[0] + e.props.p2[0]) / 2;
      sy += (e.props.p1[1] + e.props.p2[1]) / 2;
      n++;
    }
  }
  const centre = n ? new THREE.Vector3(sx / n, 0, -sy / n) : new THREE.Vector3();

  for (const o of S.pickable) {
    const e = o.userData.meta;
    if (!e?.id?.startsWith('DOOR_')) continue;
    const wall = S.metaByOid[e.props?.wall];
    const wp = wall?.props;
    if (!wp?.p1 || !wp?.p2 || !wp?.normal) continue;

    const box = new THREE.Box3().setFromObject(o);
    if (box.isEmpty()) continue;
    const size = box.getSize(new THREE.Vector3());
    const doorCentre = box.getCenter(new THREE.Vector3());

    const A = new THREE.Vector3(wp.p1[0], 0, -wp.p1[1]);
    const B = new THREE.Vector3(wp.p2[0], 0, -wp.p2[1]);
    const dir = B.clone().sub(A).normalize();
    const width = Math.abs(dir.x) * size.x + Math.abs(dir.z) * size.z;
    if (width < 0.2) continue;                       // not a swinging leaf

    let normal = new THREE.Vector3(wp.normal[0], 0, -wp.normal[1]).normalize();
    const wallMid = A.clone().add(B).multiplyScalar(0.5);
    if (normal.dot(wallMid.sub(centre)) < 0) normal.negate();   // outward
    const inward = normal.clone().negate();

    // hinge on the p1 side, free edge towards p2
    const hinge = doorCentre.clone().addScaledVector(dir, -width / 2);
    hinge.y = box.min.y;
    const pivot = new THREE.Group();
    pivot.name = `Usa_pivot_${e.id}`;
    pivot.position.copy(hinge);
    S.scene.add(pivot);
    pivot.updateMatrixWorld(true);
    pivot.attach(o);

    // rotate towards the inside of the house
    const free = dir.clone();
    const plus = free.clone().applyAxisAngle(UP, OPEN_ANGLE);
    const minus = free.clone().applyAxisAngle(UP, -OPEN_ANGLE);
    const sign = plus.dot(inward) >= minus.dot(inward) ? 1 : -1;

    doors.push({
      id: e.id, name: e.name, object: o, pivot, sign,
      centre: doorCentre, angle: 0, target: 0, open: false,
    });
  }

  function update(dt, camera, enabled) {
    const px = camera.position.x, pz = camera.position.z;
    for (const d of doors) {
      if (enabled) {
        const dist = Math.hypot(d.centre.x - px, d.centre.z - pz);
        if (d.open ? dist > CLOSE_DIST : dist < OPEN_DIST) d.open = !d.open;
      } else if (d.open) {
        d.open = false;
      }
      d.target = d.open ? OPEN_ANGLE * d.sign : 0;
      d.angle += (d.target - d.angle) * (1 - Math.exp(-SPEED * dt));
      if (Math.abs(d.target - d.angle) < 1e-4) d.angle = d.target;
      d.pivot.rotation.y = d.angle;
    }
  }

  function openCount() { return doors.filter(d => d.open).length; }

  return {
    update, openCount,
    get list() { return doors; },
  };
}
