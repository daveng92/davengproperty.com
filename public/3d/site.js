/*
 * Imagined development on the real Hougang Central plot, with real sun positions.
 * site.json: layout + surroundings (metres, x east, y south). Footprints (c) OpenStreetMap contributors; storeys from HDB Property Information.
 * sun.json: share of outer wall in direct sun per 2 storeys, 21st of each month, every 30 minutes 07:00-19:00, with shadows from neighbours.
 */
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';

/* NOAA solar position: altitude and azimuth in degrees (azimuth clockwise from north). */
export function sunPos(lat, lon, tz, month, day, minutes) {
  const doy = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][month] + day;
  const g = 2 * Math.PI / 365 * (doy - 1 + (minutes / 60 - 12) / 24);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = ((minutes + eqt + 4 * lon - 60 * tz) / 4 - 180) * Math.PI / 180, la = lat * Math.PI / 180;
  const z = Math.acos(Math.max(-1, Math.min(1, Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha))));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) * 180 / Math.PI + 180;
  return { alt: 90 - z * 180 / Math.PI, az: (az + 360) % 360 };
}

export async function mountSite(container, site, sunData, opts = {}) {
  const [cx, cz] = site.focus, SH = site.storeyHeight, DECK = site.deck, G = site.group, TOP = DECK + site.storeys * SH;
  const phone = container.clientWidth < 620;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  Object.assign(renderer.domElement.style, { display: 'block', touchAction: 'none' }); container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 5, 4000), controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, maxPolarAngle: 1.45, minDistance: 70, maxDistance: 1300, enableZoom: false });
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcfc6b4, 1.2), sun = new THREE.DirectionalLight(0xfff2dc, 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(phone ? 2048 : 4096, phone ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -340, right: 340, top: 300, bottom: -300, near: 100, far: 1700 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.5;
  scene.add(hemi, sun, sun.target);
  const root = new THREE.Group(); root.position.set(-cx, 0, -cz); scene.add(root);
  const load = async n => { const t = await new THREE.TextureLoader().loadAsync((opts.base || '') + n); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const [gt, dt] = await Promise.all([load('ground.webp'), load('deck.webp')]);
  const flat = (w, h, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.receiveShadow = true; root.add(m); return m; };
  flat(site.width, site.height, new THREE.MeshStandardMaterial({ map: gt, roughness: 1, transparent: true }), site.width / 2, 0, site.height / 2);

  /* ---- geometry helpers: walls and caps are gathered per colour so the whole town is a handful of draw calls ---- */
  const bins = {}, bin = k => bins[k] || (bins[k] = { p: [], n: [] });
  const wall = (k, poly, y0, y1, out = 0) => { const b = bin(k), N = poly.length; for (let i = 0; i < N; i++) { let [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % N]; const l = Math.hypot(bx - ax, bz - az); if (l < 0.02) continue; const nx = (bz - az) / l, nz = -(bx - ax) / l, tx = (bx - ax) / l * out, tz = (bz - az) / l * out; ax += nx * out - tx; az += nz * out - tz; bx += nx * out + tx; bz += nz * out + tz;
    b.p.push(ax, y0, az, ax, y1, az, bx, y1, bz, ax, y0, az, bx, y1, bz, bx, y0, bz); for (let j = 0; j < 6; j++) b.n.push(nx, 0, nz); } };
  const cap = (k, poly, y) => { const b = bin(k), t = THREE.ShapeUtils.triangulateShape(poly.map(q => new THREE.Vector2(q[0], q[1])), []); for (const f of t) { const [A, B, C] = f.map(i => poly[i]), up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0; for (const q of up ? [A, B, C] : [A, C, B]) { b.p.push(q[0], y, q[1]); b.n.push(0, 1, 0); } } };
  const solid = (k, poly, y0, y1, roof = k) => { wall(k, poly, y0, y1); cap(roof, poly, y1); };
  const flushMat = {}; const flush = (colours, cast = true) => { for (const [k, c] of Object.entries(colours)) { const b = bins[k]; if (!b) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); const m = new THREE.Mesh(g, flushMat[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, side: THREE.DoubleSide })); m.castShadow = cast && !/Band$|Glass$/.test(k); m.receiveShadow = true; root.add(m); } };

  /* ---- the real neighbourhood ---- */
  const tone = ['hdbA', 'hdbB', 'hdbC'], bandOf = { hdbA: 'orangeBand', hdbB: 'greyBand', hdbC: 'brickBand' };
  site.context.forEach((b, i) => {
    const k = b.kind === 'hdb' ? tone[(b.polygon[0][0] * 7 | 0) % 3] : b.kind === 'midtown' ? 'midtown' : b.kind === 'school' ? 'school' : 'civic';
    solid(k, b.polygon, 0, b.h, 'roof'); wall(k, b.polygon, b.h, b.h + 0.9, 0.05);
    if (b.kind === 'hdb' || b.kind === 'midtown') for (let y = 3.4, f = 0; y < b.h - 1; y += 2.8, f++) wall(f % 4 === 3 && b.kind === 'hdb' ? bandOf[k] : 'windowBand', b.polygon, y, y + 1.05, 0.06);
    else for (let y = 1.2; y < b.h - 1.5; y += 3.4) wall('windowBand', b.polygon, y, y + 1.3, 0.06);
  });
  solid('mall', site.mall, 0, 30, 'mallRoof'); wall('mall', site.mall, 30, 31.2, 0.05); wall('mallGlass', site.mall, 0.3, 5, 0.08); for (let y = 9; y < 28; y += 6) wall('mallBand', site.mall, y, y + 2, 0.08);
  solid('mrt', site.exitB, 0, 6.5, 'mrtRoof'); wall('mallGlass', site.exitB, 0.4, 5, 0.08);

  /* ---- podium: bus interchange behind glass at the ground, mall above, deck on top ---- */
  wall('podGlass', site.podium, 0, 5.6, -0.8); wall('podium', site.podium, 5.6, DECK + 1.1); cap('podium', site.podium, 5.6);
  for (let y = 6.2; y < DECK; y += 0.9) wall('timberBand', site.podium, y, y + 0.38, 0.1); wall('whiteBand', site.podium, 5.3, 6, 0.35); wall('whiteBand', site.podium, DECK + 0.5, DECK + 1.2, 0.3);
  { const s = new THREE.Shape(site.podium.map(([x, y]) => new THREE.Vector2(x, -y))), g = new THREE.ShapeGeometry(s), [x0, y0, x1, y1] = site.deckBox, a = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < a.count; i++) u.setXY(i, (a.getX(i) - x0) / (x1 - x0), 1 - (-a.getY(i) - y0) / (y1 - y0)); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: dt, roughness: 1 })); m.position.y = DECK; m.receiveShadow = true; root.add(m); }
  for (const l of site.low) { wall('pavGlass', l.polygon, DECK, DECK + l.h - 0.5, -0.8); wall('timber', l.polygon, DECK + l.h - 0.5, DECK + l.h, 0.4); cap('timber', l.polygon, DECK + l.h); }
  solid('link', site.link, 10, 14);

  /* ---- towers ---- */
  const WALL = new THREE.Color(0xe9dfd2), LIT = new THREE.Color(0xffcb5c), SHADE = new THREE.Color(0x9aa0a8), mats = {}, pick = [];
  const ext = (poly, y0, h) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, -y))), { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g; };
  for (const s of site.stacks) {
    mats[s.stack] = [];
    for (let f = 0; f < site.storeys / G; f++) { const mat = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.75 }), m = new THREE.Mesh(ext(s.polygon, DECK + f * G * SH, G * SH), mat); m.castShadow = m.receiveShadow = true; m.userData.stack = s.stack; root.add(m); mats[s.stack].push(mat); pick.push(m); }
    for (let f = 0; f <= site.storeys; f++) { const y = DECK + f * SH; if (f) { wall('whiteBand', s.polygon, y - 0.42, y, 0.75); cap('white', s.polygon, y - 0.42); } if (f < site.storeys) wall('glassBand', s.polygon, y + 0.55, y + 2.45, 0.05); }
    cap('garden', s.polygon, TOP + 0.02); wall('whiteBand', s.polygon, TOP, TOP + 0.9, 0.7);
  }
  for (const c of site.cores) solid('timber', c, DECK, TOP + 3.2);
  flush({ hdbA: 0xf0e8dc, hdbB: 0xece6de, hdbC: 0xf2e6d8, midtown: 0xe4e6e6, school: 0xefe5cf, civic: 0xe4ddd3, roof: 0xd3ccc2, windowBand: 0x9fabb5, orangeBand: 0xd98a55, greyBand: 0xb9a99a, brickBand: 0xc26a4a, mall: 0xe9d8c4, mallRoof: 0xc4beb4, mallGlass: 0x6f8f9c, mallBand: 0xc9866a, mrt: 0x9fb4bb, mrtRoof: 0xd7e2e4,
    podGlass: 0x5c6f78, podium: 0xeee4d6, timberBand: 0xb0865c, whiteBand: 0xfbfaf6, white: 0xf5f2ec, timber: 0xa9794f, pavGlass: 0x7d98a0, link: 0xd9e4e6, garden: 0x86a968, glassBand: 0x7f97a3 });
  if (flushMat.glassBand) Object.assign(flushMat.glassBand, { transparent: true, opacity: 0.42, roughness: 0.2 });

  /* ---- plaza canopy, buses, trees ---- */
  { const [x, y, r] = site.canopy, m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.7, 40), new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.8 })); m.position.set(x, 7, y); m.castShadow = true; root.add(m); for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 7, 8), m.material); c.position.set(x + Math.cos(i * 1.047) * r * 0.7, 3.5, y + Math.sin(i * 1.047) * r * 0.7); root.add(c); } }
  for (const [x, y, a] of site.buses) { const b = new THREE.Mesh(new THREE.BoxGeometry(12, 3.4, 2.6), new THREE.MeshStandardMaterial({ color: 0x86bd2c, roughness: 0.6 })); b.position.set(x, 1.9, y); b.rotation.y = -THREE.MathUtils.degToRad(a); b.castShadow = true; root.add(b); }
  { const n = site.trees.length, tr = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    site.trees.forEach(([x, y, r, z], i) => { q.setFromAxisAngle(up, i * 1.7); M.compose(new THREE.Vector3(x, z + r * 1.35, y), q, new THREE.Vector3(r, r * 1.15, r)); tr.setMatrixAt(i, M); tr.setColorAt(i, col.setHSL(0.26 + (i % 7) * 0.009, 0.36, 0.3 + (i % 5) * 0.025)); }); tr.castShadow = tr.receiveShadow = true; root.add(tr); }

  /* ---- labels ---- */
  const layer = document.createElement('div'); layer.className = 'fpv-labels'; container.appendChild(layer); const labels = [];
  const tag = (cls, text, p, o = {}) => { const el = document.createElement('div'); el.className = 'fpv-label ' + cls; el.textContent = text; layer.appendChild(el); const l = { el, p, ...o }; labels.push(l); return l; };
  const at = (x, y, z) => new THREE.Vector3(x - cx, z, y - cz);
  const showKind = { place: true, gate: true, road: !phone, fac: false, block: !phone };
  tag('site-name', opts.name || '', at(cx, cz, TOP + 30), { rank: -3 });
  for (const l of site.labels) tag('site-' + l.kind, l.text, at(...l.at, l.z), { kind: l.kind, phone: l.phone, rank: l.text === 'Hougang Mall' ? -4 : l.kind === 'gate' ? 1 : l.phone ? 2 : l.kind === 'fac' ? 3 : l.kind === 'place' ? 4 : 6 });
  for (const b of site.blocks) tag('site-block', 'Block ' + b.block, at(...b.at, TOP + 7), { kind: 'block', rank: 5 });

  /* ---- compass and the sun's path ---- */
  const dirOf = az => { const t = THREE.MathUtils.degToRad(az + site.northDeg); return new THREE.Vector3(Math.sin(t), 0, -Math.cos(t)); };
  for (const [a, t, c] of [[0, 'North', ''], [90, 'East, sunrise', ' cmp-e'], [180, 'South', ''], [270, 'West, sunset', ' cmp-w']]) { const v = dirOf(a); tag('site-cmp' + c, t, new THREE.Vector3(v.x * 255, 1, v.z * 175), { always: true, rank: -1 }); }
  const pathG = new THREE.Group(); scene.add(pathG); const am = new THREE.MeshBasicMaterial({ color: 0x0d7c85 }), pm = new THREE.MeshBasicMaterial({ color: 0xe8901a }), dotG = new THREE.SphereGeometry(1.6, 10, 8);
  const sky = q => { const a = THREE.MathUtils.degToRad(q.alt), v = dirOf(q.az); return new THREE.Vector3(v.x * Math.cos(a) * 250, Math.sin(a) * 175, v.z * Math.cos(a) * 170); };
  const disc = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,246,205,1)'); r.addColorStop(0.32, 'rgba(255,205,80,.95)'); r.addColorStop(1, 'rgba(255,180,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.scale.set(58, 58, 1); scene.add(s); return s; })();
  const sunTag = tag('site-sun', '', new THREE.Vector3(), { always: true, rank: -2 });

  const state = { month: 11, minutes: 540, selected: null, colour: true };
  const slot = () => Math.max(0, Math.min(24, Math.round((state.minutes - 420) / 30)));
  function recolour() { for (const s of site.stacks) mats[s.stack].forEach((m, f) => { if (state.colour) m.color.copy(SHADE).lerp(LIT, Math.min(1, +sunData.stacks[s.stack].f[f][state.month][slot()] / 5)); else m.color.copy(WALL); m.emissive.setHex(s.stack === state.selected ? 0x0d5a62 : 0); }); }
  let drawn = -1;
  function setSun(month, minutes) {
    state.month = month; state.minutes = minutes;
    if (drawn !== month) { drawn = month; pathG.clear(); for (let t = 420; t <= 1140; t += 15) { const q = sunPos(site.lat, site.lon, site.tz, month, 21, t); if (q.alt < 0) continue; const d = new THREE.Mesh(dotG, t < 780 ? am : pm); d.position.copy(sky(q)); pathG.add(d); } }
    const q = sunPos(site.lat, site.lon, site.tz, month, 21, minutes), a = THREE.MathUtils.degToRad(Math.max(q.alt, 1)), v = dirOf(q.az), day = THREE.MathUtils.clamp((q.alt + 1) / 14, 0, 1);
    sun.position.set(v.x * Math.cos(a), Math.sin(a), v.z * Math.cos(a)).multiplyScalar(800);
    sun.intensity = 2.7 * day; sun.color.setHSL(0.09, 0.2 + 0.6 * (1 - Math.min(1, Math.max(q.alt, 0) / 40)), 0.64 + 0.22 * Math.min(1, Math.max(q.alt, 0) / 40)); hemi.intensity = 0.6 + 1.0 * day;
    disc.visible = q.alt > -1; disc.position.copy(sky(q)); sunTag.p.copy(sky(q)).add(new THREE.Vector3(0, 20, 0)); sunTag.el.textContent = q.alt > 0 ? (minutes < 780 ? 'Morning sun' : 'Afternoon sun') : 'Sun below the horizon'; sunTag.el.classList.toggle('pm', minutes >= 780);
    recolour(); renderer.shadowMap.needsUpdate = true; render(); return q;
  }
  const DIR = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  function describe(id) {
    const s = site.stacks.find(t => t.stack === id), d = sunData.stacks[id]; if (!s) return null;
    const top = d.face.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).filter((x, i) => x[0] > 0.18 && i < 2).map(x => DIR[x[1]]);
    const row = d.f[Math.floor(d.f.length / 2)][state.month], hrs = (a, b) => [...row.slice(a, b)].filter(c => +c >= 2).length / 2;
    return { stack: id, block: s.block, facing: top, morning: hrs(0, 12), afternoon: hrs(12, 25), now: +row[slot()] };
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; }); renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const r = renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(pick, false)[0]; select(h ? h.object.userData.stack : null); });
  function select(id) { state.selected = id; recolour(); render(); if (opts.onSelect) opts.onSelect(id); }

  /* ---- camera ---- */
  const aspect = () => (container.clientWidth || 1) / (container.clientHeight || 1); let tween = 0, req = 0, dead = false;
  function go(pos, tgt, ms = 700) { const p = camera.position.clone(), t = controls.target.clone(), s = performance.now(), my = ++tween; const f = n => { if (my !== tween || dead) return; const k = Math.min(1, (n - s) / ms), e = k * k * (3 - 2 * k); camera.position.lerpVectors(p, pos, e); controls.target.lerpVectors(t, tgt, e); controls.update(); render(); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
  const dist = () => 560 * Math.max(1, 1.75 / aspect()) * (aspect() < 1.2 ? 0.78 : 1), T0 = new THREE.Vector3(18, 22, 4), homePos = () => T0.clone().add(new THREE.Vector3(0.3, 0.6, 0.76).normalize().multiplyScalar(dist()));
  function render() { if (req || dead) return; req = requestAnimationFrame(() => { req = 0; renderer.render(scene, camera); place(); }); }
  const v3 = new THREE.Vector3();
  function place() { // nearer-to-important labels win; anything that would overlap is hidden
    const w = container.clientWidth, h = container.clientHeight, taken = [[0, 0, Math.min(w, 420), opts.topInset || 0]];
    for (const l of [...labels].sort((a, b) => a.rank - b.rank)) {
      v3.copy(l.p).project(camera); let x = (v3.x * .5 + .5) * w, y = (.5 - v3.y * .5) * h, on = v3.z < 1 && !!l.el.textContent && (!l.kind || showKind[l.kind]) && !(showKind.fac && l.always && l !== sunTag) && !(phone && l.kind === 'place' && !l.phone);
      if (!l.always && (x < 0 || x > w || y < 0 || y > h)) on = false;
      if (on) { l.el.style.display = ''; const a = l.el.offsetWidth / 2 + 5, b = l.el.offsetHeight / 2 + 4; if (l.always) { x = Math.min(w - a, Math.max(a, x)); y = Math.min(h - b, Math.max(b + (opts.topInset || 0), y)); } const R = [x - a, y - b, x + a, y + b]; if (taken.some(t => R[0] < t[2] && R[2] > t[0] && R[1] < t[3] && R[3] > t[1])) on = false; else taken.push(R); }
      l.el.style.display = on ? '' : 'none'; if (on) l.el.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px)`;
    }
  }
  controls.addEventListener('change', render); (function loop() { if (dead) return; controls.update(); requestAnimationFrame(loop); })();
  const ro = new ResizeObserver(() => { const w = container.clientWidth || 1, h = container.clientHeight || 1; renderer.setSize(w, h, false); renderer.domElement.style.width = renderer.domElement.style.height = '100%'; camera.aspect = w / h; camera.updateProjectionMatrix(); render(); }); ro.observe(container);
  camera.aspect = aspect(); camera.position.copy(homePos()); controls.target.copy(T0); controls.update(); setSun(state.month, state.minutes);
  return {
    camera, controls, state, setSun, select, describe, renderer,
    home() { go(homePos(), T0); }, top() { go(T0.clone().add(new THREE.Vector3(0, dist() * 1.05, 1)), T0); },
    deck() { go(new THREE.Vector3(12, 150, 205).multiplyScalar(Math.max(1, 1.35 / aspect())), new THREE.Vector3(4, 14, 4)); }, gate() { const g = site.labels.find(l => l.kind === 'gate'), t = at(...g.at, 6); go(t.clone().add(new THREE.Vector3(30, 150, -72)), t); },
    turn(d) { const o = camera.position.clone().sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(d)); go(controls.target.clone().add(o), controls.target.clone(), 450); },
    zoom(k) { const o = camera.position.clone().sub(controls.target); go(controls.target.clone().add(o.setLength(Math.max(70, Math.min(1300, o.length() * k)))), controls.target.clone(), 300); },
    setLabels(kind, on) { showKind[kind] = on; render(); }, setColour(on) { state.colour = on; recolour(); render(); },
    dispose() { dead = true; ro.disconnect(); controls.dispose(); scene.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => { m.map?.dispose(); m.dispose(); }); }); renderer.dispose(); renderer.forceContextLoss?.(); renderer.domElement.remove(); layer.remove(); },
  };
}
