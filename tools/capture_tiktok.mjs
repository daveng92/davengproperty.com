// Renders the shots for a vertical (9:16) social video from our own 3D models: site flyover, sun on each floor,
// a unit in dollhouse view, and an eye-level walk-through. No developer images are used.
// Run from the repo root:  node tools/capture_tiktok.mjs <frames folder> [unit type]
// Then assemble with tools/make_tiktok.sh (titles, call to action, agent details).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { serveRepo, BASE } from '../tests/e2e/serve.mjs';

const [out = '/tmp/tiktok', unit = '4PS2', counts = '150,150,105,225,90'] = process.argv.slice(2);
// frames per shot (30 fps), so the cut can follow a voice-over: flyover, sun, dollhouse, walk, master bedroom
const [NF, NS, ND, NW, NM] = counts.split(',').map(Number);
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
await serveRepo(ctx, resolve('.'));
let n = 0;
const shot = async (p) => { await p.screenshot({ path: `${out}/f${String(n++).padStart(4, '0')}.png` }); };
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

// 1: site model flyover (no labels)
{
  const p = await ctx.newPage();
  await p.goto(`${BASE}/tests/site-harness.html?m=5&t=600&nolabels&sky`);
  await p.waitForFunction(() => window.siteReady, null, { timeout: 60000 }); await p.waitForTimeout(1500);
  for (let i = 0; i < NF; i++) { await p.evaluate(t => site.flyover(t), 0.05 + 0.6 * ease(i / (NF - 1))); await shot(p); }
  await p.close();
}
// 2: the sun crossing from east to west, every floor coloured by direct sun; compass ring and sun marker shown
{
  const p = await ctx.newPage();
  await p.goto(`${BASE}/tests/site-harness.html?m=5&t=450&sky`);
  await p.waitForFunction(() => window.siteReady, null, { timeout: 60000 }); await p.waitForTimeout(1500);
  await p.addStyleTag({ content: '.site-stack,.site-block{display:none!important}.site-cmp,.site-sun{font-size:15px!important;padding:5px 12px!important}' });
  const sun = await p.evaluate(() => fetch('../projects/wynwood-grand/site/sun.json').then(r => r.json()));
  await p.evaluate(s => { window.site.setColourMode('sun', s); window.site.home(); }, sun); await p.waitForTimeout(900); await p.evaluate(() => window.site.zoom(0.72)); await p.waitForTimeout(700);
  for (let i = 0; i < NS; i++) { await p.evaluate(t => { site.setSun(5, 450 + 600 * t); }, i / (NS - 1)); await shot(p); }
  await p.close();
}
// 3-5: the unit: dollhouse orbit, eye-level walk from the front door to the living room, then the master bedroom
{
  const p = await ctx.newPage();
  await p.goto(`${BASE}/tests/viewer-harness.html?src=../projects/wynwood-grand/geometry/${unit}.json&clean`);
  await p.waitForFunction(() => window.viewerReady, null, { timeout: 60000 }); await p.waitForTimeout(1200);
  await p.addStyleTag({ content: '#warn,.fpv-labels{display:none!important}#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}' });
  for (let i = 0; i < ND; i++) { await p.evaluate(t => viewer.orbitTo(200 + 70 * t, 55 - 10 * t, 0.6), ease(i / (ND - 1))); await p.waitForTimeout(16); await shot(p); }
  await p.evaluate(() => viewer.setMode('walk'));
  // path for 4PS2 in plan metres: just inside the door, up the entrance, past the dining table, into the living room
  const path = [[3.4, 14.25, Math.PI], [3.62, 12.2, Math.PI], [3.66, 10.4, Math.PI - 0.1], [3.75, 8.4, Math.PI + 0.05], [4.4, 6.6, Math.PI]];
  const seg = path.length - 1, F = NW;
  for (let i = 0; i < F; i++) {
    const u = ease(i / (F - 1)) * seg, k = Math.min(seg - 1, Math.floor(u)), t = u - k, A = path[k], B = path[k + 1];
    const sway = Math.sin(i / F * Math.PI * 2) * 0.12;
    await p.evaluate(([x, y, yaw]) => viewer.walk.pose(x, y, yaw, -0.06), [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t + sway]);
    await shot(p);
  }
  // master bedroom: from near its door, looking across to the bed and the balcony
  for (let i = 0; i < NM; i++) { await p.evaluate(t => viewer.walk.pose(9.35, 8.35, 2.59 - 0.35 + 0.7 * t, -0.1), ease(i / (NM - 1))); await shot(p); }
  await p.close();
}
await b.close();
console.log('frames:', n, 'in', out);
