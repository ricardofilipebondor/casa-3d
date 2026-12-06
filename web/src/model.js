// Loads the GLB + meta.json, applies the procedural materials, builds the walk
// collision octree, and exposes one metadata record per selectable object.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Octree } from 'three/addons/math/Octree.js';
import { createTextures, worldUV } from './textures.js';

export const LAYERS = [
  { key: 'Teren', name: 'Teren și gard', on: true },
  { key: 'Parter', name: 'Parter (zidărie)', on: true },
  { key: 'Etaj', name: 'Etaj (zidărie)', on: true },
  { key: 'Acoperis', name: 'Acoperiș', on: true },
  { key: 'Etichete', name: 'Nume camere', on: true },
  { key: 'Tencuiala', name: 'Tencuială interior', on: true },
  { key: 'Electric', name: 'Instalație electrică', on: true, match: k => k.startsWith('Electric') },
  { key: 'Termic', name: 'Instalație termică', on: true, match: k => k === 'Incalzire' || k === 'Ventilatie' },
  { key: 'Sanitare', name: 'Apă și canalizare', on: true, match: k => k === 'Sanitare_apa' || k === 'Canalizare' },
  { key: 'Mobilier', name: 'Mobilier', on: false },
];
export const STRUCTURE = new Set(['Teren', 'Parter', 'Etaj', 'Acoperis']);

export const normName = n => (n || '').replace(/[^0-9A-Za-z_]/g, '');
const upField = (obj, key) => {
  for (let o = obj; o; o = o.parent) if (o.userData && o.userData[key] != null) return o.userData[key];
  return null;
};

export function layerOf(obj) {
  if (obj.name.startsWith('Eticheta')) return 'Etichete';
  let o = obj, key = '';
  while (o && !key) { key = o.userData?.layer || ''; o = o.parent; }
  const l = LAYERS.find(l => (l.match ? l.match(key) : l.key === key));
  return l ? l.key : 'Parter';
}

export async function loadHouse(scene, renderer, onProgress = () => {}) {
  const [meta, gltf] = await Promise.all([
    fetch('meta.json', { cache: 'no-store' }).then(r => {
      if (!r.ok) throw new Error(`meta.json ${r.status}`);
      return r.json();
    }),
    new Promise((res, rej) => new GLTFLoader().load('casa.glb', res,
      e => { if (e.total) onProgress(Math.round(100 * e.loaded / e.total)); }, rej)),
  ]);

  const tex = createTextures(renderer);
  const byLayer = Object.fromEntries(LAYERS.map(l => [l.key, []]));
  const pickable = [];
  const solid = new THREE.Group();
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const metaByOid = {};
  for (const e of Object.values(meta.objects)) if (e.id) metaByOid[e.id] = e;
  const metaByName = {};
  for (const e of Object.values(meta.objects)) metaByName[normName(e.name)] = e;

  let plasterMat = null;
  root.traverse(o => {
    if (!o.isMesh) return;
    const k = layerOf(o);
    o.userData.layerKey = k;
    const entry = metaByOid[upField(o, 'oid')] || metaByName[normName(o.name)] || null;
    if (entry) o.userData.meta = entry;
    const ramp = o.name.startsWith('Coliziune');
    if (!ramp) byLayer[k].push(o);
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      const base = (m.name || '').replace(/\.\d+$/, '');
      if (tex[base]) {
        if (!m.map) { m.map = tex[base]; worldUV(o); }
        m.color.set(0xffffff);
        m.needsUpdate = true;
      }
      if (base === 'Perete_interior') plasterMat = m;
      if (base === 'Sticla') { m.transparent = true; m.opacity = 0.28; m.depthWrite = false; }
    });
    if (ramp) o.visible = false;
    o.castShadow = o.receiveShadow = !ramp && k !== 'Etichete';
    // door leaves are animated by doors.js, so they must not enter the collision octree
    const walkThrough = o.name.startsWith('Usi_') || o.name.startsWith('Usa_') ||
      o.userData.meta?.id?.startsWith('DOOR_') || o.name === 'Scara';
    if ((STRUCTURE.has(k) && !walkThrough) || ramp) {
      const c = o.clone();
      c.matrixAutoUpdate = false;
      c.matrix.copy(o.matrixWorld);
      solid.add(c);
    }
    if (!ramp && k !== 'Etichete') pickable.push(o);
  });

  scene.add(root);
  const worldOctree = new Octree().fromGraphNode(solid);

  return { root, meta, metaByOid, metaByName, byLayer, pickable, worldOctree, plasterMat };
}
