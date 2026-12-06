// Smoke check for the viewer. Requires a static server in web/ and global Playwright:
//   python -m http.server 8123 --bind 127.0.0.1
//   $env:NODE_PATH='C:\Users\<you>\AppData\Roaming\npm\node_modules'; node tests/web-smoke.cjs
const { chromium } = require('playwright');
const path = require('path');

const URL = process.env.URL || 'http://127.0.0.1:8123/';
const OUT = path.join(__dirname, '..', 'randari');

const visible = () => [...document.querySelectorAll('.dim-label')]
  .filter(e => getComputedStyle(e).display !== 'none').length;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGE ' + e.message));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__casa && window.__casa.dims, null, { timeout: 40000 });

  const base = await page.evaluate(() => ({
    rooms: __casa.S.meta.rooms.length,
    objects: Object.keys(__casa.S.meta.objects).length,
    pickable: __casa.S.pickable.length,
    missingMeta: __casa.S.pickable.filter(o => !o.userData.meta).length,
  }));
  if (base.pickable === 0 || base.rooms !== 12 || base.missingMeta !== 0) throw new Error('bad model/meta ' + JSON.stringify(base));

  await page.click('#go');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const o = __casa.S.pickable.find(x => x.userData.meta?.id === 'WALL_P01');
    __casa.inspect.select(o);
  });
  await page.waitForTimeout(250);
  const wall = await page.evaluate(() => ({
    title: document.querySelector('#infoTitle').textContent,
    dims: __casa.dims.count,
    labels: [...document.querySelectorAll('.dim-label')].map(e => e.textContent),
    infoShown: getComputedStyle(document.querySelector('#info')).display,
  }));
  if (wall.dims !== 3 || wall.infoShown !== 'block' || !wall.labels.includes('12.00 m')) throw new Error('wall dimension failed ' + JSON.stringify(wall));
  await page.screenshot({ path: path.join(OUT, 'web-inspect-wall.png') });

  await page.click('#units [data-unit="cm"]');
  const cm = await page.evaluate(() => [...document.querySelectorAll('.dim-label')].map(e => e.textContent));
  if (!cm.includes('1200 cm')) throw new Error('unit switch failed ' + JSON.stringify(cm));

  await page.click('.room-item');
  await page.waitForTimeout(250);
  const room = await page.evaluate(() => ({
    title: document.querySelector('#infoTitle').textContent,
    body: document.querySelector('#infoBody').textContent,
    tag: document.querySelectorAll('.room-tag').length,
  }));
  if (!/Suprafață/.test(room.body) || room.tag !== 1) throw new Error('room panel failed ' + JSON.stringify(room));
  await page.screenshot({ path: path.join(OUT, 'web-inspect-room.png') });

  await page.click('#dimMode [data-dim="all"]');
  const total = await page.evaluate(() => __casa.dims.count);
  await page.click('#bOrtho');
  await page.waitForTimeout(300);
  const ortho = await page.evaluate(() => ({
    on: __casa.orthoOn, type: __casa.camera.type,
    total: __casa.dims.count,
    visible: [...document.querySelectorAll('.dim-label')].filter(e => getComputedStyle(e).display !== 'none').length,
  }));
  if (!ortho.on || ortho.type !== 'OrthographicCamera' || ortho.visible >= ortho.total) throw new Error('ortho/declutter failed ' + JSON.stringify(ortho));
  await page.screenshot({ path: path.join(OUT, 'web-inspect-ortho.png') });
  await page.click('#bOrtho');

  // dimension lines must follow layer visibility: hiding the upper floor drops its walls
  const layerDims = await page.evaluate(() => {
    const lab = [...document.querySelectorAll('#layers label')].find(l => /Etaj/.test(l.textContent));
    const input = lab?.querySelector('input');
    if (!input) return null;
    const before = __casa.dims.count;
    input.checked = false;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const hidden = __casa.dims.count;
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return { before, hidden, restored: __casa.dims.count };
  });
  if (!layerDims || layerDims.hidden >= layerDims.before || layerDims.restored !== layerDims.before) {
    throw new Error('layer filter for dimensions failed ' + JSON.stringify(layerDims));
  }

  const measured = await page.evaluate(() => {
    __casa.measure.start();
    const h = __casa.measure.centerHit();
    if (!h) return null;
    __casa.measure.point(h);
    __casa.measure.point(h);
    return document.querySelector('#measure').textContent;
  });
  if (!measured || !/Distanță/.test(measured)) throw new Error('measure failed');

  const perf = await page.evaluate(() => {
    const r = __casa.S.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles };
  });

  await page.evaluate(() => __casa.setMode('walk'));
  await page.waitForTimeout(200);
  const walk = await page.evaluate(() => ({
    mode: __casa.mode,
    visible: [...document.querySelectorAll('.dim-label')].filter(e => getComputedStyle(e).display !== 'none').length,
  }));
  if (walk.mode !== 'walk') throw new Error('walk mode failed');
  const fov = await page.evaluate(() => __casa.S.persp.fov);
  if (fov !== 50) throw new Error('expected 50 degree field of view, got ' + fov);
  const before = await page.evaluate(() => __casa.S.persp.position.toArray());
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyW');
  const after = await page.evaluate(() => __casa.S.persp.position.toArray());
  const moved = Math.hypot(after[0] - before[0], after[2] - before[2]);
  if (moved < 0.02) throw new Error('walk did not move');
  await page.screenshot({ path: path.join(OUT, 'web-walk.png') });

  // doors: leaves exist, swing open near the camera and close again when it leaves
  const doorTest = await page.evaluate(() => {
    const doors = __casa.doors.list;
    if (!doors.length) return { count: 0 };
    const d = doors[0];
    __casa.camera.position.set(d.centre.x, 1.6, d.centre.z + 0.9);
    for (let i = 0; i < 25; i++) __casa.doors.update(0.05, __casa.camera, true);
    const opened = d.pivot.rotation.y;
    __casa.camera.position.set(d.centre.x, 1.6, d.centre.z + 9);
    for (let i = 0; i < 40; i++) __casa.doors.update(0.05, __casa.camera, true);
    return { count: doors.length, opened: +opened.toFixed(3), closed: +d.pivot.rotation.y.toFixed(3) };
  });
  if (doorTest.count < 5 || Math.abs(doorTest.opened) < 1 || Math.abs(doorTest.closed) > 0.01) {
    throw new Error('door animation failed ' + JSON.stringify(doorTest));
  }

  // the doorway itself must be passable in walk mode (leaves are out of the octree)
  const passThrough = await page.evaluate(() => {
    const d = __casa.doors.list.find(x => x.id.startsWith('DOOR_P05'));
    if (!d) return { ok: false, reason: 'entrance door not found' };
    const p = __casa.player;
    p.player.start.set(d.centre.x, 0.3, d.centre.z + 1.4);
    p.player.end.set(d.centre.x, 1.9, d.centre.z + 1.4);
    p.input.z = 1; p.input.x = 0;
    for (let i = 0; i < 240; i++) p.update(1 / 60);
    p.input.z = 0;
    const z = +__casa.camera.position.z.toFixed(2);
    return { ok: z < d.centre.z - 0.3, z, plane: +d.centre.z.toFixed(2) };
  });
  if (!passThrough.ok) throw new Error('could not walk through the doorway ' + JSON.stringify(passThrough));
  // free the desktop WebGL context before opening the mobile one (headless Chromium
  // refuses to keep several large contexts alive at once)
  await page.close();

  const mob = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const mobErrors = [];
  mob.on('console', m => { if (m.type() === 'error') mobErrors.push(m.text()); });
  mob.on('pageerror', e => mobErrors.push('PAGE ' + e.message));
  await mob.goto(URL + '?touch=1', { waitUntil: 'networkidle' });
  await mob.waitForFunction(() => window.__casa && window.__casa.dims, null, { timeout: 40000 });
  await mob.click('#go');
  await mob.evaluate(() => {
    const o = __casa.S.pickable.find(x => x.userData.meta?.id === 'WALL_P01');
    __casa.inspect.select(o);
  });
  await mob.waitForTimeout(250);
  const layout = await mob.evaluate(() => {
    const r = document.querySelector('#info').getBoundingClientRect();
    const panel = document.querySelector('#info');
    const clipped = [...document.querySelectorAll('#info .kv, #info .chip, #info .op')]
      .filter(e => e.scrollWidth > e.clientWidth + 1).length;
    return {
      inside: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1,
      overflowX: document.documentElement.scrollWidth > innerWidth,
      innerOverflow: panel.scrollWidth > panel.clientWidth + 1,
      clipped,
    };
  });
  if (!layout.inside || layout.overflowX || layout.innerOverflow || layout.clipped) {
    throw new Error('mobile layout failed ' + JSON.stringify(layout));
  }
  await mob.screenshot({ path: path.join(OUT, 'web-mobile-inspect.png') });

  // narrowest common phone width: reuse the page (a third WebGL context can fail headless)
  await mob.setViewportSize({ width: 360, height: 640 });
  await mob.waitForTimeout(300);
  const smallLayout = await mob.evaluate(() => {
    const r = document.querySelector('#info').getBoundingClientRect();
    const panel = document.querySelector('#info');
    const clipped = [...document.querySelectorAll('#info .kv, #info .chip')]
      .filter(e => e.scrollWidth > e.clientWidth + 1).length;
    return {
      inside: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1,
      innerOverflow: panel.scrollWidth > panel.clientWidth + 1,
      clipped,
    };
  });
  if (!smallLayout.inside || smallLayout.innerOverflow || smallLayout.clipped) {
    throw new Error('narrow mobile layout failed ' + JSON.stringify(smallLayout));
  }
  await mob.screenshot({ path: path.join(OUT, 'web-mobile-360.png') });

  if (errors.length || mobErrors.length) throw new Error('console errors ' + JSON.stringify({ errors, mobErrors }));

  console.log(JSON.stringify({ base, wall, total, ortho, layerDims, measured, perf, walk, fov, moved: +moved.toFixed(3), doorTest, passThrough, layout, smallLayout, errors, mobErrors }, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
