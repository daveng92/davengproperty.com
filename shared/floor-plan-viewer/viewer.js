/*
 * Floor plan 3D viewer (shared, reusable across developments).
 *
 * Turns a traced floor plan (geometry JSON, see docs/NEW_DEVELOPMENT_RUNBOOK.md and
 * shared/floor-plan-viewer/SCHEMA.md) into an interactive 3D dollhouse model.
 * Geometry is data, styling lives here, so the same engine renders every development.
 *
 * Plan coordinates: metres, x to the right and y downwards, exactly as read off the
 * official plan. World: x = plan x, z = plan y, y = up.
 *
 * Usage:
 *   import { mountViewer, webglAvailable } from './viewer.js';
 *   const v = await mountViewer(el, geometry, { furnished: true, onRoomSelect(room) {} });
 *   v.setMode('iso' | 'top'); v.reset(); v.focusRoom(id); v.setFurnished(bool);
 *   v.setWalls('low' | 'full'); v.dispose();
 */
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { buildFurniture } from './furniture.js';

export const ROOM_COLOURS = {
  living: 0xe9dfcf, dining: 0xe9dfcf, kitchen: 0xdfe3e6, bedroom: 0xe6d6bf,
  master: 0xe2d0b5, bath: 0xd9e4ea, study: 0xe5dccb, balcony: 0xd3d6cf,
  yard: 0xd7dbd6, utility: 0xd7dbd6, store: 0xd9d6cf, foyer: 0xe9dfcf,
  corridor: 0xebe3d6, ledge: 0xc9ccc8, planter: 0xcfd8c6, other: 0xe3ded6,
};
const WALL = 0xf6f3ee, WALL_TOP = 0x3b4150, GLASS = 0x9fc3d9, FRAME = 0x6b7280;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

function polyArea(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]);
  return Math.abs(a / 2);
}
function centroid(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const f = p[j][0] * p[i][1] - p[i][0] * p[j][1];
    a += f; cx += (p[j][0] + p[i][0]) * f; cy += (p[j][1] + p[i][1]) * f;
  }
  if (Math.abs(a) < 1e-9) return [p[0][0], p[0][1]];
  return [cx / (3 * a), cy / (3 * a)];
}
function bbox(points) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  return b;
}

/* A horizontal box between two plan points: wall pieces, frames, glass. */
function segBox(a, b, thick, y0, y1, mat, ext = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  if (len < 1e-6 || y1 - y0 < 1e-4) return null;
  const g = new THREE.BoxGeometry(len + ext * 2, y1 - y0, thick);
  const m = new THREE.Mesh(g, mat);
  m.position.set((a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2);
  m.rotation.y = -Math.atan2(dy, dx);
  return m;
}

export async function mountViewer(container, geo, opts = {}) {
  if (!webglAvailable()) throw new Error('webgl-unavailable');
  const H = geo.wallHeight || 2.8;
  const LOW = opts.lowWallHeight || 1.25;
  const state = { furnished: opts.furnished !== false, walls: opts.walls || 'low', selected: null, mode: 'iso' };

  /* ---------- renderer, scene, camera ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = opts.shadows !== false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
  controls.screenSpacePanning = true;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d2c5, 1.35));
  const sun = new THREE.DirectionalLight(0xfff4e5, 1.6);
  scene.add(sun, sun.target);

  /* ---------- geometry ---------- */
  const allPts = [];
  geo.rooms.forEach(r => r.polygon.forEach(p => allPts.push(p)));
  (geo.walls || []).forEach(w => { allPts.push(w.a, w.b); });
  (geo.solids || []).forEach(sd => sd.polygon.forEach(p => allPts.push(p)));
  const bb = bbox(allPts);
  const cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2;
  const span = Math.max(bb[2] - bb[0], bb[3] - bb[1]);
  const root = new THREE.Group();
  root.position.set(-cx, 0, -cz);
  scene.add(root);

  sun.position.set(span * 0.6, span * 1.4, span * 0.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.5, far: span * 4 });
  sun.shadow.bias = -0.0008;
  sun.shadow.radius = 4;

  // base plate under the unit so it reads as one object
  const plate = new THREE.Mesh(new THREE.BoxGeometry(bb[2] - bb[0] + 0.6, 0.12, bb[3] - bb[1] + 0.6),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }));
  plate.position.set(cx, -0.07, cz);
  plate.receiveShadow = true;
  root.add(plate);

  const floors = [];
  for (const room of geo.rooms) {
    const shape = new THREE.Shape(room.polygon.map(([x, y]) => new THREE.Vector2(x, -y)));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const colour = ROOM_COLOURS[room.kind] ?? ROOM_COLOURS.other;
    const mat = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.92, emissive: 0x000000 });
    const m = new THREE.Mesh(g, mat);
    m.position.y = room.kind === 'balcony' || room.kind === 'ledge' || room.kind === 'yard' ? -0.02 : 0;
    m.receiveShadow = true;
    m.userData.room = room;
    room._centroid = centroid(room.polygon);
    room._area = polyArea(room.polygon);
    root.add(m);
    floors.push(m);
  }

  const wallMat = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.85 });
  const topMat = new THREE.MeshStandardMaterial({ color: WALL_TOP, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: GLASS, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35 });
  const frameMat = new THREE.MeshStandardMaterial({ color: FRAME, roughness: 0.6 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xb08d63, roughness: 0.7 });
  const wallsGroup = new THREE.Group();
  root.add(wallsGroup);

  function buildWalls() {
    wallsGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    wallsGroup.clear();
    const top = state.walls === 'low' ? LOW : H, cutTop = top;
    (geo.walls || []).forEach((w, wi) => {
      const t = w.thickness ?? (w.kind === 'external' ? 0.2 : 0.1);
      const wallTop = w.kind === 'parapet' ? Math.min(w.height ?? 1.1, top) : Math.min(w.height ?? H, top);
      const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], len = Math.hypot(dx, dy);
      const ux = dx / len, uy = dy / len;
      const at = d => [w.a[0] + ux * d, w.a[1] + uy * d];
      const ops = (geo.openings || []).filter(o => o.wall === wi || (w.id != null && o.wall === w.id)).map(o => ({ ...o, s: o.at, e: o.at + o.width })).sort((p, q) => p.s - q.s);
      let cur = 0;
      const solid = (s, e, y0, y1) => {
        const piece = segBox(at(s), at(e), t, y0, y1, wallMat, s === 0 || e === len ? t / 2 : 0);
        if (piece) { piece.castShadow = true; piece.receiveShadow = true; wallsGroup.add(piece); }
        if (y1 >= wallTop - 1e-6) { const cap = segBox(at(s), at(e), t + 0.002, y1 - 0.004, y1 + 0.004, topMat, s === 0 || e === len ? t / 2 : 0); if (cap) wallsGroup.add(cap); }
      };
      for (const o of ops) {
        if (o.s > cur) solid(cur, o.s, 0, wallTop);
        const sill = o.kind === 'window' ? (o.sill ?? 0.9) : 0;
        const head = Math.min(o.head ?? 2.1, H);
        if (sill > 0) solid(o.s, o.e, 0, Math.min(sill, wallTop));
        if (head < wallTop) solid(o.s, o.e, head, wallTop);
        // glazing / door leaf, cut at the current wall top
        const gTop = Math.min(head, wallTop);
        if ((o.kind === 'window' || o.kind === 'sliding') && gTop > sill) {
          const gl = segBox(at(o.s), at(o.e), 0.02, sill, gTop, glassMat);
          if (gl) wallsGroup.add(gl);
          const sillBar = segBox(at(o.s), at(o.e), t * 0.9, sill, sill + 0.03, frameMat);
          if (sillBar) wallsGroup.add(sillBar);
        }
        if (o.kind === 'door' && o.swing !== 'none') {
          // door leaf drawn ajar at about 30 degrees from the wall, hinged at s (or e if hinge = 'end')
          const leafLen = o.width - 0.04, hingeEnd = o.hinge === 'end';
          const h0 = at(hingeEnd ? o.e : o.s);
          const sign = (o.swing === 'left' ? -1 : 1) * (hingeEnd ? -1 : 1);
          const ang = Math.atan2(uy, ux) + sign * THREE.MathUtils.degToRad(60);
          const dir = hingeEnd ? -1 : 1;
          const tip = [h0[0] + Math.cos(ang) * leafLen * dir, h0[1] + Math.sin(ang) * leafLen * dir];
          const leaf = segBox(h0, tip, 0.04, 0, Math.min(2.05, wallTop), doorMat);
          if (leaf) { leaf.castShadow = true; wallsGroup.add(leaf); }
        }
        cur = Math.max(cur, o.e);
      }
      if (cur < len) solid(cur, len, 0, wallTop);
    });
    // walls taken straight from the official drawing: polygons extruded to the wall height
    for (const sd of geo.solids || []) {
      const top = sd.kind === 'parapet' ? Math.min(sd.height ?? 1.1, cutTop) : Math.min(sd.height ?? H, cutTop);
      const shape = new THREE.Shape(sd.polygon.map(([x, y]) => new THREE.Vector2(x, -y)));
      for (const h of sd.holes || []) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, -y))));
      const g = new THREE.ExtrudeGeometry(shape, { depth: top, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, [topMat, wallMat]);
      m.castShadow = true; m.receiveShadow = true;
      wallsGroup.add(m);
    }
    // what fills the gaps between those walls: windows (sill + glass + head), doors (lintel + leaf), sliding doors
    for (const gp of geo.gaps || []) {
      const t = gp.thickness ?? 0.1, a = gp.a, b = gp.b;
      const sill = gp.kind === 'window' ? (gp.sill ?? 0.9) : 0;
      const head = Math.min(gp.head ?? (gp.kind === 'sliding' ? 2.4 : 2.1), H);
      const add = (y0, y1, mat, th = t) => { const piece = segBox(a, b, th, y0, Math.min(y1, cutTop), mat); if (piece) { piece.castShadow = mat !== glassMat; wallsGroup.add(piece); } };
      if (gp.kind === 'parapet') { add(0, gp.height ?? 1.0, gp.glass ? glassMat : wallMat); continue; }
      if (sill > 0) add(0, sill, wallMat);
      if (head < cutTop) add(head, H, wallMat);
      if (gp.kind === 'window' || gp.kind === 'sliding') { add(sill, head, glassMat, 0.02); add(sill, sill + 0.03, frameMat, t * 0.9); }
      if (gp.kind === 'door' && gp.leaf !== false) {
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
        const hinge = gp.hinge === 'b' ? b : a, dir = gp.hinge === 'b' ? -1 : 1;
        let nx = -uy, ny = ux; // pick the side the door opens into
        if (gp.into) { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if ((gp.into[0] - mx) * nx + (gp.into[1] - my) * ny < 0) { nx = -nx; ny = -ny; } }
        const c = Math.cos(THREE.MathUtils.degToRad(60)), sn = Math.sin(THREE.MathUtils.degToRad(60)), L = len - 0.04;
        const tip = [hinge[0] + (ux * dir * c + nx * sn) * L, hinge[1] + (uy * dir * c + ny * sn) * L];
        const leaf = segBox(hinge, tip, 0.04, 0, Math.min(2.05, cutTop), doorMat);
        if (leaf) { leaf.castShadow = true; wallsGroup.add(leaf); }
      }
    }
  }
  buildWalls();

  const furnGroup = new THREE.Group();
  root.add(furnGroup);
  function buildFurn() {
    furnGroup.clear();
    if (!state.furnished) return;
    for (const item of geo.furniture || []) {
      const obj = buildFurniture(THREE, item, { maxHeight: state.walls === 'low' ? LOW + 0.05 : Infinity });
      if (!obj) continue;
      obj.position.set(item.x, 0, item.y);
      obj.rotation.y = -THREE.MathUtils.degToRad(item.rot || 0);
      obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      furnGroup.add(obj);
    }
  }
  buildFurn();

  /* ---------- labels (HTML overlay, cheap and crisp) ---------- */
  const labelLayer = document.createElement('div');
  labelLayer.className = 'fpv-labels';
  labelLayer.setAttribute('aria-hidden', 'true');
  container.appendChild(labelLayer);
  const labels = geo.rooms.filter(r => r.label !== false && r.name).map(r => {
    const el = document.createElement('div');
    el.className = 'fpv-label';
    el.textContent = r.name;
    labelLayer.appendChild(el);
    return { el, r, v: new THREE.Vector3() };
  });

  /* ---------- camera helpers ---------- */
  const tw = { active: false };
  function setView(pos, target, ms = 650) {
    const p0 = camera.position.clone(), t0 = controls.target.clone(), t = performance.now();
    if (ms <= 0) { camera.position.copy(pos); controls.target.copy(target); controls.update(); render(); return; }
    tw.active = true;
    const step = now => {
      const k = Math.min(1, (now - t) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      camera.position.lerpVectors(p0, pos, e);
      controls.target.lerpVectors(t0, target, e);
      controls.update(); render();
      if (k < 1) requestAnimationFrame(step); else tw.active = false;
    };
    requestAnimationFrame(step);
  }
  const cam = geo.camera || {};
  // distance at which a sphere of radius r fits the view, whatever the screen shape
  const radius = 0.5 * Math.hypot(bb[2] - bb[0], bb[3] - bb[1]) + 0.4;
  function fitDistance(r, margin = 1.08) {
    const v = THREE.MathUtils.degToRad(camera.fov) / 2, h = Math.atan(Math.tan(v) * aspect());
    return (r / Math.sin(Math.min(v, h))) * margin;
  }
  // distance at which the model's box (footprint x lower walls) just fits when seen from this angle:
  // tighter than the sphere for the angled view, so large layouts are not shown tiny
  function boxFit(az, el, margin = 1.0) {
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right).normalize();
    const v = THREE.MathUtils.degToRad(camera.fov) / 2, tv = Math.tan(v), th = tv * aspect();
    const hw = (bb[2] - bb[0]) / 2 + 0.3, hd = (bb[3] - bb[1]) / 2 + 0.3, hy = H * 0.5;
    let d = 0;
    for (const x of [-hw, hw]) for (const z of [-hd, hd]) for (const y of [0, hy]) {
      const p = new THREE.Vector3(x, y, z), depth = p.dot(dir);
      d = Math.max(d, depth + Math.abs(p.dot(right)) / th, depth + Math.abs(p.dot(up)) / tv);
    }
    return Math.min(d * 1.06 * margin, fitDistance(radius, margin));
  }
  function isoPose() {
    const az = THREE.MathUtils.degToRad(cam.azimuthDeg ?? 35), el = THREE.MathUtils.degToRad(cam.elevationDeg ?? 52);
    const fit = boxFit(az, el, cam.distanceFactor ?? 1.0);
    return new THREE.Vector3(Math.sin(az) * Math.cos(el) * fit, Math.sin(el) * fit, Math.cos(az) * Math.cos(el) * fit);
  }
  function topPose() {
    const w = (bb[2] - bb[0]) / 2 + 0.4, d = (bb[3] - bb[1]) / 2 + 0.4;
    const v = THREE.MathUtils.degToRad(camera.fov) / 2;
    const fit = Math.max(d / Math.tan(v), w / (Math.tan(v) * aspect())) * 1.06 + H;
    return new THREE.Vector3(0, fit, 0.001);
  }
  const origin = new THREE.Vector3(0, 0, 0);

  /* ---------- picking ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  const onDown = e => { down = { x: e.clientX, y: e.clientY }; };
  const onUp = e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
    down = null;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(floors, false)[0];
    select(hit ? hit.object.userData.room.id : null, true);
  };
  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointerup', onUp);

  function select(id, fromPick) {
    state.selected = id;
    for (const f of floors) f.material.emissive.setHex(f.userData.room.id === id ? 0x2a1d05 : 0x000000);
    labels.forEach(l => l.el.classList.toggle('is-on', l.r.id === id));
    render();
    const room = geo.rooms.find(r => r.id === id) || null;
    if (opts.onRoomSelect) opts.onRoomSelect(room, fromPick);
  }

  function focusRoom(id) {
    const room = geo.rooms.find(r => r.id === id);
    if (!room) return;
    select(id, false);
    const [rx, ry] = room._centroid;
    const b = bbox(room.polygon), s = Math.max(b[2] - b[0], b[3] - b[1], 2.4);
    const target = new THREE.Vector3(rx - cx, 0.4, ry - cz);
    const dir = camera.position.clone().sub(controls.target).normalize();
    if (dir.y < 0.55) { dir.y = 0.75; dir.normalize(); }
    setView(target.clone().add(dir.multiplyScalar(s * 2.6)), target);
    state.mode = 'room';
  }

  /* ---------- render loop (on demand) ---------- */
  function aspect() { const w = container.clientWidth || 1, h = container.clientHeight || 1; return w / h; }
  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h; camera.updateProjectionMatrix();
    controls.minDistance = 1.5; controls.maxDistance = fitDistance(radius) * 2.5;
    render();
  }
  function placeLabels() {
    const w = container.clientWidth, h = container.clientHeight;
    for (const l of labels) {
      const [x, y] = l.r.labelAt || l.r._centroid;
      l.v.set(x - cx, 0.15, y - cz).project(camera);
      const vis = l.v.z < 1 && Math.abs(l.v.x) < 1.05 && Math.abs(l.v.y) < 1.05;
      l.el.style.display = vis ? '' : 'none';
      if (vis) l.el.style.transform = `translate(-50%,-50%) translate(${(l.v.x * 0.5 + 0.5) * w}px,${(-l.v.y * 0.5 + 0.5) * h}px)`;
    }
  }
  let frameReq = 0;
  function render() {
    if (frameReq) return;
    frameReq = requestAnimationFrame(() => { frameReq = 0; renderer.render(scene, camera); placeLabels(); });
  }
  controls.addEventListener('change', render);
  let damp = 0;
  const loop = () => { if (disposed) return; controls.update(); damp = requestAnimationFrame(loop); };
  let disposed = false;
  loop();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  resize();
  setView(isoPose(), origin, 0);

  const api = {
    THREE, scene, camera, controls, renderer,
    setMode(mode) {
      state.mode = mode;
      if (mode === 'top') { setView(topPose(), origin); }
      else { setView(isoPose(), origin); }
    },
    reset() { select(null, false); state.mode = 'iso'; setView(isoPose(), origin); },
    focusRoom,
    select: id => select(id, false),
    setFurnished(on) { state.furnished = !!on; buildFurn(); render(); },
    setWalls(mode) { state.walls = mode === 'full' ? 'full' : 'low'; buildWalls(); buildFurn(); render(); },
    /* Orbit the camera around the model; used by the video capture script. t in [0,1]. */
    orbitTo(azDeg, elDeg, distFactor) {
      const az = THREE.MathUtils.degToRad(azDeg), el = THREE.MathUtils.degToRad(elDeg);
      const fit = fitDistance(radius, distFactor ?? cam.distanceFactor ?? 1.0);
      camera.position.set(Math.sin(az) * Math.cos(el) * fit, Math.sin(el) * fit, Math.cos(az) * Math.cos(el) * fit);
      controls.target.set(0, 0, 0); controls.update();
      renderer.render(scene, camera); placeLabels();
    },
    renderNow() { renderer.render(scene, camera); placeLabels(); },
    state,
    dispose() {
      disposed = true; cancelAnimationFrame(damp); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); });
      renderer.dispose(); renderer.forceContextLoss?.();
      renderer.domElement.remove(); labelLayer.remove();
    },
  };
  return api;
}
