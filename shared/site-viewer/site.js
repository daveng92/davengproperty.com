/*
 * Site model viewer (shared): every block and stack of a development in 3D, lit by the real sun
 * position for any month and time, with shadows. Tap a stack to select it.
 * Data: projects/<slug>/site/site.json (+ ground image). Indicative massing only.
 *
 *   const v = await mountSite(el, site, { base, onSelect(stack) {} });
 *   v.setSun(monthIndex, minutes); v.select(stackId); v.flyover(t 0..1); v.dispose();
 */
import * as THREE from '../floor-plan-viewer/vendor/three.module.min.js';
import { OrbitControls } from '../floor-plan-viewer/vendor/OrbitControls.js';

// one clear colour per unit type (the same colours are used in the page legend)
export const TYPE_COLOURS = { '3D': 0xeeb54f, '3PS': 0xdc7552, '4P': 0x3f9f9a, '4PS': 0x4d74b3, '5P': 0x8a64b4 };
export const TYPE_NAMES = { '3D': '3-Bedroom Deluxe', '3PS': '3-Bedroom Premium + Study', '4P': '4-Bedroom Premium', '4PS': '4-Bedroom Premium + Study', '5P': '5-Bedroom Premium' };
const SUN_LIT = new THREE.Color(0xffc93c), SUN_SHADE = new THREE.Color(0x5d6676);
export const family = t => {
  const m = /^([CDE])\d+(PS|P)/.exec(t);   // letter codes (e.g. Solano Grand C1PS, D3P, E1P): C = 3-, D = 4-, E = 5-bedroom
  if (m) return { C: '3', D: '4', E: '5' }[m[1]] + m[2];
  return t.startsWith('3D') ? '3D' : t.startsWith('3PS') ? '3PS' : t.startsWith('4PS') ? '4PS' : t.startsWith('4P') ? '4P' : '5P';
};
export const FAMILY_ORDER = ['3D', '3PS', '4P', '4PS', '5P'];

/* NOAA solar position: altitude and azimuth in degrees (azimuth clockwise from north). */
export function sunPos(lat, lon, tz, month, day, minutes) {
  const doy = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][month] + day;
  const g = 2 * Math.PI / 365 * (doy - 1 + (minutes / 60 - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const tst = minutes + eqt + 4 * lon - 60 * tz, ha = (tst / 4 - 180) * Math.PI / 180, la = lat * Math.PI / 180;
  const cz = Math.max(-1, Math.min(1, Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha)));
  const z = Math.acos(cz);
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) * 180 / Math.PI + 180;
  return { alt: 90 - z * 180 / Math.PI, az: (az + 360) % 360 };
}

export async function mountSite(container, site, opts = {}) {
  const base = opts.base || '';
  const W = site.ground.width, H = site.ground.height, cx = W / 2, cz = H / 2;
  const SH = site.storeyHeight, N = site.storeys, TOP = N * SH;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.pixelRatio || 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 3000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.09;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(82);
  controls.minDistance = 25; controls.maxDistance = 650;
  controls.screenSpacePanning = false;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  const hemi = new THREE.HemisphereLight(0xffffff, 0xc9c2b2, 1.15);
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(opts.shadowSize || 2048, opts.shadowSize || 2048);
  Object.assign(sun.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 10, far: 900 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.4;
  scene.add(hemi, sun, sun.target);

  const root = new THREE.Group();
  root.position.set(-cx, 0, -cz);
  scene.add(root);

  // ground: the developer's site plan, draped flat
  const tex = await new THREE.TextureLoader().loadAsync(base + site.ground.image);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(cx, 0, cz); ground.receiveShadow = true;
  root.add(ground);

  const shape = poly => new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, -y)));
  const extrude = (poly, y0, h, mat) => {
    const g = new THREE.ExtrudeGeometry(shape(poly), { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
  };
  const stackMeshes = {}, pickables = [], mats = {};
  for (const s of site.stacks) {
    const col = TYPE_COLOURS[family(s.type)];
    mats[s.stack] = [];
    const group = new THREE.Group();
    const [f0, f1] = s.floors || [1, N];   // storeys with homes; below them a plain base (lobby, podium or void deck)
    if (f0 > 1) {
      const b = extrude(s.polygon, 0, (f0 - 1) * SH, baseMat()); b.userData = { stack: s.stack, floor: 0 }; group.add(b); pickables.push(b);
    }
    for (let f = f0 - 1; f < f1; f++) {
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, emissive: 0x000000 });
      mat.userData.floor = f + 1;
      mats[s.stack].push(mat);
      const m = extrude(s.polygon, f * SH, SH - 0.22, mat);
      m.userData = { stack: s.stack, floor: f + 1 };
      group.add(m); pickables.push(m);
      const band = extrude(s.polygon, f * SH + SH - 0.22, 0.22, bandMat());
      band.userData = { stack: s.stack, floor: f + 1 }; group.add(band); pickables.push(band);
    }
    const roof = extrude(s.polygon, f1 * SH, site.roofExtra || 1.2, roofMat());
    roof.userData = { stack: s.stack, floor: f1 }; group.add(roof); pickables.push(roof);
    root.add(group); stackMeshes[s.stack] = group;
  }
  function bandMat() { return bandMat.m || (bandMat.m = new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.9 })); }
  function roofMat() { return roofMat.m || (roofMat.m = new THREE.MeshStandardMaterial({ color: 0x8f969e, roughness: 0.9 })); }
  function baseMat() { return baseMat.m || (baseMat.m = new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.95 })); }
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.9 });
  for (const c of site.cores) root.add(extrude(c.polygon, 0, (c.top || N) * SH + (site.roofExtra || 1.2) + 1.5, coreMat));
  const topOf = s => (s.floors ? s.floors[1] : N) * SH;

  // labels: stack numbers on the roofs, block names beside each block
  const layer = document.createElement('div'); layer.className = 'fpv-labels'; container.appendChild(layer);
  const labels = [];
  const centroid = poly => { let a = 0, x = 0, y = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const f = poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; a += f; x += (poly[j][0] + poly[i][0]) * f; y += (poly[j][1] + poly[i][1]) * f; } return [x / (3 * a), y / (3 * a)]; };
  for (const s of site.stacks) {
    const el = document.createElement('div'); el.className = 'fpv-label site-stack'; el.textContent = s.stack; layer.appendChild(el);
    const [x, y] = centroid(s.polygon); labels.push({ el, p: new THREE.Vector3(x - cx, topOf(s) + 2, y - cz), stack: s.stack });
  }
  for (const b of site.blocks) {
    const pts = site.stacks.filter(s => b.stacks.includes(s.stack)).flatMap(s => s.polygon);
    const x = pts.reduce((a, p) => a + p[0], 0) / pts.length, y = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const el = document.createElement('div'); el.className = 'fpv-label site-block'; el.textContent = 'Blk ' + b.block; layer.appendChild(el);
    labels.push({ el, p: new THREE.Vector3(x - cx, (b.storeys || N) * SH + 9, y - cz), block: b.block });
  }
  /* ---------- compass ring around the site: N, E (sunrise side), S, W (sunset side), and the sun on it ---------- */
  // An ellipse hugging the site, so it stays in view. pageDir(az) = horizontal direction of a compass bearing.
  const deco = new THREE.Group(); scene.add(deco);
  const EA = W / 2 + 10, EB = H / 2 + 10;
  const pageDir = az => { const th = THREE.MathUtils.degToRad(az + site.northDeg); return new THREE.Vector3(Math.sin(th), 0, -Math.cos(th)); };
  const onRing = (az, out = 0) => { const v = pageDir(az), t = 1 / Math.hypot(v.x / EA, v.z / EB); return v.multiplyScalar(t + out); };
  const flat = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; deco.add(m); return m; };
  const ellShape = (a, b2, hole) => { const sh = new THREE.Shape(); sh.absellipse(0, 0, a + 0.8, b2 + 0.8, 0, Math.PI * 2, false);
    if (hole) { const h = new THREE.Path(); h.absellipse(0, 0, a - 0.8, b2 - 0.8, 0, Math.PI * 2, true); sh.holes.push(h); } return sh; };
  flat(new THREE.ShapeGeometry(ellShape(EA, EB, true), 96), new THREE.MeshBasicMaterial({ color: 0x0a101b, transparent: true, opacity: 0.5 }), 0.3);
  const tickMat = { n: new THREE.MeshBasicMaterial({ color: 0x0a101b }), e: new THREE.MeshBasicMaterial({ color: 0x2f7fd0 }), w: new THREE.MeshBasicMaterial({ color: 0xe08a10 }) };
  for (let a = 0; a < 360; a += 15) {
    const major = a % 90 === 0, len = major ? 10 : 4, v = pageDir(a), p0 = onRing(a, len / 2);
    const tick = flat(new THREE.PlaneGeometry(major ? 2 : 0.9, len), a === 90 ? tickMat.e : a === 270 ? tickMat.w : tickMat.n, 0.32);
    tick.rotation.z = -Math.atan2(v.x, -v.z); tick.position.x = p0.x; tick.position.z = p0.z;
  }
  for (const [a, t, c] of [[0, 'N', 'cmp-n'], [90, 'E · sunrise', 'cmp-e'], [180, 'S', 'cmp-s'], [270, 'W · sunset', 'cmp-w']]) {
    const el = document.createElement('div'); el.className = 'fpv-label site-cmp ' + c; el.textContent = t; layer.appendChild(el);
    labels.push({ el, p: onRing(a, 16).setY(1), always: true });
  }
  // the day's sweep of the sun around the ring (sunrise to sunset), blue before 1 pm and orange after
  let sweep = null;
  const sweepMat = [new THREE.MeshBasicMaterial({ color: 0x2f7fd0 }), new THREE.MeshBasicMaterial({ color: 0xe8901a })];
  function drawSweep(month) {
    if (sweep) { deco.remove(sweep); sweep.traverse(o => o.geometry && o.geometry.dispose()); }
    sweep = new THREE.Group(); deco.add(sweep);
    for (let t = 380; t <= 1180; t += 5) {
      const q = sunPos(site.lat, site.lon, site.tz, month, 21, t); if (q.alt <= 0) continue;
      const p0 = onRing(q.az, -3), dot = new THREE.Mesh(new THREE.CircleGeometry(1.1, 10), sweepMat[t < 780 ? 0 : 1]);
      dot.rotation.x = -Math.PI / 2; dot.position.set(p0.x, 0.34, p0.z); sweep.add(dot);
    }
  }
  // the sun: a glowing marker on the ring at its compass bearing, a beam towards the site, and a label
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,240,180,1)'); gr.addColorStop(0.3, 'rgba(255,205,70,0.95)'); gr.addColorStop(1, 'rgba(255,180,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, depthWrite: false, depthTest: false, transparent: true })); sunDisc.scale.set(26, 26, 1); deco.add(sunDisc);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.55, depthWrite: false }));
  beam.rotation.x = -Math.PI / 2; beam.position.y = 0.36; deco.add(beam);
  const sunEl = document.createElement('div'); sunEl.className = 'fpv-label site-sun'; layer.appendChild(sunEl);
  const sunLabel = { el: sunEl, p: new THREE.Vector3(), always: true }; labels.push(sunLabel);
  function placeSun(q, minutes) {
    const up = q.alt > 0; sunDisc.visible = beam.visible = up; sunEl.style.visibility = up ? '' : 'hidden'; if (!up) return;
    const p0 = onRing(q.az, 8); sunDisc.position.set(p0.x, 6 + Math.max(0, q.alt) * 0.35, p0.z);
    const inner = onRing(q.az, -4), len = inner.length() * 0.62, mid = inner.clone().multiplyScalar(1 - 0.31);
    beam.scale.set(3.2, len, 1); beam.position.x = mid.x; beam.position.z = mid.z; beam.rotation.z = -Math.atan2(inner.x, -inner.z);
    sunLabel.p.copy(onRing(q.az, 22)).setY(14);
    const am = minutes < 13 * 60;
    sunEl.textContent = `☀ ${am ? 'Morning sun' : 'Afternoon sun'} · ${Math.round(q.alt)}° up`;
    sunEl.classList.toggle('pm', !am);
  }
  if (opts.hideLabels) deco.visible = false;

  /* ---------- colour by unit type, or by sun on each storey right now ---------- */
  let colourMode = 'type', sunData = null;
  function recolour() {
    const slot = Math.max(0, Math.min(48, Math.round((state.minutes - 420) / 15)));
    for (const s of site.stacks) {
      const base = new THREE.Color(TYPE_COLOURS[family(s.type)]), fl = sunData && sunData.stacks[s.stack] && sunData.stacks[s.stack].floors;
      mats[s.stack].forEach(m => {
        const key = String(m.userData.floor);
        if (colourMode === 'sun' && fl && fl[key]) {
          const v = +fl[key][state.month][slot] / 9;
          m.color.copy(SUN_SHADE).lerp(SUN_LIT, Math.min(1, v * 1.6));
        } else m.color.copy(base);
      });
    }
    render();
  }

  /* ---------- sun ---------- */
  const state = { month: opts.month ?? new Date().getMonth(), minutes: opts.minutes ?? 15 * 60, selected: null };
  function setSun(month, minutes) {
    state.month = month; state.minutes = minutes;
    const s = sunPos(site.lat, site.lon, site.tz, month, 21, minutes);
    const th = THREE.MathUtils.degToRad(s.az + site.northDeg), alt = THREE.MathUtils.degToRad(Math.max(s.alt, -5));
    const dir = new THREE.Vector3(Math.sin(th) * Math.cos(alt), Math.sin(alt), -Math.cos(th) * Math.cos(alt));
    sun.position.copy(dir.multiplyScalar(420)); sun.target.position.set(0, 0, 0);
    const day = THREE.MathUtils.clamp(s.alt / 12, 0, 1);
    sun.intensity = 2.4 * day;
    sun.color.setHSL(0.09, 0.55 * (1 - Math.min(1, s.alt / 40)) + 0.15, 0.62 + 0.25 * Math.min(1, s.alt / 40));
    hemi.intensity = 0.45 + 0.75 * day;
    if (drawSweep.m !== month) { drawSweep(month); drawSweep.m = month; }
    placeSun(s, minutes);
    if (colourMode === 'sun') recolour();
    render();
    return s;
  }

  /* ---------- picking + selection ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
  const onDown = e => { down = { x: e.clientX, y: e.clientY }; };
  const onUp = e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
    down = null;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    select(hit ? hit.object.userData.stack : null, true);
  };
  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointerup', onUp);
  function select(id, fromUser) {
    state.selected = id;
    const blk = id ? site.stacks.find(s => s.stack === id).block : null;
    for (const s of site.stacks) for (const m of mats[s.stack]) m.emissive.setHex(s.stack === id ? 0x6a4500 : 0x000000);
    labels.forEach(l => l.el.classList.toggle('is-on', !!l.stack && l.stack === id || !!l.block && l.block === blk));
    render();
    if (opts.onSelect) opts.onSelect(id ? site.stacks.find(s => s.stack === id) : null, fromUser);
  }

  /* ---------- camera ---------- */
  const aspect = () => (container.clientWidth || 1) / (container.clientHeight || 1);
  function home() {
    const d = 330 * Math.max(1, 1.62 / Math.max(0.5, aspect()));
    camera.position.set(-d * 0.38, d * 0.62, d * 0.68); controls.target.set(0, 0, 0); controls.update(); render();
  }
  function focusStack(id) {
    const s = site.stacks.find(t => t.stack === id); if (!s) return;
    const [x, y] = centroid(s.polygon), t = new THREE.Vector3(x - cx, TOP / 2, y - cz);
    const dir = camera.position.clone().sub(controls.target).normalize();
    tween(t.clone().add(dir.multiplyScalar(110 * Math.max(1, 0.9 / aspect()))), t);
  }
  function tween(pos, target, ms = 700) {
    const p0 = camera.position.clone(), t0 = controls.target.clone(), st = performance.now();
    const step = now => { const k = Math.min(1, (now - st) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      camera.position.lerpVectors(p0, pos, e); controls.target.lerpVectors(t0, target, e); controls.update(); render(); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  // on-screen controls: zoom, turn and a straight-down view, for people who do not drag or pinch
  function zoom(f) {
    const t = controls.target, off = camera.position.clone().sub(t);
    const len = THREE.MathUtils.clamp(off.length() * f, controls.minDistance, controls.maxDistance);
    tween(t.clone().add(off.setLength(len)), t.clone(), 350);
  }
  function turn(deg) {
    const t = controls.target, off = camera.position.clone().sub(t);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg));
    tween(t.clone().add(off), t.clone(), 450);
  }
  function topView() {
    const t = controls.target.clone(), len = Math.max(220, camera.position.distanceTo(t));
    tween(t.clone().add(new THREE.Vector3(0.001, len, 0.001)), t, 600);
  }
  /* Flyover path for the intro video: t from 0 to 1. Starts high over Woodlands Drive 17, circles the site, ends low over the pool. */
  function flyover(t) {
    const e = t * t * (3 - 2 * t);
    const ang = THREE.MathUtils.degToRad(150 - 200 * e);
    const tall = TOP > 40;   // high-rise: stay further out and higher, look at mid-height
    const r = tall ? 300 - 95 * e : 265 - 115 * e, h = tall ? 250 - 120 * e : 205 - 140 * e, ty = tall ? TOP * 0.35 : 6;
    camera.position.set(Math.sin(ang) * r, h, Math.cos(ang) * r);
    controls.target.set(0, ty, 0); camera.lookAt(0, ty, 0);
    renderer.render(scene, camera); placeLabels();
  }

  /* ---------- render ---------- */
  function placeLabels() {
    const w = container.clientWidth, h = container.clientHeight, v = new THREE.Vector3();
    const far = camera.position.distanceTo(controls.target) > (w < 560 ? 260 : 420);
    for (const l of labels) {
      v.copy(l.p).project(camera);
      const vis = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && !(far && l.stack && !l.el.classList.contains('is-on'));
      if (l.always) {  // compass and sun labels stay inside the frame, pinned to the nearest edge
        const show = v.z < 1 && !opts.hideLabels; l.el.style.display = show ? '' : 'none'; if (!show) continue;
        const ew = (l.el.offsetWidth || 80) / 2 + 6, eh = (l.el.offsetHeight || 20) / 2 + 6;
        const px = Math.min(w - ew, Math.max(ew, (v.x * .5 + .5) * w)), py = Math.min(h - eh, Math.max(eh, (-v.y * .5 + .5) * h));
        l.el.style.transform = `translate(-50%,-50%) translate(${px}px,${py}px)`; continue; }
      l.el.style.display = vis && !opts.hideLabels ? '' : 'none';
      if (vis) l.el.style.transform = `translate(-50%,-50%) translate(${(v.x * .5 + .5) * w}px,${(-v.y * .5 + .5) * h}px)`;
    }
  }
  let req = 0, disposed = false;
  function render() { if (req) return; req = requestAnimationFrame(() => { req = 0; renderer.render(scene, camera); placeLabels(); }); }
  controls.addEventListener('change', render);
  let loopId = 0; const loop = () => { if (disposed) return; controls.update(); loopId = requestAnimationFrame(loop); }; loop();
  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false); renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h; camera.updateProjectionMatrix(); render();
  }
  const ro = new ResizeObserver(resize); ro.observe(container);
  resize(); home(); setSun(state.month, state.minutes);

  return {
    THREE, scene, camera, controls, renderer, state, setSun, select: id => select(id, false), focusStack, home, flyover, zoom, turn, topView,
    setColourMode(mode, data) { colourMode = mode === 'sun' ? 'sun' : 'type'; if (data) sunData = data; recolour(); },
    renderNow() { renderer.render(scene, camera); placeLabels(); },
    dispose() {
      disposed = true; cancelAnimationFrame(loopId); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown); renderer.domElement.removeEventListener('pointerup', onUp);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { m.map && m.map.dispose(); m.dispose(); }); });
      renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); layer.remove();
    },
  };
}
