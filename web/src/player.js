// First-person walk: capsule vs octree, same physics as before (walk-through).
import * as THREE from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';

const EYE = 1.65, RADIUS = 0.3, GRAVITY = 25, ACCEL = 14, DAMP = 10;   // top speed = ACCEL / DAMP = 1.4 m/s
const RUN = 2.2;
const SPAWN = new THREE.Vector3(7.1, -0.5, 11.5);   // in front of the entrance steps, on the terrain

export function createPlayer(S) {
  const player = new Capsule(new THREE.Vector3(), new THREE.Vector3(), RADIUS);
  const vel = new THREE.Vector3(), tmp = new THREE.Vector3();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3();
  const input = { x: 0, z: 0, run: false };
  let onFloor = false, yaw = 0, pitch = 0, floorTimer = 0, camY = null;

  const camera = S.camera;
  camera.rotation.order = 'YXZ';

  function setLook(y, p) {
    yaw = y;
    pitch = Math.max(-1.45, Math.min(1.45, p));
    camera.rotation.set(pitch, yaw, 0);
  }

  function reset() {
    floorTimer = 0;
    player.start.set(SPAWN.x, SPAWN.y + RADIUS, SPAWN.z);
    player.end.set(SPAWN.x, SPAWN.y + EYE - 0.05, SPAWN.z);
    vel.set(0, 0, 0);
    setLook(0, 0);   // facing -Z = towards the house
    camY = player.end.y + 0.05;
    camera.position.set(player.end.x, camY, player.end.z);
  }

  function collide(dt) {
    const octree = S.worldOctree;
    if (!octree) return;
    const r = octree.capsuleIntersect(player);
    floorTimer -= dt;
    if (!r) { onFloor = floorTimer > 0; return; }
    if (r.normal.y > 0.5) {
      // floor or ramp: resolve straight up, so standing on the stair ramps is stable
      floorTimer = 0.12;
      if (vel.y < 0) vel.y = 0;
      onFloor = true;
      if (r.depth >= 1e-10) player.translate(tmp.set(0, r.depth / r.normal.y, 0));
      return;
    }
    vel.addScaledVector(r.normal, -r.normal.dot(vel));
    onFloor = floorTimer > 0;
    if (r.depth >= 1e-10) player.translate(r.normal.multiplyScalar(r.depth));
  }

  // step-up assist for the outdoor entrance steps (indoor stairs use invisible ramps)
  const probe = new Capsule();
  function tryStepUp(move) {
    for (const h of [0.1, 0.2]) {
      probe.copy(player); probe.translate(tmp.set(0, h, 0)); probe.translate(move);
      if (!S.worldOctree.capsuleIntersect(probe)) { player.translate(tmp.set(0, h, 0)); return; }
    }
  }

  function update(dt) {
    if (!S.worldOctree) return;
    fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const a = (onFloor ? ACCEL : ACCEL * 0.2) * (input.run ? RUN : 1);
    vel.addScaledVector(fwd, input.z * a * dt).addScaledVector(right, input.x * a * dt);
    vel.y -= GRAVITY * dt;          // always: floor contact cancels it in collide()
    const k = Math.exp(-DAMP * dt);
    vel.x *= k; vel.z *= k;
    const move = tmp.copy(vel).multiplyScalar(dt).clone();
    const horiz = new THREE.Vector3(move.x, 0, move.z);
    if (onFloor && horiz.lengthSq() > 1e-10) {
      probe.copy(player); probe.translate(horiz);
      const r = S.worldOctree.capsuleIntersect(probe);
      if (r && r.normal.y < 0.5) tryStepUp(horiz);
    }
    player.translate(move);
    collide(dt);
    // smooth the eye height: the capsule climbs steps and ramps in discrete pushes,
    // which reads as a jarring vertical scrape if copied straight into the camera
    const targetY = player.end.y + 0.05;
    if (camY == null) camY = targetY;
    camY += (targetY - camY) * (1 - Math.exp(-16 * dt));
    camera.position.set(player.end.x, camY, player.end.z);
    if (player.start.y < -20) reset();
  }

  reset();

  return {
    reset, update, setLook, input,
    get player() { return player; },
    get onFloor() { return onFloor; },
    get yaw() { return yaw; },
    get pitch() { return pitch; },
  };
}
