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

export const TYPE_COLOURS = { '3D': 0xfde4ca, '3PS': 0xf8c6b6, '4P': 0xcde8e4, '4PS': 0xb9c4cf, '5P': 0xfdeac1 };
export const family = t => (t.startsWith('3D') ? '3D' : t.startsWith('3PS') ? '3PS' : t.startsWith('4PS') ? '4PS' : t.startsWith('4P') ? '4P' : '5P');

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
    const mat = mats[s.stack] = new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, emissive: 0x000000 });
    const group = new THREE.Group();
    for (let f = 0; f < N; f++) {
      const m = extrude(s.polygon, f * SH, SH - 0.22, mat);
      m.userData = { stack: s.stack, floor: f + 1 };
      group.add(m); pickables.push(m);
      const band = extrude(s.polygon, f * SH + SH - 0.22, 0.22, bandMat());
      band.userData = { stack: s.stack, floor: f + 1 }; group.add(band); pickables.push(band);
    }
    const roof = extrude(s.polygon, TOP, site.roofExtra || 1.2, roofMat());
    roof.userData = { stack: s.stack, floor: N }; group.add(roof); pickables.push(roof);
    root.add(group); stackMeshes[s.stack] = group;
  }
  function bandMat() { return bandMat.m || (bandMat.m = new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.9 })); }
  function roofMat() { return roofMat.m || (roofMat.m = new THREE.MeshStandardMaterial({ color: 0x8f969e, roughness: 0.9 })); }
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.9 });
  for (const c of site.cores) root.add(extrude(c.polygon, 0, TOP + (site.roofExtra || 1.2) + 1.5, coreMat));

  // labels: stack numbers on the roofs, block names beside each block
  const layer = document.createElement('div'); layer.className = 'fpv-labels'; container.appendChild(layer);
  const labels = [];
  const centroid = poly => { let a = 0, x = 0, y = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const f = poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; a += f; x += (poly[j][0] + poly[i][0]) * f; y += (poly[j][1] + poly[i][1]) * f; } return [x / (3 * a), y / (3 * a)]; };
  for (const s of site.stacks) {
    const el = document.createElement('div'); el.className = 'fpv-label site-stack'; el.textContent = s.stack; layer.appendChild(el);
    const [x, y] = centroid(s.polygon); labels.push({ el, p: new THREE.Vector3(x - cx, TOP + 2, y - cz), stack: s.stack });
  }
  for (const b of site.blocks) {
    const pts = site.stacks.filter(s => b.stacks.includes(s.stack)).flatMap(s => s.polygon);
    const x = pts.reduce((a, p) => a + p[0], 0) / pts.length, y = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const el = document.createElement('div'); el.className = 'fpv-label site-block'; el.textContent = 'Blk ' + b.block; layer.appendChild(el);
    labels.push({ el, p: new THREE.Vector3(x - cx, TOP + 9, y - cz), block: b.block });
  }
  // north arrow on the ground
  const north = THREE.MathUtils.degToRad(site.northDeg);
  const arrow = new THREE.ArrowHelper(new THREE.Vector3(Math.sin(north), 0, -Math.cos(north)), new THREE.Vector3(W / 2 - 18, 0.5, -H / 2 + 18), 14, 0x0a101b, 5, 3);
  if (!opts.hideLabels) scene.add(arrow);
  const nEl = document.createElement('div'); nEl.className = 'fpv-label'; nEl.textContent = 'N'; layer.appendChild(nEl);
  labels.push({ el: nEl, p: new THREE.Vector3(W / 2 - 18 + Math.sin(north) * 18, 1, -H / 2 + 18 - Math.cos(north) * 18) });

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
    for (const s of site.stacks) {
      const m = mats[s.stack];
      m.emissive.setHex(s.stack === id ? 0x8a5a00 : 0x000000);
      m.opacity = 1; m.transparent = false;
    }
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
    const r = 265 - 115 * e, h = 205 - 140 * e;
    camera.position.set(Math.sin(ang) * r, h, Math.cos(ang) * r);
    controls.target.set(0, 6, 0); camera.lookAt(0, 6, 0);
    renderer.render(scene, camera); placeLabels();
  }

  /* ---------- render ---------- */
  function placeLabels() {
    const w = container.clientWidth, h = container.clientHeight, v = new THREE.Vector3();
    const far = camera.position.distanceTo(controls.target) > (w < 560 ? 260 : 420);
    for (const l of labels) {
      v.copy(l.p).project(camera);
      const vis = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && !(far && l.stack && !l.el.classList.contains('is-on'));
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
    renderNow() { renderer.render(scene, camera); placeLabels(); },
    dispose() {
      disposed = true; cancelAnimationFrame(loopId); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown); renderer.domElement.removeEventListener('pointerup', onUp);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { m.map && m.map.dispose(); m.dispose(); }); });
      renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); layer.remove();
    },
  };
}
