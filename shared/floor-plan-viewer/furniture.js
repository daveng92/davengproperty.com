/*
 * Illustrative furniture library. Simple low-poly pieces at realistic sizes (metres).
 * Local axes: width along x, depth along z (plan y), the "front" faces +z. The item is
 * centred on (x, y) from the geometry file and turned by rot degrees (clockwise on plan).
 * Every piece is ILLUSTRATIVE ONLY and is never part of the sale; the page says so.
 *
 * Item: { type, x, y, rot, w?, d?, h?, room? }   (w/d/h override the default size)
 */
const C = {
  fabric: 0x9aa3ad, fabricDark: 0x6f7883, wood: 0xb99572, woodDark: 0x8a6a4c, white: 0xf3f1ec,
  linen: 0xf0ebe2, cabinet: 0xd9d4cb, counter: 0x9b9a96, metal: 0xb8bcc2, black: 0x2f3237,
  ceramic: 0xfbfbfa, plant: 0x6f8f5e, pot: 0xa77f5c, rug: 0xcfc4b3,
};

export const DEFAULT_SIZES = {
  'bed-single': [0.95, 2.0], 'bed-super-single': [1.1, 2.0], 'bed-queen': [1.6, 2.05], 'bed-king': [1.9, 2.05],
  'wardrobe': [1.8, 0.6], 'sofa-2': [1.6, 0.85], 'sofa-3': [2.1, 0.9], 'armchair': [0.8, 0.8],
  'coffee-table': [1.0, 0.55], 'tv-console': [1.8, 0.4], 'dining-4': [1.2, 0.8], 'dining-6': [1.6, 0.9],
  'desk': [1.2, 0.6], 'kitchen-run': [2.4, 0.6], 'fridge': [0.75, 0.72], 'washer': [0.6, 0.6],
  'wc': [0.4, 0.68], 'vanity': [0.8, 0.5], 'shower': [0.9, 0.9], 'bathtub': [1.6, 0.75],
  'balcony-set': [1.2, 0.7], 'plant': [0.4, 0.4], 'rug': [1.8, 1.3], 'bedside': [0.45, 0.4], 'shoe-cabinet': [1.0, 0.35],
};

function box(T, w, h, d, colour, x = 0, y = 0, z = 0, rough = 0.85) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: colour, roughness: rough }));
  m.position.set(x, y + h / 2, z);
  return m;
}

export function buildFurniture(T, item, opts = {}) {
  const cap = opts.maxHeight ?? Infinity; // cut-away mode: tall pieces are cut at the wall height
  const g = new T.Group();
  const [dw, dd] = DEFAULT_SIZES[item.type] || [0.6, 0.6];
  const w = item.w ?? dw, d = item.d ?? dd;
  const add = (...a) => g.add(box(T, ...a));
  switch (item.type) {
    case 'bed-single': case 'bed-super-single': case 'bed-queen': case 'bed-king': {
      add(w, 0.28, d, C.woodDark);
      add(w - 0.06, 0.2, d - 0.1, C.linen, 0, 0.28, 0.03);
      add(w, 0.55, 0.06, C.woodDark, 0, 0.28, -d / 2 + 0.03); // headboard at the back (-z)
      const pw = w > 1.2 ? (w - 0.25) / 2 : w - 0.2;
      if (w > 1.2) { add(pw, 0.1, 0.38, C.white, -pw / 2 - 0.04, 0.48, -d / 2 + 0.3); add(pw, 0.1, 0.38, C.white, pw / 2 + 0.04, 0.48, -d / 2 + 0.3); }
      else add(pw, 0.1, 0.38, C.white, 0, 0.48, -d / 2 + 0.3);
      add(w - 0.04, 0.05, d * 0.42, C.fabric, 0, 0.48, d * 0.22);
      break;
    }
    case 'wardrobe': add(w, Math.min(item.h ?? 2.1, cap), d, C.cabinet, 0, 0, 0, 0.7); break;
    case 'shoe-cabinet': add(w, 1.0, d, C.cabinet); break;
    case 'bedside': add(w, 0.5, d, C.wood); break;
    case 'sofa-2': case 'sofa-3': {
      add(w, 0.42, d, C.fabric); add(w, 0.42, 0.2, C.fabricDark, 0, 0.42, -d / 2 + 0.1);
      add(0.16, 0.2, d, C.fabricDark, -w / 2 + 0.08, 0.42, 0); add(0.16, 0.2, d, C.fabricDark, w / 2 - 0.08, 0.42, 0);
      break;
    }
    case 'armchair': add(w, 0.42, d, C.fabric); add(w, 0.4, 0.16, C.fabricDark, 0, 0.42, -d / 2 + 0.08); break;
    case 'coffee-table': add(w, 0.4, d, C.wood); break;
    case 'tv-console': add(w, 0.45, d, C.woodDark); add(Math.min(1.4, w * 0.8), 0.72, 0.05, C.black, 0, 0.45, -d / 2 + 0.1, 0.4); break;
    case 'rug': add(w, 0.01, d, C.rug, 0, 0.002, 0, 1); break;
    case 'dining-4': case 'dining-6': {
      add(w, 0.75, d, C.wood);
      const n = item.type === 'dining-6' ? 3 : 2, step = w / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + step * (i + 0.5);
        add(0.42, 0.45, 0.42, C.fabricDark, x, 0, -d / 2 - 0.3); add(0.42, 0.45, 0.42, C.fabricDark, x, 0, d / 2 + 0.3);
      }
      break;
    }
    case 'desk': add(w, 0.74, d, C.wood); add(0.48, 0.46, 0.48, C.black, 0, 0, d / 2 + 0.25); break;
    case 'kitchen-run': {
      add(w, 0.86, d, C.cabinet, 0, 0, 0, 0.7); add(w, 0.04, d + 0.02, C.counter, 0, 0.86, 0.01, 0.4);
      if (item.upper !== false && cap > 2.2) add(w, 0.7, 0.35, C.cabinet, 0, 1.5, -d / 2 + 0.175, 0.7);
      break;
    }
    case 'fridge': add(w, Math.min(1.85, cap), d, C.metal, 0, 0, 0, 0.35); break;
    case 'washer': add(w, 0.85, d, C.white, 0, 0, 0, 0.5); break;
    case 'wc': add(0.38, 0.42, 0.5, C.ceramic, 0, 0, 0.09, 0.3); add(0.38, 0.35, 0.18, C.ceramic, 0, 0.42, -d / 2 + 0.09, 0.3); break;
    case 'vanity': add(w, 0.82, d, C.wood); add(w * 0.5, 0.05, d * 0.6, C.ceramic, 0, 0.82, 0, 0.3); break;
    case 'shower': add(w, 0.02, d, C.ceramic, 0, 0, 0, 0.3); {
      const glass = new T.Mesh(new T.BoxGeometry(w, 2.0, 0.02), new T.MeshStandardMaterial({ color: 0xa9c9db, transparent: true, opacity: 0.3, roughness: 0.1 }));
      const gh = Math.min(2.0, cap); glass.scale.y = gh / 2.0; glass.position.set(0, gh / 2, d / 2); g.add(glass);
    } break;
    case 'bathtub': add(w, 0.55, d, C.ceramic, 0, 0, 0, 0.3); break;
    case 'balcony-set': add(0.6, 0.7, 0.6, C.wood); add(0.5, 0.45, 0.5, C.fabricDark, -0.6, 0, 0); add(0.5, 0.45, 0.5, C.fabricDark, 0.6, 0, 0); break;
    case 'plant': add(0.3, 0.35, 0.3, C.pot); {
      const s = new T.Mesh(new T.SphereGeometry(0.3, 10, 8), new T.MeshStandardMaterial({ color: C.plant, roughness: 0.9 }));
      s.position.y = 0.7; g.add(s);
    } break;
    default: return null;
  }
  return g;
}
