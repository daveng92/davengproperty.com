// Renders the flyover of a development's 3D site model frame by frame (deterministic, no screen recording).
// Run from the repo root:
//   node tools/capture_flyover.mjs <slug> <frames folder> [from] [to]
//   e.g. node tools/capture_flyover.mjs wynwood-grand /tmp/flyover 0 480
// Then assemble (16 s at 30 fps, H.264, small file for the web):
//   ffmpeg -framerate 30 -i <frames folder>/f%04d.png -c:v libx264 -preset veryfast -crf 26 -pix_fmt yuv420p \
//          -movflags +faststart projects/<slug>/marketing/flyover.mp4
// Titles were burnt in with ffmpeg drawtext for Wynwood Grand (see docs/wynwood-grand/MARKETING_VIDEO_PLAN.md).
// Needs Playwright (npx playwright install chromium, once). Frames are written outside the repo.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { serveRepo, BASE } from '../tests/e2e/serve.mjs';

const [slug, out, a = '0', z = '480'] = process.argv.slice(2);
if (!slug || !out) { console.error('usage: node tools/capture_flyover.mjs <slug> <frames folder> [from] [to]'); process.exit(2); }
const N = 480, from = +a, to = Math.min(+z, N);
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await serveRepo(ctx, resolve('.'));
const p = await ctx.newPage();
await p.goto(`${BASE}/tests/site-harness.html?p=${encodeURIComponent(slug)}&m=2&t=1005&nolabels&sky`);
await p.waitForFunction(() => window.siteReady, null, { timeout: 60000 }); await p.waitForTimeout(1500);
await p.evaluate(() => { site.renderer && site.renderer.setPixelRatio(1); });
for (let i = from; i < to; i++) {
  await p.evaluate(t => site.flyover(t), i / (N - 1));
  await p.screenshot({ path: `${out}/f${String(i).padStart(4, '0')}.png` });
}
await b.close(); console.log('frames', from, 'to', to, 'written to', out);
