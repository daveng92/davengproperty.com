/*
 * Illustrative furniture library: detailed, realistic-looking pieces at real sizes (metres), built in code
 * (no downloads). Local axes: width along x, depth along z (plan y), the "front" faces +z, the back (wall
 * side) is -z. The item is centred on (x, y) from the geometry file and turned by rot degrees (clockwise on plan).
 * Every piece is ILLUSTRATIVE ONLY and is never part of the sale; the page says so.
 *
 * Item: { type, x, y, rot, w?, d?, h?, upper?, room? }   (w/d/h override the default size)
 */

export const DEFAULT_SIZES = {
  'bed-single': [0.95, 2.0], 'bed-super-single': [1.1, 2.0], 'bed-queen': [1.6, 2.05], 'bed-king': [1.9, 2.05],
  'wardrobe': [1.8, 0.6], 'sofa-2': [1.6, 0.85], 'sofa-3': [2.1, 0.9], 'armchair': [0.8, 0.8],
  'coffee-table': [1.0, 0.55], 'tv-console': [1.8, 0.4], 'dining-4': [1.2, 0.8], 'dining-6': [1.6, 0.9],
  'desk': [1.2, 0.6], 'kitchen-run': [2.4, 0.6], 'fridge': [0.75, 0.72], 'washer': [0.6, 0.6],
  'wc': [0.4, 0.68], 'vanity': [0.8, 0.5], 'shower': [0.9, 0.9], 'bathtub': [1.6, 0.75],
  'balcony-set': [1.2, 0.7], 'plant': [0.4, 0.4], 'rug': [1.8, 1.3], 'bedside': [0.45, 0.4], 'shoe-cabinet': [1.0, 0.35],
};

/* ---------- materials and textures (made once, shared by every piece) ---------- */
let LIB = null;
function lib(T) {
  if (LIB && LIB.T === T) return LIB;
  const tex = (draw, size = 256, rep = 1) => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep);
    if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4; return t;
  };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wood = (base, dark) => tex((g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {               // long grain lines with gentle waves
      const y = rnd() * s, a = 0.05 + rnd() * 0.12, wv = 2 + rnd() * 6;
      g.strokeStyle = `rgba(${dark},${a})`; g.lineWidth = 0.6 + rnd() * 1.8; g.beginPath();
      for (let x = 0; x <= s; x += 8) g.lineTo(x, y + Math.sin(x / 40 + i) * wv);
      g.stroke();
    }
  }, 256, 1);
  const weave = (base, light) => tex((g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) for (let x = 0; x < s; x += 2) {
      const v = rnd(); if (v < 0.5) continue;
      g.fillStyle = `rgba(${light},${(v - 0.5) * 0.18})`; g.fillRect(x, y, 2, 2);
    }
    g.strokeStyle = `rgba(0,0,0,0.035)`; for (let i = 0; i < s; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); }
  }, 128, 6);
  const tx = {
    oak: wood('#c9a77f', '120,80,40'), walnut: wood('#7b5739', '40,22,10'),
    linen: weave('#f1ede6', '255,255,255'), sofa: weave('#8e8a84', '255,255,255'),
    sage: weave('#cdc6bb', '255,255,255'), charcoal: weave('#4c4f54', '255,255,255'),
    rug: weave('#d8cdbb', '255,255,255'), rattan: weave('#b08d5e', '60,40,20'),
    kitwood: wood('#7d6d5f', '40,30,22'),          // warm grey-brown wood grain (kitchen and storage cabinets)
    quartzV: tex((g, s) => { g.fillStyle = '#e4e0da'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 8; i++) { g.strokeStyle = `rgba(150,142,132,${0.1 + rnd() * 0.15})`; g.lineWidth = 0.6 + rnd() * 1.5; g.beginPath(); let x = rnd() * s, y = rnd() * s; g.moveTo(x, y);
        for (let k = 0; k < 10; k++) { x += (rnd() - 0.3) * 40; y += (rnd() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); } }, 256, 1),
    stoneWall: tex((g, s) => { g.fillStyle = '#c8c3bb'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 30; i++) { const x = rnd() * s, y = rnd() * s, r = 20 + rnd() * 60, gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(${rnd() < .5 ? '235,232,228' : '150,143,135'},0.25)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); } }, 256, 1),
  };
  const cache = new Map();
  const M = (key, p) => { if (!cache.has(key)) cache.set(key, new T.MeshStandardMaterial(p)); return cache.get(key); };
  LIB = {
    T, M,
    oak: M('oak', { color: 0xffffff, map: tx.oak, roughness: 0.62 }),
    walnut: M('walnut', { color: 0xffffff, map: tx.walnut, roughness: 0.55 }),
    linen: M('linen', { color: 0xffffff, map: tx.linen, roughness: 0.95 }),
    duvet: M('duvet', { color: 0xffffff, map: tx.sage, roughness: 0.95 }),
    sofa: M('sofa', { color: 0xffffff, map: tx.sofa, roughness: 0.96 }),
    charcoal: M('charcoal', { color: 0xffffff, map: tx.charcoal, roughness: 0.95 }),
    rug: M('rug', { color: 0xffffff, map: tx.rug, roughness: 1 }),
    rattan: M('rattan', { color: 0xffffff, map: tx.rattan, roughness: 0.9 }),
    cushion: M('cushion', { color: 0x8c8073, roughness: 0.9 }), cushion2: M('cushion2', { color: 0xa98f74, roughness: 0.9 }),
    lacquer: M('lacquer', { color: 0xeeebe5, roughness: 0.45 }), greige: M('greige', { color: 0xd6cfc4, roughness: 0.5 }),
    quartz: M('quartz', { color: 0xe9e6e1, roughness: 0.25 }), ceramic: M('ceramic', { color: 0xfcfcfb, roughness: 0.12 }),
    steel: M('steel', { color: 0xc5c9ce, roughness: 0.28, metalness: 0.75 }), chrome: M('chrome', { color: 0xe6e8eb, roughness: 0.12, metalness: 0.95 }),
    black: M('black', { color: 0x26282b, roughness: 0.45, metalness: 0.2 }), screen: M('screen', { color: 0x0d0f12, roughness: 0.08, metalness: 0.3 }),
    glassHob: M('glassHob', { color: 0x141518, roughness: 0.06, metalness: 0.2 }), ring: M('ring', { color: 0x5b5f66, roughness: 0.4 }),
    glass: M('glass', { color: 0xbcd6e4, roughness: 0.05, transparent: true, opacity: 0.28 }),
    mirror: M('mirror', { color: 0xdfe8ee, roughness: 0.03, metalness: 0.9 }),
    leaf: M('leaf', { color: 0x58764a, roughness: 0.85 }), leaf2: M('leaf2', { color: 0x6d8d58, roughness: 0.85 }),
    pot: M('pot', { color: 0xb5876a, roughness: 0.8 }), shade: M('shade', { color: 0xf3ead8, roughness: 0.9, emissive: 0x332a18 }),
    kitwood: M('kitwood', { color: 0xffffff, map: tx.kitwood, roughness: 0.55 }),
    charcoalMatte: M('charcoalMatte', { color: 0x46464a, roughness: 0.6 }),
    quartzV: M('quartzV', { color: 0xffffff, map: tx.quartzV, roughness: 0.22 }),
    stoneWall: M('stoneWall', { color: 0xffffff, map: tx.stoneWall, roughness: 0.35 }),
    taupe: M('taupe', { color: 0x6e6962, roughness: 0.5 }),
    robeDoor: M('robeDoor', { color: 0xb3b4aa, roughness: 0.6 }), robeFrame: M('robeFrame', { color: 0x5b5b57, roughness: 0.5 }),
    water: M('water', { color: 0xd5e7ef, roughness: 0.05, metalness: 0.1 }), book: M('book', { color: 0x6b7d8c, roughness: 0.8 }),
    book2: M('book2', { color: 0xd9c9a3, roughness: 0.8 }), gap: M('gap', { color: 0x9c958b, roughness: 0.8 }),
  };
  return LIB;
}

/* ---------- shape helpers ---------- */
const GEO = new Map();
// Box with rounded edges (radius r), sitting on y = 0, centred in x and z.
function rboxGeo(T, w, h, d, r) {
  r = Math.max(0.002, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  const key = `rb${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}_${r.toFixed(3)}`;
  if (GEO.has(key)) return GEO.get(key);
  const iw = w / 2 - r, id = d / 2 - r, s = new T.Shape();
  s.moveTo(-iw, -id); s.lineTo(iw, -id); s.lineTo(iw, id); s.lineTo(-iw, id); s.lineTo(-iw, -id);
  const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.0005, h - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, r, 0);
  g.computeVertexNormals();
  GEO.set(key, g); return g;
}

export function buildFurniture(T, item, opts = {}) {
  const L = lib(T);
  const cap = opts.maxHeight ?? Infinity;  // cut-away mode: tall pieces stop at the wall height
  const g = new T.Group();
  const [dw, dd] = DEFAULT_SIZES[item.type] || [0.6, 0.6];
  const w = item.w ?? dw, d = item.d ?? dd;

  const mesh = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const rb = (bw, bh, bd, r, m, x = 0, y = 0, z = 0) => mesh(rboxGeo(T, bw, bh, bd, r), m, x, y, z);
  const bx = (bw, bh, bd, m, x = 0, y = 0, z = 0) => mesh(new T.BoxGeometry(bw, bh, bd), m, x, y + bh / 2, z);
  const cyl = (rt, rbm, h, m, x = 0, y = 0, z = 0, seg = 16) => mesh(new T.CylinderGeometry(rt, rbm, h, seg), m, x, y + h / 2, z);
  const ell = (sx, sy, sz, m, x, y, z) => { const o = mesh(new T.SphereGeometry(1, 18, 12), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
  const legs = (lw, ld, h, m, r = 0.018, inset = 0.05) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(r, r * 0.8, h, m, sx * (lw / 2 - inset), 0, sz * (ld / 2 - inset), 8);
  };
  const doors = (cw, ch, y0, z, n, m, handle = true, hy = null) => {  // door fronts with shadow gaps and slim handles
    const dw2 = cw / n;
    for (let i = 0; i < n; i++) {
      const x = -cw / 2 + dw2 * (i + 0.5);
      bx(dw2 - 0.006, ch - 0.006, 0.018, m, x, y0 + 0.003, z);
      if (handle) {
        const side = n === 1 ? 1 : (i % 2 === 0 ? 1 : -1);
        const hh = Math.min(0.32, ch * 0.4);
        bx(0.012, hh, 0.02, L.black, x + side * (dw2 / 2 - 0.05), hy ?? (y0 + ch / 2 - hh / 2), z + 0.018);
      }
    }
  };
  const chair = (x, z, face, seatM = L.charcoal, frameM = L.oak) => {  // dining chair, front facing `face` radians
    const c = new T.Group(); const sub = (o) => { c.add(o); };
    const add = (geo, m, px, py, pz) => { const o = new T.Mesh(geo, m); o.position.set(px, py, pz); sub(o); return o; };
    add(rboxGeo(T, 0.44, 0.06, 0.42, 0.02), seatM, 0, 0.44, 0);
    for (const sx of [-1, 1]) {
      add(new T.CylinderGeometry(0.014, 0.012, 0.44, 8), frameM, sx * 0.18, 0.22, 0.17);
      add(new T.CylinderGeometry(0.014, 0.012, 0.86, 8), frameM, sx * 0.18, 0.43, -0.18);
    }
    add(rboxGeo(T, 0.42, 0.2, 0.03, 0.012), frameM, 0, 0.66, -0.19);
    c.position.set(x, 0, z); c.rotation.y = face; g.add(c);
  };
  const lamp = (x, z, y0 = 0) => { cyl(0.06, 0.07, 0.03, L.black, x, y0, z); cyl(0.008, 0.008, 0.32, L.chrome, x, y0 + 0.03, z, 6); cyl(0.09, 0.13, 0.18, L.shade, x, y0 + 0.3, z, 20); };

  switch (item.type) {
    case 'bed-single': case 'bed-super-single': case 'bed-queen': case 'bed-king': {
      const wide = w > 1.2;
      legs(w - 0.04, d - 0.04, 0.12, L.walnut, 0.022, 0.08);
      rb(w, 0.2, d - 0.06, 0.03, L.charcoal, 0, 0.1, 0.03);                 // upholstered base
      rb(w - 0.06, 0.22, d - 0.14, 0.06, L.linen, 0, 0.28, 0.05);          // mattress
      rb(w - 0.02, 0.07, (d - 0.1) * 0.62, 0.03, L.duvet, 0, 0.46, d * 0.17);   // duvet over the foot end
      rb(w - 0.02, 0.05, 0.22, 0.025, L.linen, 0, 0.47, d * 0.17 - (d - 0.1) * 0.31 + 0.08); // folded sheet edge
      rb(w * 0.98, 0.03, 0.42, 0.012, L.cushion, 0, 0.53, d / 2 - 0.32);   // throw at the foot
      rb(w + 0.06, Math.min(1.05, cap), 0.1, 0.04, L.charcoal, 0, 0, -d / 2 + 0.05);  // padded headboard
      const py = 0.5, pz = -d / 2 + 0.32;
      if (wide) { const pw = (w - 0.3) / 2; for (const sx of [-1, 1]) { const p = rb(pw, 0.13, 0.42, 0.06, L.linen, sx * (pw / 2 + 0.06), py, pz); p.rotation.x = -0.18; }
        const c = rb(0.42, 0.28, 0.1, 0.05, L.cushion2, 0, py + 0.02, pz + 0.24); c.rotation.x = -0.25; }
      else { const p = rb(w - 0.22, 0.13, 0.42, 0.06, L.linen, 0, py, pz); p.rotation.x = -0.18; }
      break;
    }
    case 'bedside': {
      legs(w, d, 0.1, L.walnut, 0.012, 0.04);
      rb(w, 0.42, d, 0.012, L.oak, 0, 0.1, 0);
      bx(w - 0.04, 0.005, 0.005, L.gap, 0, 0.32, d / 2);
      lamp(0, -0.02, 0.52);
      break;
    }
    case 'wardrobe': {
      // full-height sliding wardrobe: pale grey-green doors in a dark grey frame (developer's interior design)
      const H = Math.min(item.h ?? 2.4, cap);
      rb(w, H, d - 0.02, 0.006, L.robeFrame, 0, 0, -0.01);
      const n = w > 1.3 ? 2 : 1, pw = (w - 0.06) / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.03 + pw * (i + 0.5), z = d / 2 - 0.01 - (i % 2) * 0.025;
        bx(pw + (n > 1 ? 0.02 : 0) - 0.004, H - 0.08, 0.02, L.robeDoor, x, 0.04, z);
        bx(0.012, Math.min(0.9, H - 0.4), 0.004, L.robeFrame, x + (i === 0 ? pw / 2 - 0.04 : -pw / 2 + 0.04), Math.min(0.55, H * 0.25), z + 0.012); // recessed pull
      }
      break;
    }
    case 'shoe-cabinet': {
      // dining storage cabinet with quartz countertop and stone back panel (4- and 5-bedroom units in the deck)
      const H = Math.min(item.h ?? 0.9, cap);
      bx(w - 0.02, 0.08, d - 0.04, L.gap, 0, 0, -0.01);
      bx(w, H - 0.08, d - 0.01, L.kitwood, 0, 0.08, 0);
      doors(w - 0.01, H - 0.1, 0.09, d / 2 + 0.002, Math.max(2, Math.round(w / 0.45)), L.kitwood, false);
      rb(w + 0.01, 0.025, d + 0.01, 0.005, L.quartzV, 0, H, 0);
      if (cap > 2.0) { bx(w, 0.6, 0.015, L.stoneWall, 0, H + 0.025, -d / 2 + 0.008); bx(w, 0.6, d - 0.05, L.kitwood, 0, H + 0.625, -0.025);
        bx(w, 0.02, d * 0.8, L.kitwood, 0, H + 0.33, -d * 0.1); }
      cyl(0.05, 0.05, 0.2, L.black, w / 2 - 0.2, H + 0.025, 0, 14);   // coffee machine-ish
      break;
    }
    case 'sofa-2': case 'sofa-3': case 'armchair': {
      const n = item.type === 'sofa-3' ? 3 : item.type === 'sofa-2' ? 2 : 1, arm = 0.16, seatW = (w - 2 * arm) / n;
      legs(w - 0.06, d - 0.08, 0.1, L.walnut, 0.016, 0.06);
      rb(w, 0.2, d, 0.035, L.sofa, 0, 0.1, 0);                                          // frame
      for (const sx of [-1, 1]) rb(arm, 0.36, d, 0.06, L.sofa, sx * (w / 2 - arm / 2), 0.2, 0);          // arms
      rb(w - 2 * arm + 0.02, 0.46, 0.2, 0.05, L.sofa, 0, 0.22, -d / 2 + 0.1);         // back frame
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + arm + seatW * (i + 0.5);
        rb(seatW - 0.015, 0.15, d - 0.26, 0.05, L.sofa, x, 0.3, 0.08);               // seat cushions
        const b = rb(seatW - 0.02, 0.44, 0.17, 0.07, L.sofa, x, 0.42, -d / 2 + 0.24); b.rotation.x = -0.16;  // back cushions
      }
      if (n > 1) {
        for (const [sx, m] of [[-1, L.cushion], [1, L.cushion2]]) { const c = rb(0.4, 0.38, 0.11, 0.05, m, sx * (w / 2 - arm - 0.26), 0.46, -d / 2 + 0.36); c.rotation.set(-0.3, sx * -0.25, sx * 0.08); }
      }
      break;
    }
    case 'coffee-table': {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.012, 0.012, 0.36, L.black, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 8);
      rb(w, 0.035, d, 0.012, L.walnut, 0, 0.36, 0);
      rb(w - 0.1, 0.012, d - 0.1, 0.004, L.walnut, 0, 0.1, 0);                          // lower shelf
      rb(0.24, 0.03, 0.17, 0.004, L.book, -w * 0.2, 0.395, 0); rb(0.21, 0.025, 0.15, 0.004, L.book2, -w * 0.2, 0.425, 0.01);
      cyl(0.05, 0.035, 0.16, L.ceramic, w * 0.22, 0.395, -0.02, 16);
      break;
    }
    case 'tv-console': {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.012, 0.01, 0.12, L.black, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.06), 8);
      rb(w, 0.38, d, 0.012, L.walnut, 0, 0.12, 0);
      for (let i = 0; i < 3; i++) bx(0.004, 0.32, 0.004, L.gap, -w / 2 + w / 3 * i + (i ? 0 : 0.0001), 0.15, d / 2 + 0.001);
      const tw = Math.min(1.45, w * 0.82), th = tw * 0.5625;
      if (0.62 + th < cap + 0.2) {
        rb(0.32, 0.015, 0.18, 0.005, L.black, 0, 0.5, -0.02); cyl(0.015, 0.015, 0.06, L.black, 0, 0.515, -0.05, 8);
        rb(tw, th, 0.035, 0.008, L.black, 0, 0.56, -0.05); bx(tw - 0.025, th - 0.025, 0.002, L.screen, 0, 0.5725, -0.031);
      }
      const p = cyl(0.06, 0.05, 0.14, L.pot, w / 2 - 0.15, 0.5, 0, 14); ell(0.09, 0.12, 0.09, L.leaf, w / 2 - 0.15, 0.72, 0);
      break;
    }
    case 'rug': {
      rb(w, 0.012, d, 0.004, L.rug, 0, 0.001, 0);
      bx(w - 0.16, 0.002, d - 0.16, L.M('rugIn', { color: 0xb9ab95, roughness: 1 }), 0, 0.012, 0);
      break;
    }
    case 'dining-4': case 'dining-6': {
      const n = item.type === 'dining-6' ? (w >= 2.0 ? 4 : 3) : 2, step = w / n;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const l = cyl(0.022, 0.018, 0.72, L.oak, sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1), 10); l.rotation.z = sx * 0.04;
      }
      rb(w, 0.04, d, 0.012, L.oak, 0, 0.72, 0);
      for (let i = 0; i < n; i++) { const x = -w / 2 + step * (i + 0.5); chair(x, -d / 2 - 0.12, 0); chair(x, d / 2 + 0.12, Math.PI); }
      cyl(0.07, 0.06, 0.2, L.ceramic, 0, 0.76, 0, 18); ell(0.12, 0.08, 0.12, L.leaf2, 0, 1.0, 0);
      break;
    }
    case 'desk': {
      for (const sx of [-1, 1]) bx(0.03, 0.72, d - 0.06, L.black, sx * (w / 2 - 0.05), 0, 0);
      rb(w, 0.03, d, 0.008, L.oak, 0, 0.72, 0);
      rb(0.5, 0.012, 0.32, 0.004, L.black, -w * 0.1, 0.75, -0.08);                // laptop base
      const sc = rb(0.5, 0.32, 0.01, 0.004, L.black, -w * 0.1, 0.76, -0.24); sc.rotation.x = -0.22;
      lamp(w / 2 - 0.16, -d / 2 + 0.14, 0.75);
      // office chair
      const cz = d / 2 + 0.3;
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; const b = bx(0.035, 0.03, 0.3, L.black, Math.sin(a) * 0.13, 0.03, cz + Math.cos(a) * 0.13); b.rotation.y = a; }
      cyl(0.025, 0.025, 0.34, L.chrome, 0, 0.06, cz, 10);
      rb(0.48, 0.08, 0.46, 0.035, L.charcoal, 0, 0.42, cz);
      rb(0.44, 0.48, 0.06, 0.04, L.charcoal, 0, 0.55, cz + 0.24);
      break;
    }
    case 'kitchen-run': {
      // per the developer's kitchen images: wood-grain upper cabinets, charcoal lower drawers, light quartz top,
      // stone backsplash, black glass gas hob, built-in oven, black telescopic hood, stainless undermount sink
      const H = 0.88, base = 0.1;
      bx(w - 0.02, base, d - 0.06, L.black, 0, 0, -0.03);
      bx(w, H - base - 0.03, d - 0.02, L.charcoalMatte, 0, base, -0.01);
      const hasHob = w >= 1.0 && item.hob !== false, sinkX = hasHob ? w / 2 - Math.min(0.45, w * 0.22) : 0, hx = -w / 2 + Math.min(0.5, w * 0.25);
      const n = Math.max(2, Math.round(w / 0.6)), dw2 = (w - 0.01) / n;
      for (let i = 0; i < n; i++) {               // drawer fronts, two per bay, with handle-less grooves
        const x = -w / 2 + dw2 * (i + 0.5);
        if (hasHob && Math.abs(x - hx) < dw2 / 2) {   // built-in oven below the hob
          bx(dw2 - 0.008, 0.5, 0.02, L.black, x, base + 0.12, d / 2 - 0.01); bx(dw2 - 0.08, 0.3, 0.004, L.screen, x, base + 0.2, d / 2 + 0.002);
          bx(dw2 - 0.1, 0.015, 0.03, L.chrome, x, base + 0.56, d / 2 + 0.01); continue;
        }
        bx(dw2 - 0.008, 0.36, 0.02, L.charcoalMatte, x, base + 0.005, d / 2 - 0.01);
        bx(dw2 - 0.008, H - base - 0.43, 0.02, L.charcoalMatte, x, base + 0.375, d / 2 - 0.01);
      }
      rb(w + 0.02, 0.03, d + 0.03, 0.005, L.quartzV, 0, H - 0.03, 0.005);
      if (cap > 1.5) bx(w, Math.min(0.6, cap - H), 0.012, L.stoneWall, 0, H, -d / 2 + 0.006);    // backsplash
      if (item.sink !== false) {
      bx(0.5, 0.004, 0.38, L.steel, sinkX, H, 0.03); bx(0.44, 0.003, 0.32, L.M('basin', { color: 0x7d8288, roughness: 0.3, metalness: 0.6 }), sinkX, H + 0.003, 0.03);
      cyl(0.016, 0.02, 0.3, L.chrome, sinkX, H, -d / 2 + 0.07, 10);
      const sp = bx(0.022, 0.022, 0.2, L.chrome, sinkX, H + 0.28, -d / 2 + 0.16); sp.rotation.x = 0.25;
      }
      if (hasHob) {
        bx(0.72, 0.008, 0.48, L.glassHob, hx, H, 0.0);
        for (const [ox, r] of [[-0.18, 0.08], [0.18, 0.08]]) {
          const ring = mesh(new T.TorusGeometry(r, 0.008, 6, 28), L.ring, hx + ox, H + 0.012, 0); ring.rotation.x = Math.PI / 2;
          cyl(r * 0.45, r * 0.45, 0.02, L.black, hx + ox, H + 0.008, 0, 20);
        }
      }
      if (item.upper !== false && cap > 2.2) {
        if (hasHob) bx(0.72, 0.06, 0.32, L.black, hx, 1.48, -d / 2 + 0.16);   // telescopic hood, flush under the cabinets
        bx(w, 0.7, 0.34, L.kitwood, 0, 1.54, -d / 2 + 0.17);
        const k = Math.max(2, Math.round(w / 0.5)); for (let i = 0; i < k; i++) bx(w / k - 0.006, 0.69, 0.016, L.kitwood, -w / 2 + w / k * (i + 0.5), 1.545, -d / 2 + 0.345);
        if (cap > 2.6) bx(w, 0.4, 0.34, L.kitwood, 0, 2.24, -d / 2 + 0.17);
      }
      break;
    }
    case 'fridge': {
      const H = Math.min(1.85, cap);
      rb(w, H, d, 0.03, L.black, 0, 0, 0);                                                // black fridge (not provided by the developer)
      bx(w - 0.02, 0.006, 0.006, L.gap, 0, H * 0.62, d / 2);                             // door split
      for (const y of [H * 0.66, H * 0.3]) bx(0.025, Math.min(0.42, H * 0.25), 0.03, L.chrome, -w / 2 + 0.06, y, d / 2 + 0.02);
      break;
    }
    case 'washer': {
      rb(w, 0.85, d, 0.03, L.ceramic, 0, 0, 0);
      bx(w - 0.04, 0.1, 0.005, L.M('panel', { color: 0xe4e6e8, roughness: 0.3 }), 0, 0.72, d / 2);
      cyl(0.025, 0.025, 0.01, L.chrome, w / 2 - 0.1, 0.77, d / 2 + 0.005, 16).rotation.x = Math.PI / 2;
      const ringM = mesh(new T.TorusGeometry(0.18, 0.025, 10, 32), L.chrome, 0, 0.4, d / 2 + 0.01);
      const port = mesh(new T.CircleGeometry(0.17, 32), L.M('porthole', { color: 0x2a3540, roughness: 0.05, metalness: 0.4 }), 0, 0.4, d / 2 + 0.012);
      break;
    }
    case 'wc': {
      if (/^m|jm/.test(item.room || '')) {   // master bath: wall-hung WC with concealed cistern and flush plate
        bx(0.5, Math.min(1.1, cap), 0.18, L.stoneWall, 0, 0, -d / 2 + 0.09);
        bx(0.22, 0.14, 0.006, L.chrome, 0, Math.min(0.95, cap - 0.2), -d / 2 + 0.183);
        ell(0.18, 0.13, 0.27, L.ceramic, 0, 0.34, 0.02);
        rb(0.36, 0.1, 0.2, 0.05, L.ceramic, 0, 0.3, -d / 2 + 0.25);
        const seat = mesh(new T.TorusGeometry(0.15, 0.03, 10, 28), L.ceramic, 0, 0.44, 0.04); seat.rotation.x = Math.PI / 2; seat.scale.set(1, 1.35, 1);
        break;
      }
      // common bath: close-coupled floor-mounted WC
      rb(0.24, 0.3, 0.34, 0.08, L.ceramic, 0, 0, 0.02);
      ell(0.19, 0.12, 0.26, L.ceramic, 0, 0.32, 0.06);
      const seat = mesh(new T.TorusGeometry(0.15, 0.03, 10, 28), L.ceramic, 0, 0.42, 0.07); seat.rotation.x = Math.PI / 2; seat.scale.set(1, 1.35, 1);
      rb(0.36, 0.38, 0.16, 0.03, L.ceramic, 0, 0.36, -d / 2 + 0.08);
      rb(0.38, 0.03, 0.18, 0.012, L.ceramic, 0, 0.74, -d / 2 + 0.08);
      cyl(0.025, 0.025, 0.01, L.chrome, 0, 0.77, -d / 2 + 0.08, 16);
      break;
    }
    case 'vanity': {
      // wall-hung taupe cabinet, light quartz top with undermount basin, mirror cabinet above (developer's bathroom images)
      bx(w, 0.42, d, L.taupe, 0, 0.4, 0);
      bx(w - 0.01, 0.004, 0.004, L.robeFrame, 0, 0.61, d / 2 + 0.001);
      rb(w + 0.01, 0.03, d + 0.01, 0.006, L.quartzV, 0, 0.82, 0);
      const bw = Math.min(0.46, w - 0.18);
      bx(bw, 0.004, Math.min(0.32, d - 0.12), L.M('sink', { color: 0xf6f6f4, roughness: 0.15 }), 0, 0.851, 0.02);
      cyl(0.014, 0.018, 0.2, L.chrome, 0, 0.85, -d / 2 + 0.06, 10);
      bx(0.02, 0.02, 0.13, L.chrome, 0, 1.03, -d / 2 + 0.11);
      if (cap > 1.9) {
        const mw = Math.min(w, 0.8);
        bx(mw, 0.75, 0.14, L.taupe, 0, 1.15, -d / 2 + 0.07);
        bx(mw - 0.02, 0.73, 0.004, L.mirror, 0, 1.16, -d / 2 + 0.142);
      }
      break;
    }
    case 'shower': {
      rb(w, 0.04, d, 0.01, L.ceramic, 0, 0, 0);
      bx(0.12, 0.002, 0.12, L.chrome, 0, 0.041, 0);
      const gh = Math.min(2.0, cap);
      bx(w, gh, 0.01, L.glass, 0, 0.04, d / 2 - 0.01);                                 // glass screen on the open side
      bx(0.02, gh, 0.02, L.chrome, -w / 2 + 0.01, 0.04, d / 2 - 0.01); bx(w, 0.02, 0.02, L.chrome, 0, 0.04 + gh - 0.02, d / 2 - 0.01);
      if (cap > 2.1) {
        cyl(0.012, 0.012, 1.1, L.chrome, 0, 1.0, -d / 2 + 0.03, 8);
        bx(0.025, 0.025, 0.3, L.chrome, 0, 2.08, -d / 2 + 0.16);
        cyl(0.11, 0.11, 0.015, L.chrome, 0, 2.05, -d / 2 + 0.3, 24);
      }
      break;
    }
    case 'bathtub': {
      rb(w, 0.55, d, 0.06, L.ceramic, 0, 0, 0);
      rb(w - 0.14, 0.02, d - 0.14, 0.05, L.water, 0, 0.5, 0);
      cyl(0.015, 0.015, 0.12, L.chrome, -w / 2 + 0.12, 0.55, -d / 2 + 0.05, 8);
      break;
    }
    case 'balcony-set': {
      // round bistro table and two rattan chairs
      cyl(0.3, 0.3, 0.025, L.oak, 0, 0.7, 0, 28); cyl(0.02, 0.02, 0.68, L.black, 0, 0.02, 0, 8); cyl(0.2, 0.22, 0.02, L.black, 0, 0, 0, 20);
      for (const sx of [-1, 1]) {
        const x = sx * 0.62;
        rb(0.5, 0.08, 0.5, 0.04, L.rattan, x, 0.36, 0);
        for (const lx of [-1, 1]) for (const lz of [-1, 1]) cyl(0.012, 0.012, 0.36, L.black, x + lx * 0.2, 0, lz * 0.2, 6);
        const b = rb(0.06, 0.44, 0.48, 0.03, L.rattan, x + sx * 0.23, 0.42, 0); b.rotation.z = sx * -0.15;
        rb(0.4, 0.08, 0.38, 0.035, L.linen, x, 0.44, 0);
      }
      cyl(0.04, 0.03, 0.12, L.ceramic, 0.08, 0.725, 0.05, 12);
      break;
    }
    case 'plant': {
      cyl(0.16, 0.12, 0.34, L.pot, 0, 0, 0, 20);
      for (const [x, y, z, s, m] of [[0, 0.7, 0, 0.2, L.leaf], [0.1, 0.85, 0.05, 0.14, L.leaf2], [-0.09, 0.8, -0.06, 0.15, L.leaf2], [0.02, 1.0, -0.02, 0.12, L.leaf]])
        ell(s, s * 1.2, s, m, x, y, z);
      cyl(0.012, 0.015, 0.4, L.walnut, 0, 0.34, 0, 6);
      break;
    }
    default: return null;
  }
  return g;
}
