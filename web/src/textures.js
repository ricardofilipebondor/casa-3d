// Blender's node textures do not survive the glTF export, so the viewer rebuilds
// equivalent procedural canvas textures and projects them in world space (metres).
import * as THREE from 'three';

let seed = 7;
const rnd = (a, b) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);

function canvasTex(renderer, w, h, draw, metresW, metresH) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(1 / metresW, 1 / metresH);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

export function createTextures(renderer) {
  const stone = canvasTex(renderer, 512, 256, (g, w, h) => {   // 0.6 x 0.3 m blocks over 1.2 x 0.6 m
    g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 2; r++) for (let k = -1; k < 3; k++) {
      const v = rnd(70, 125) | 0;
      g.fillStyle = `rgb(${v},${v},${v - 4})`;
      g.fillRect(k * w / 2 + (r % 2) * w / 4 + 2, r * h / 2 + 2, w / 2 - 4, h / 2 - 4);
    }
  }, 1.2, 0.6);
  const wood = canvasTex(renderer, 256, 64, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      const v = rnd(0.85, 1.1);
      g.fillStyle = `rgb(${120 * v | 0},${72 * v | 0},${36 * v | 0})`;
      g.fillRect(i * 32, 0, 28, h);
    }
    g.fillStyle = '#2a1708';
    for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 28, 0, 4, h);
  }, 0.56, 1);
  const tile = canvasTex(renderer, 256, 128, (g, w, h) => {
    g.fillStyle = '#141416'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) {
      const v = rnd(22, 34) | 0;
      g.fillStyle = `rgb(${v},${v},${v + 3})`;
      g.fillRect(k * 32 - (r % 2) * 16 + 1, r * 32 + 1, 30, 29);
    }
  }, 1.2, 0.32);
  const slats = canvasTex(renderer, 64, 16, (g, w, h) => {
    g.fillStyle = '#121214'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#060607'; g.fillRect(28, 0, 4, h); g.fillRect(60, 0, 4, h);
  }, 0.24, 1);
  return { Placaj_piatra: stone, Lamele_lemn: wood, Tigla_antracit: tile, Lamele_antracit: slats };
}

// World-space box-projected UVs in metres, so texture scale is correct on every wall.
export function worldUV(mesh) {
  const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal;
  if (!n) return;
  const uv = new Float32Array(p.count * 2);
  const v = new THREE.Vector3(), nn = new THREE.Vector3();
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    nn.fromBufferAttribute(n, i).applyMatrix3(nm);
    const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z);
    if (ay >= ax && ay >= az) { uv[2 * i] = v.x; uv[2 * i + 1] = v.z; }
    else if (ax >= az) { uv[2 * i] = v.z; uv[2 * i + 1] = v.y; }
    else { uv[2 * i] = v.x; uv[2 * i + 1] = v.y; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
