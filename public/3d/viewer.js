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
import { buildFurniture, DEFAULT_SIZES } from './furniture.js';

export const ROOM_COLOURS = {
  living: 0xe9dfcf, dining: 0xe9dfcf, kitchen: 0xdfe3e6, bedroom: 0xe6d6bf,
  master: 0xe2d0b5, bath: 0xd9e4ea, study: 0xe5dccb, balcony: 0xd3d6cf,
  yard: 0xd7dbd6, utility: 0xd7dbd6, store: 0xd9d6cf, foyer: 0xe9dfcf,
  corridor: 0xebe3d6, ledge: 0xc9ccc8, planter: 0xcfd8c6, other: 0xe3ded6,
};
let FINISHES = null;
function finishes(T) {
  if (FINISHES) return FINISHES;
  const mk = (size, metres, draw) => {
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / metres, 1 / metres); t.anisotropy = 4;
    if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace; return t;
  };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const veins = (g, s, n, col) => { for (let i = 0; i < n; i++) { g.strokeStyle = col(rnd()); g.lineWidth = 0.5 + rnd() * 2.2; g.beginPath();
    let x = rnd() * s, y = rnd() * s; g.moveTo(x, y); for (let k = 0; k < 14; k++) { x += (rnd() - 0.3) * s * 0.12; y += (rnd() - 0.5) * s * 0.09; g.lineTo(x, y); } g.stroke(); } };
  const clouds = (g, s, n, col) => { for (let i = 0; i < n; i++) { const x = rnd() * s, y = rnd() * s, r = s * (0.05 + rnd() * 0.2);
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col(rnd())); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); } };
  FINISHES = {
    // 600 x 1200 mm light stone porcelain tiles (texture = 1.2 m square: two tiles)
    stone: mk(512, 1.2, (g, s) => { g.fillStyle = '#dcd7cf'; g.fillRect(0, 0, s, s);
      clouds(g, s, 40, v => `rgba(${v < .5 ? '255,255,255' : '170,162,150'},0.10)`); veins(g, s, 10, v => `rgba(150,140,128,${0.05 + v * 0.08})`);
      g.strokeStyle = 'rgba(120,112,100,0.45)'; g.lineWidth = 1.2; g.strokeRect(0.5, 0.5, s / 2 - 1, s - 1); g.strokeRect(s / 2 + 0.5, 0.5, s / 2 - 1, s - 1); }),
    // light oak planks 180 mm wide (texture = 1.44 m square)
    oak: mk(512, 1.44, (g, s) => { const pw = s / 8;
      for (let i = 0; i < 8; i++) { const base = 196 + Math.round((rnd() - 0.5) * 18); g.fillStyle = `rgb(${base},${base - 26},${base - 60})`; g.fillRect(i * pw, 0, pw, s);
        for (let k = 0; k < 9; k++) { g.strokeStyle = `rgba(120,85,45,${0.05 + rnd() * 0.08})`; g.lineWidth = 0.6 + rnd(); const x = i * pw + rnd() * pw; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 4, s / 3, x - 4, s * 2 / 3, x + 2, s); g.stroke(); }
        g.fillStyle = 'rgba(90,60,30,0.35)'; g.fillRect(i * pw, 0, 1.2, s); const j = rnd() * s; g.fillRect(i * pw, j, pw, 1.2); } }),
    // grey marble 600 mm tiles, floor
    marble: mk(512, 1.2, (g, s) => { g.fillStyle = '#c9c4bd'; g.fillRect(0, 0, s, s);
      clouds(g, s, 50, v => `rgba(${v < .5 ? '240,238,234' : '140,134,126'},0.16)`); veins(g, s, 18, v => `rgba(${v < .5 ? '250,250,248' : '110,104,98'},${0.12 + v * 0.15})`);
      g.strokeStyle = 'rgba(100,95,90,0.35)'; g.lineWidth = 1; for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * s / 2, 0); g.lineTo(i * s / 2, s); g.stroke(); g.beginPath(); g.moveTo(0, i * s / 2); g.lineTo(s, i * s / 2); g.stroke(); } }),
    // grey marble large slabs on bathroom walls
    marbleWall: mk(512, 1.6, (g, s) => { g.fillStyle = '#cfcac3'; g.fillRect(0, 0, s, s);
      clouds(g, s, 60, v => `rgba(${v < .5 ? '245,243,240' : '135,128,120'},0.15)`); veins(g, s, 22, v => `rgba(${v < .5 ? '252,252,250' : '105,100,94'},${0.12 + v * 0.16})`); }),
    // balcony: grey timber-look tiles
    deck: mk(256, 1.2, (g, s) => { const pw = s / 6; for (let i = 0; i < 6; i++) { const b = 150 + Math.round((rnd() - .5) * 16); g.fillStyle = `rgb(${b},${b - 8},${b - 18})`; g.fillRect(0, i * pw, s, pw); g.fillStyle = 'rgba(60,50,40,0.4)'; g.fillRect(0, i * pw, s, 1); } }),
  };
  return FINISHES;
}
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

  const hemi = new THREE.HemisphereLight(0xffffff, 0xd9d2c5, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e5, 1.6);
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xdfe9f5, 0); fill.position.set(1, 0.4, 0.45); scene.add(fill);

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
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(span * 4, span * 4).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ color: 0x3a2a1c, opacity: 0.2 }));
  plate.position.set(cx, -0.03, cz);
  plate.receiveShadow = true;
  root.add(plate);

  /* finishes after the developer's interior design ("Serene Sanctuary"): light stone tiles in living areas and kitchen,
     light oak in bedrooms, grey marble in bathrooms. Illustrative only. */
  const FIN = finishes(THREE);
  const finishFor = kind => ({ bedroom: FIN.oak, master: FIN.oak, study: FIN.oak, bath: FIN.marble, balcony: FIN.deck })[kind]
    || (['living', 'dining', 'kitchen', 'foyer', 'corridor', 'other'].includes(kind) ? FIN.stone : null);
  const floors = [];
  for (const room of geo.rooms) {
    const shape = new THREE.Shape(room.polygon.map(([x, y]) => new THREE.Vector2(x, -y)));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const colour = ROOM_COLOURS[room.kind] ?? ROOM_COLOURS.other;
    const fin = finishFor(room.kind);
    const mat = fin ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: fin, roughness: room.kind === 'bath' ? 0.35 : 0.7, emissive: 0x000000 })
      : new THREE.MeshStandardMaterial({ color: colour, roughness: 0.92, emissive: 0x000000 });
    const m = new THREE.Mesh(g, mat);
    m.position.y = room.kind === 'balcony' || room.kind === 'ledge' || room.kind === 'yard' ? -0.008 : 0;
    m.receiveShadow = true;
    m.userData.room = room;
    room._centroid = centroid(room.polygon);
    room._area = polyArea(room.polygon);
    root.add(m);
    floors.push(m);
  }

  for (const g of geo.gaps || []) {
    const strip = segBox(g.a, g.b, g.kind === 'window' ? 0.16 : 0.3, -0.02, -0.003, new THREE.MeshStandardMaterial({ color: 0xffffff, map: FIN.stone, roughness: 0.7 }));
    if (strip) { strip.receiveShadow = true; root.add(strip); }
  }

  // marble wall cladding inside bathrooms (skips the stretches where a door or opening is)
  const cladMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: FIN.marbleWall, roughness: 0.3 });
  const clad = new THREE.Group(); root.add(clad);
  const openings = (geo.gaps || []).filter(g => g.kind === 'door' || g.kind === 'opening' || g.kind === 'sliding');
  function buildClad(top) {
    clad.clear();
    for (const room of geo.rooms) {
      if (room.kind !== 'bath') continue;
      const P = room.polygon, n = P.length;
      const pip = (x, y) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
      for (let i = 0; i < n; i++) {
        const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.15) continue;
        const ux = dx / L, uy = dy / L;
        // stretches of this edge covered by a door/opening (gap line parallel and within 0.25 m)
        const cuts = [];
        for (const g of openings) {
          const gx = g.b[0] - g.a[0], gy = g.b[1] - g.a[1], gl = Math.hypot(gx, gy); if (gl < 0.1) continue;
          if (Math.abs((gx * ux + gy * uy) / gl) < 0.95) continue;
          const off = Math.abs((g.a[0] - a[0]) * uy - (g.a[1] - a[1]) * ux); if (off > 0.25) continue;
          const t1 = (g.a[0] - a[0]) * ux + (g.a[1] - a[1]) * uy, t2 = (g.b[0] - a[0]) * ux + (g.b[1] - a[1]) * uy;
          cuts.push([Math.min(t1, t2) - 0.03, Math.max(t1, t2) + 0.03]);
        }
        cuts.sort((p, q) => p[0] - q[0]);
        const parts = []; let t = 0;
        for (const [c0, c1] of cuts) { if (c0 > t) parts.push([t, Math.min(c0, L)]); t = Math.max(t, c1); }
        if (t < L) parts.push([t, L]);
        let nx = -uy, ny = ux;  // inward normal: flip if it points out of the room
        { const mx0 = a[0] + dx / 2 + nx * 0.05, my0 = a[1] + dy / 2 + ny * 0.05; if (!pip(mx0, my0)) { nx = -nx; ny = -ny; } }
        for (const [t0, t1] of parts) {
          const w = t1 - t0; if (w < 0.08) continue;
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, top), cladMat);
          const mx = a[0] + ux * (t0 + w / 2) + nx * 0.006, my = a[1] + uy * (t0 + w / 2) + ny * 0.006;
          pl.position.set(mx, top / 2, my);
          pl.rotation.y = Math.atan2(nx, ny);
          pl.receiveShadow = true; clad.add(pl);
        }
      }
    }
  }

  const wallMat = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.85 });
  const topMat = new THREE.MeshStandardMaterial({ color: WALL_TOP, roughness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({ color: GLASS, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35 });
  const frameMat = new THREE.MeshStandardMaterial({ color: FRAME, roughness: 0.6 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4c, roughness: 0.6 });
  const wallsGroup = new THREE.Group();
  root.add(wallsGroup);

  function buildWalls() {
    wallsGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    wallsGroup.clear();
    const top = state.walls === 'low' ? LOW : H, cutTop = top;
    buildClad(top);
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
      const add = (y0, y1, mat, th = t) => { const piece = segBox(a, b, th, y0, Math.min(y1, cutTop), mat); if (piece) { piece.castShadow = mat !== glassMat; piece.receiveShadow = mat !== glassMat; wallsGroup.add(piece); } };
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
  // room names: by default only the room under the pointer (or the selected room) is named, so names never cover the layout
  labelLayer.className = 'fpv-labels' + (opts.labels === 'always' ? '' : ' rooms-hover');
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
      if (!tw.active) return;  // cancelled (e.g. walk-through started)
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
    if (walk.on) { if (hit) walkTo(hit.point.x + cx, hit.point.z + cz); return; }
    select(hit ? hit.object.userData.room.id : null, true);
  };
  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointerup', onUp);
  // hover: name the room under the mouse and tint its floor slightly
  let hovered = null;
  function setHover(id) {
    if (id === hovered) return; hovered = id;
    labels.forEach(l => l.el.classList.toggle('is-hover', l.r.id === id));
    for (const f of floors) if (f.userData.room.id !== state.selected) f.material.emissive.setHex(f.userData.room.id === id ? 0x15100a : 0x000000);
    renderer.domElement.style.cursor = id ? 'pointer' : '';
    render();
  }
  const onHover = e => {
    if (e.pointerType === 'touch' || e.buttons || walk.on) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(floors, false)[0];
    setHover(hit && hit.object.userData.room.label !== false ? hit.object.userData.room.id : null);
  };
  const onLeave = () => setHover(null);
  renderer.domElement.addEventListener('pointermove', onHover);
  renderer.domElement.addEventListener('pointerleave', onLeave);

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

  /* ---------- walk-through (first person, eye level) ---------- */
  // Plan coordinates throughout (x right, y down); world = (x - cx, height, y - cz).
  const EYE = 1.6, BODY = 0.18;
  const walk = { on: false, x: 0, y: 0, yaw: 0, pitch: -0.08, hold: {}, target: null, raf: 0, last: 0, saved: null, room: null };
  const solidsPolys = (geo.solids || []).map(sd => [sd.polygon, ...(sd.holes || [])]);
  const walkRooms = geo.rooms.filter(r => r.kind !== 'ledge');
  const blockers = (geo.gaps || []).filter(g => g.kind === 'window' || g.kind === 'parapet');
  const inPoly = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const inSolid = (x, y) => solidsPolys.some(([outer, ...holes]) => inPoly(x, y, outer) && !holes.some(h => inPoly(x, y, h)));
  // furniture you would walk around (rugs, showers, balcony sets and the like are left walkable)
  const SOLID_FURN = /^(bed|sofa|dining|wardrobe|kitchen|fridge|washer|vanity|wc|shoe|desk|tv|study|basin|bath)/;
  const furnRects = (geo.furniture || []).filter(f => SOLID_FURN.test(f.type)).map(f => {
    const sz = DEFAULT_SIZES[f.type] || [0.6, 0.6]; let w = f.w ?? sz[0], d = f.d ?? sz[1];
    if (((f.rot || 0) / 90) % 2 === 1) [w, d] = [d, w];
    return [f.x - w / 2, f.y - d / 2, f.x + w / 2, f.y + d / 2];
  });
  const inFurn = (x, y) => furnRects.some(([x0, y0, x1, y1]) => x > x0 - 0.08 && x < x1 + 0.08 && y > y0 - 0.08 && y < y1 + 0.08);
  const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
  const polyDist = (x, y, poly) => { if (inPoly(x, y, poly)) return 0; let d = Infinity; for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(x, y, poly[i], poly[(i + 1) % poly.length])); return d; };
  const roomAt = (x, y) => walkRooms.find(r => inPoly(x, y, r.polygon))
    || walkRooms.map(r => [r, polyDist(x, y, r.polygon)]).filter(([, d]) => d < 0.25).sort((a, b) => a[1] - b[1]).map(([r]) => r)[0] || null;  // in a doorway or window recess: nearest room
  const cross = (p, q, a, b) => { const o = (u, v, w) => Math.sign((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])); return o(p, q, a) !== o(p, q, b) && o(a, b, p) !== o(a, b, q); };
  function canStand(x, y) {
    if (!walkRooms.some(r => polyDist(x, y, r.polygon) < 0.22)) return false;          // stay inside the unit
    for (const [ox, oy] of [[0, 0], [BODY, 0], [-BODY, 0], [0, BODY], [0, -BODY]]) if (inSolid(x + ox, y + oy)) return false;
    return !(state.furnished && inFurn(x, y));
  }
  function tryMove(nx, ny) {
    // small steps so a wall is never skipped; windows and balcony railings cannot be crossed
    const dx = nx - walk.x, dy = ny - walk.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.04));
    for (let i = 1; i <= n; i++) {
      const px = walk.x + dx / n, py = walk.y + dy / n;
      const hitGap = blockers.some(g => cross([walk.x, walk.y], [px, py], g.a, g.b));
      if (hitGap) return false;
      if (canStand(px, py)) { walk.x = px; walk.y = py; continue; }
      if (canStand(px, walk.y) && !blockers.some(g => cross([walk.x, walk.y], [px, walk.y], g.a, g.b))) { walk.x = px; continue; }  // slide along walls
      if (canStand(walk.x, py) && !blockers.some(g => cross([walk.x, walk.y], [walk.x, py], g.a, g.b))) { walk.y = py; continue; }
      return false;
    }
    return true;
  }
  function placeWalkCamera() {
    camera.position.set(walk.x - cx, EYE, walk.y - cz);
    const c = Math.cos(walk.pitch);
    camera.lookAt(walk.x - cx + Math.sin(walk.yaw) * c, EYE + Math.sin(walk.pitch), walk.y - cz + Math.cos(walk.yaw) * c);
    const r = roomAt(walk.x, walk.y);
    if (r !== walk.room) { walk.room = r; if (opts.onWalkRoom) opts.onWalkRoom(r); }
    render();
  }
  function walkTick(now) {
    if (!walk.on || disposed) return;
    const dt = Math.min(0.05, (now - (walk.last || now)) / 1000); walk.last = now;
    const h = walk.hold, spd = 1.5 * dt, rot = 1.7 * dt;
    let moved = false;
    if (h.left) { walk.yaw += rot; moved = true; }
    if (h.right) { walk.yaw -= rot; moved = true; }
    const f = (h.fwd ? 1 : 0) - (h.back ? 1 : 0);
    if (f) { walk.target = null; tryMove(walk.x + Math.sin(walk.yaw) * spd * f, walk.y + Math.cos(walk.yaw) * spd * f); moved = true; }
    if (walk.target) {
      const [tx, ty] = walk.target, dx = tx - walk.x, dy = ty - walk.y, d = Math.hypot(dx, dy);
      const want = Math.atan2(dx, dy); let dd = want - walk.yaw; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
      walk.yaw += Math.sign(dd) * Math.min(Math.abs(dd), rot * 2.2);
      if (d < 0.08 || !tryMove(walk.x + dx / d * Math.min(d, spd * 1.2), walk.y + dy / d * Math.min(d, spd * 1.2))) walk.target = null;
      moved = true;
    }
    if (moved) placeWalkCamera();
    walk.raf = requestAnimationFrame(walkTick);
  }
  function walkTo(x, y) { walk.target = [x, y]; }
  function openView(x, y, prefer, room) {
    // the direction with the longest clear view (walls and windows stop it), lightly favouring `prefer`
    let best = prefer ?? 0, bestScore = -1;
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2; let d = 0.3;
      while (d < 9) { const px = x + Math.sin(a) * d, py = y + Math.cos(a) * d; if (inSolid(px, py) || !walkRooms.some(r => polyDist(px, py, r.polygon) < 0.3) || (room && polyDist(px, py, room.polygon) > 0.25)) break; d += 0.15; }
      const score = d + (prefer != null ? Math.cos(a - prefer) * 0.8 : 0);
      if (score > bestScore) { bestScore = score; best = a; }
    }
    return best;
  }
  function standIn(room) {
    // a free spot near the room's label point, facing across the room
    const [lx, ly] = room.labelAt || room._centroid;
    for (let r = 0; r < 1.6; r += 0.1) for (let a = 0; a < 6.28; a += 0.5) {
      const x = lx + Math.cos(a) * r, y = ly + Math.sin(a) * r;
      if (inPoly(x, y, room.polygon) && canStand(x, y)) return [x, y];
    }
    return null;
  }
  function startWalk() {
    if (walk.on) return;
    let x, y, yaw = 0;
    const main = (geo.gaps || []).find(g => g.main);
    if (main && main.into) {
      const mx = (main.a[0] + main.b[0]) / 2, my = (main.a[1] + main.b[1]) / 2;
      yaw = Math.atan2(main.into[0] - mx, main.into[1] - my);
      for (let d = 1.1; d < 2.6; d += 0.1) { const px = mx + Math.sin(yaw) * d, py = my + Math.cos(yaw) * d; if (canStand(px, py)) { x = px; y = py; break; } }
      if (x != null) yaw = openView(x, y, yaw);
    }
    if (x == null) { const lv = geo.rooms.find(r => r.kind === 'living') || geo.rooms[0]; [x, y] = standIn(lv) || lv._centroid; }
    walk.saved = { walls: state.walls, fov: camera.fov, near: camera.near, hemi: hemi.intensity, sun: sun.intensity, shadow: sun.castShadow, wall: wallMat.color.getHex() };
    hemi.intensity = 1.75; fill.intensity = 0.7; sun.intensity = 2.2; sun.position.set(-span * 0.3, span * 0.62, -span * 1.05); container.classList.add('is-walk'); wallMat.color.setHex(0xf3f0ea);
    Object.assign(walk, { on: true, x, y, yaw, pitch: -0.08, hold: {}, target: null, last: 0, room: undefined });
    state.mode = 'walk'; tw.active = false; controls.enabled = false;
    state.walls = 'full'; buildWalls(); buildFurn(); ceiling.visible = true; plate.visible = false;
    camera.fov = 72; camera.near = 0.05; camera.updateProjectionMatrix();
    labelLayer.style.display = 'none'; select(null, false);
    placeWalkCamera(); walk.raf = requestAnimationFrame(walkTick);
  }
  function stopWalk() {
    if (!walk.on) return;
    walk.on = false; cancelAnimationFrame(walk.raf);
    camera.fov = walk.saved.fov; camera.near = walk.saved.near; camera.updateProjectionMatrix();
    hemi.intensity = walk.saved.hemi; fill.intensity = 0; sun.intensity = walk.saved.sun; sun.position.set(span * 0.6, span * 1.4, span * 0.9); container.classList.remove('is-walk'); wallMat.color.setHex(walk.saved.wall);
    state.walls = walk.saved.walls; buildWalls(); buildFurn(); ceiling.visible = false; plate.visible = true;
    labelLayer.style.display = ''; controls.enabled = true; state.mode = 'iso';
    setView(isoPose(), origin);
  }
  // ceiling, shown only while walking (casts no shadow so rooms stay lit)
  const ceiling = new THREE.Group(); ceiling.visible = false; root.add(ceiling);
  const ceilMat = new THREE.MeshBasicMaterial({ color: 0xe9e6e0, side: THREE.DoubleSide });
  for (const room of geo.rooms) {
    if (room.kind === 'balcony' || room.kind === 'ledge') continue;
    const g = new THREE.ShapeGeometry(new THREE.Shape(room.polygon.map(([x, y]) => new THREE.Vector2(x, -y))));
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, ceilMat); m.position.y = H; ceiling.add(m);
  }
  { const slab = new THREE.Mesh(new THREE.PlaneGeometry(bb[2] - bb[0], bb[3] - bb[1]).rotateX(Math.PI / 2), ceilMat); slab.position.set(cx, H + 0.02, cz); slab.castShadow = true; ceiling.add(slab); }
  // look around by dragging (mouse or one finger); keyboard arrows / WASD to move
  let look = null;
  const onLookDown = e => { if (walk.on) look = { x: e.clientX, y: e.clientY, yaw: walk.yaw, pitch: walk.pitch }; };
  const onLookMove = e => {
    if (!walk.on || !look) return;
    const k = 2.6 / (container.clientWidth || 600);
    walk.yaw = look.yaw + (e.clientX - look.x) * k; walk.pitch = Math.max(-0.7, Math.min(0.6, look.pitch + (e.clientY - look.y) * k));
    walk.target = null; placeWalkCamera();
  };
  const onLookUp = () => { look = null; };
  renderer.domElement.addEventListener('pointerdown', onLookDown);
  window.addEventListener('pointermove', onLookMove);
  window.addEventListener('pointerup', onLookUp);
  const KEYS = { ArrowUp: 'fwd', KeyW: 'fwd', ArrowDown: 'back', KeyS: 'back', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const inStage = () => container.matches(':hover') || container.contains(document.activeElement) || !!document.fullscreenElement;
  const onKey = e => { if (!walk.on || !KEYS[e.code] || !inStage()) return; e.preventDefault(); walk.hold[KEYS[e.code]] = e.type === 'keydown'; };
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);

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
  const loop = () => { if (disposed) return; if (!walk.on) controls.update(); damp = requestAnimationFrame(loop); };
  let disposed = false;
  loop();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  resize();
  setView(isoPose(), origin, 0);

  const api = {
    THREE, scene, camera, controls, renderer,
    setMode(mode) {
      if (mode === 'walk') { startWalk(); return; }
      if (walk.on) stopWalk();
      state.mode = mode;
      if (mode === 'top') { setView(topPose(), origin); }
      else { setView(isoPose(), origin); }
    },
    showAllLabels(on) { labelLayer.classList.toggle('show-all', !!on); render(); },
    reset() { if (walk.on) { stopWalk(); return; } select(null, false); state.mode = 'iso'; setView(isoPose(), origin); },
    /* walk-through: start/stop, hold a direction ('fwd'|'back'|'left'|'right'), jump to a room, where am I */
    walk: {
      start: startWalk, stop: stopWalk,
      get on() { return walk.on; },
      hold(dir, on) { if (walk.on) walk.hold[dir] = !!on; },
      step(m) { if (walk.on) { tryMove(walk.x + Math.sin(walk.yaw) * m, walk.y + Math.cos(walk.yaw) * m); placeWalkCamera(); } },
      turn(deg) { if (walk.on) { walk.yaw += THREE.MathUtils.degToRad(deg); placeWalkCamera(); } },
      goTo(id) {
        const room = geo.rooms.find(r => r.id === id); if (!walk.on || !room) return false;
        const p = standIn(room); if (!p) return false;
        // stand at the back of the room and look towards its widest window or glass door
        const glass = (geo.gaps || []).filter(g => (g.kind === 'window' || g.kind === 'sliding') && !['kitchen', 'dining', 'corridor', 'foyer', 'bath'].includes(room.kind))
          .map(g => ({ m: [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2], w: Math.hypot(g.a[0] - g.b[0], g.a[1] - g.b[1]) }))
          .filter(g => polyDist(g.m[0], g.m[1], room.polygon) < 0.3).sort((a, b) => b.w - a.w)[0];
        if (glass) {
          const B = bbox(room.polygon); let best = null;
          for (let x = B[0] + 0.2; x < B[2]; x += 0.15) for (let y = B[1] + 0.2; y < B[3]; y += 0.15) {
            if (!inPoly(x, y, room.polygon) || !canStand(x, y)) continue;
            if ((geo.gaps || []).some(g => g.kind === 'door' && Math.hypot(x - (g.a[0] + g.b[0]) / 2, y - (g.a[1] + g.b[1]) / 2) < 1.05)) continue;  // not behind an open door
            const d = Math.hypot(x - glass.m[0], y - glass.m[1]) - Math.abs(x - (B[0] + B[2]) / 2) * 0.6 - Math.abs(y - (B[1] + B[3]) / 2) * 0.05;
            if (!best || d > best[0]) best = [d, x, y];
          }
          if (best) { walk.x = best[1]; walk.y = best[2]; walk.target = null; walk.pitch = -0.12; walk.yaw = Math.atan2(glass.m[0] - walk.x, glass.m[1] - walk.y); placeWalkCamera(); return true; }
        }
        walk.x = p[0]; walk.y = p[1]; walk.target = null;
        const [ux, uy] = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2];  // longest view, leaning towards the middle of the home
        walk.yaw = openView(p[0], p[1], Math.atan2(ux - p[0], uy - p[1]), room);
        placeWalkCamera(); return true;
      },
      rooms() { return walkRooms.filter(r => r.name && standIn(r)).map(r => ({ id: r.id, name: r.name })); },
      /* test aid: which rooms can be reached on foot from where you stand (grid search, 0.1 m) */
      reachable() {
        const sx = walk.x, sy = walk.y, seen = new Set(), key = (i, j) => i + ',' + j, q = [[0, 0]], hit = new Set();
        seen.add(key(0, 0));
        while (q.length && seen.size < 60000) {
          const [i, j] = q.shift(), x = sx + i * 0.1, y = sy + j * 0.1, r = roomAt(x, y); if (r) hit.add(r.id);
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const k = key(i + di, j + dj); if (seen.has(k)) continue; seen.add(k);
            const nx = x + di * 0.1, ny = y + dj * 0.1;
            if (canStand(nx, ny) && !blockers.some(g => cross([x, y], [nx, ny], g.a, g.b))) q.push([i + di, j + dj]);
          }
        }
        return [...hit];
      },
      /* video aid: place the walker exactly (plan metres, radians); no collision check */
      pose(x, y, yaw, pitch = walk.pitch) { if (!walk.on) return; Object.assign(walk, { x, y, yaw, pitch, target: null }); placeWalkCamera(); },
      where() { return { x: walk.x, y: walk.y, yaw: walk.yaw, room: walk.room ? walk.room.id : null }; },
    },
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
      renderer.domElement.removeEventListener('pointermove', onHover); renderer.domElement.removeEventListener('pointerleave', onLeave);
      walk.on = false; cancelAnimationFrame(walk.raf);
      renderer.domElement.removeEventListener('pointerdown', onLookDown);
      window.removeEventListener('pointermove', onLookMove); window.removeEventListener('pointerup', onLookUp);
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); });
      renderer.dispose(); renderer.forceContextLoss?.();
      renderer.domElement.remove(); labelLayer.remove();
    },
  };
  return api;
}
