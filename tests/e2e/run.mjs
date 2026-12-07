// Browser tests for the development pages. Run from the repo root:
//   node tests/e2e/run.mjs            (needs: npx playwright install chromium, once)
// Serves files from disk (no web server) and blocks the internet, so it is repeatable offline.
import { chromium } from 'playwright';
import { serveRepo, BASE } from './serve.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const results = [];
let current = '';
const ok = (cond, msg) => { results.push({ test: current, check: msg, pass: !!cond }); if (!cond) console.log('  FAIL', msg); };
const VIEWPORTS = { iphone: { width: 390, height: 844, isMobile: true, hasTouch: true }, android: { width: 412, height: 915, isMobile: true, hasTouch: true }, tablet: { width: 768, height: 1024, isMobile: true, hasTouch: true }, desktop: { width: 1366, height: 860 } };
mkdirSync('tests/out/shots', { recursive: true });
// build the real page (review mode) and the fictional fixture page the explorer tests use
execSync('python3 tools/build_project_page.py wynwood-grand', { stdio: 'inherit' });
execSync('python3 tools/build_project_page.py fixture-demo --projects-dir tests/fixtures/projects --out tests/out --test-fixture', { stdio: 'inherit' });

const browser = await chromium.launch();
async function open(path, vp = 'desktop', init) {
  const ctx = await browser.newContext({ viewport: { width: VIEWPORTS[vp].width, height: VIEWPORTS[vp].height }, isMobile: !!VIEWPORTS[vp].isMobile, hasTouch: !!VIEWPORTS[vp].hasTouch });
  await serveRepo(ctx, ROOT);
  const sent = [];
  await ctx.route('https://formsubmit.co/**', r => { sent.push(r.request().url()); r.abort(); });
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(300);
  return { ctx, page, errors, sent };
}
async function test(name, fn) {
  current = name; console.log('-', name);
  try { await fn(); } catch (e) { ok(false, 'threw: ' + e.message.split('\n')[0]); }
}

/* ===================== Wynwood Grand (real page, review build) ===================== */
await test('Wynwood Grand: page loads, SEO and structure', async () => {
  const { page, errors, ctx } = await open('/wynwood-grand/');
  ok((await page.title()).includes('Wynwood Grand'), 'unique title mentions Wynwood Grand');
  ok(await page.$('meta[name=description]'), 'meta description');
  ok((await page.getAttribute('link[rel=canonical]', 'href')) === 'https://davengproperty.com/wynwood-grand/', 'canonical URL');
  ok((await page.getAttribute('meta[name=robots]', 'content')).includes('noindex'), 'review build is noindex');
  ok(await page.$('meta[property="og:title"]'), 'Open Graph title');
  const ld = await page.$eval('script[type="application/ld+json"]', s => JSON.parse(s.textContent));
  ok(ld['@type'] === 'WebPage' && ld.about.name === 'Wynwood Grand', 'structured data parses');
  ok((await page.$$('h1')).length === 1, 'exactly one h1');
  const imgsNoAlt = await page.$$eval('img', is => is.filter(i => !i.hasAttribute('alt')).length);
  ok(imgsNoAlt === 0, 'every image has alt text');
  ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));
  await page.evaluate(() => document.querySelectorAll('.nl-reveal').forEach(e => e.classList.add('in')));
  await page.screenshot({ path: 'tests/out/shots/wynwood-desktop.png', fullPage: true });
  await ctx.close();
});

await test('Wynwood Grand: accuracy safeguards', async () => {
  const { page, ctx } = await open('/wynwood-grand/');
  const text = await page.innerText('body');
  ok((await page.$$('.nl-fact .tag-tbc')).length === (await page.$$('.nl-fact')).length, 'every unconfirmed fact carries a "To be confirmed" tag');
  ok(!/Q1 2030|TOP/.test(await page.innerText('#overview')), 'pending fact (expected TOP) is hidden');
  ok(!/14 blocks|5 blocks/i.test(text), 'conflicting block count is hidden');
  ok(!/\$\s?\d[\d,]*(\s?psf)?/i.test(text.replace(/\$360\.9/g, '')), 'no prices shown');
  ok(/not the developer's official website/i.test(text), 'not-the-developer disclosure');
  ok(/R069350A/.test(text) && /L3008899K/.test(text) && /Huttons Asia Pte Ltd/.test(text), 'agent CEA number, agency and licence shown');
  ok(/Salesperson Registration Number/.test(text) && /Estate Agent Licence Number/.test(text), 'CEA wording for registration and licence numbers');
  ok(await page.$('.fp-empty'), 'no unit types yet -> floor plan request panel, not fake plans');
  ok(!(await page.$('.fp-chip')), 'no unit-type buttons invented');
  ok(!(await page.$('canvas')), 'no 3D model shown on the real page yet');
  ok(/Last updated/.test(text), '"last updated" note');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(900);
  ok(await page.$$eval('.nl-reveal', es => es.every(e => getComputedStyle(e).opacity === '1')), 'sections become visible when scrolled to');
  await ctx.close();
});

await test('Wynwood Grand: WhatsApp and enquiry', async () => {
  const { page, ctx, sent } = await open('/wynwood-grand/');
  const was = await page.$$eval('a[data-wa]', as => as.map(a => decodeURIComponent(a.href)));
  ok(was.length >= 4 && was.every(h => h.startsWith('https://wa.me/6583705070?text=') && h.includes('Wynwood Grand')), 'every WhatsApp link goes to Dave and names Wynwood Grand');
  await page.click('.nl-intent[data-intent="prices"]');
  ok((await page.inputValue('#f-intent')) === 'prices', 'intent buttons drive the form');
  await page.click('#nl-form button[type=submit]');
  ok(/name and a valid mobile/.test(await page.innerText('#nl-form-msg')), 'empty form is refused with a clear message');
  await page.fill('#f-name', 'Test Buyer'); await page.fill('#f-phone', '+65 9123 4567');
  await page.click('#nl-form button[type=submit]');
  ok(/consent/.test(await page.innerText('#nl-form-msg')), 'consent is required');
  await page.check('#f-consent'); await page.click('#nl-form button[type=submit]');
  await page.waitForTimeout(200);
  ok(sent.length === 0 && /Review build/.test(await page.innerText('#nl-form-msg')), 'review build never sends a real enquiry');
  const ev = await page.evaluate(() => window.__nlEvents.map(e => e.event));
  ok(ev.includes('development_page_view') && ev.includes('enquiry_submitted'), 'analytics events recorded');
  ok(!(await page.$('#nl-map iframe')), 'map not loaded until asked');
  await page.click('[data-map-load]');
  ok(await page.$('#nl-map iframe'), 'map loads on request');
  await ctx.close();
});

for (const vp of ['iphone', 'android', 'tablet']) {
  await test(`Wynwood Grand: ${vp} layout`, async () => {
    const { page, ctx, errors } = await open('/wynwood-grand/', vp);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(over <= 0, `no sideways scrolling (overflow ${over}px)`);
    const small = await page.$$eval('.nl-cta .btn, .nl-bar .btn, .nl-intent, button[type=submit]', bs => bs.filter(b => b.offsetParent && b.getBoundingClientRect().height < 38).map(b => b.textContent.trim()));
    ok(small.length === 0, 'buttons are big enough to tap: ' + small.join(', '));
    if (vp !== 'tablet') ok(await page.isVisible('.nl-bar'), 'sticky WhatsApp / viewing bar on phones');
    ok(errors.length === 0, 'no script errors');
    await page.screenshot({ path: `tests/out/shots/wynwood-${vp}.png`, fullPage: false });
    await ctx.close();
  });
}

/* ===================== Floor plan explorer with 3D (fictional fixture) ===================== */
await test('Explorer: unit selection, plans, WhatsApp unit type', async () => {
  const { page, ctx, errors } = await open('/tests/out/fixture-demo/');
  ok((await page.$$('.fp-chip')).length === 2, 'unit chips rendered from data');
  ok(await page.$('.fp-chip[data-unit="T3"] .fp-3d'), 'only the type with a model is marked 3D');
  ok(!(await page.$('.fp-chip[data-unit="T4"] .fp-3d')), 'type without a model is not marked 3D');
  await page.click('.fp-chip[data-unit="T4"]');
  ok(!(await page.$('.fp-tab[data-view="3d"]')), 'no 3D tab for a type without a model');
  ok(/available on request/.test(await page.innerText('#fp-card')), 'missing plan falls back to a request button');
  const wa = decodeURIComponent(await page.getAttribute('a[data-wa]', 'href'));
  ok(wa.includes('unit type T4'), 'WhatsApp message carries the selected unit type');
  ok((await page.inputValue('#f-unit')) === 'T4', 'form unit type follows the selection');
  ok(errors.length === 0, 'no script errors');
  await ctx.close();
});

await test('Explorer: 3D model, camera controls, rooms, furniture', async () => {
  const { page, ctx, errors } = await open('/tests/out/fixture-demo/?unit=T3');
  await page.click('.fp-tab[data-view="3d"]');
  await page.waitForFunction(() => window.__nlViewer, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  ok(await page.$('#fp-stage canvas'), '3D canvas created');
  ok(/illustrative purposes only/.test(await page.innerText('#fp-body')), 'visualisation disclaimer sits next to the model');
  ok(/DRAFT MODEL/.test(await page.innerText('#fp-body')), 'unvalidated model is labelled draft');
  const pos = () => page.evaluate(() => window.__nlViewer.camera.position.toArray().map(n => +n.toFixed(2)));
  const p0 = await pos();
  await page.click('[data-cam="top"]'); await page.waitForTimeout(900);
  const p1 = await pos();
  ok(p1[1] > p0[1] && Math.abs(p1[0]) < 0.05, 'top-down view moves the camera overhead');
  await page.click('[data-act="reset"]'); await page.waitForTimeout(900);
  const p2 = await pos();
  ok(p2.every((v, i) => Math.abs(v - p0[i]) < 0.05), 'reset returns to the starting view');
  // drag to rotate
  const box = await (await page.$('#fp-stage canvas')).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(400);
  const p3 = await pos();
  ok(Math.hypot(p3[0] - p0[0], p3[2] - p0[2]) > 0.5, 'dragging rotates the model');
  // zoom with the wheel
  const d0 = Math.hypot(...p3);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, -600); await page.waitForTimeout(500);
  ok(Math.hypot(...(await pos())) < d0, 'scrolling zooms in');
  const meshes = () => page.evaluate(() => { let n = 0; window.__nlViewer.scene.traverse(o => { if (o.isMesh) n++; }); return n; });
  const m0 = await meshes();
  await page.click('[data-act="furn"]'); await page.waitForTimeout(200);
  ok((await meshes()) < m0, 'unfurnished mode removes the furniture');
  await page.click('[data-act="furn"]');
  await page.evaluate(() => window.__nlViewer.focusRoom('master'));
  await page.waitForTimeout(800);
  ok(/Master Bedroom/.test(await page.innerText('#fp-room')), 'selecting a room names it');
  ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));
  await page.screenshot({ path: 'tests/out/shots/explorer-3d-desktop.png' });
  await ctx.close();
});

await test('Explorer: 3D on a phone (touch)', async () => {
  const { page, ctx, errors } = await open('/tests/out/fixture-demo/?unit=T3', 'iphone');
  await page.click('.fp-tab[data-view="3d"]');
  await page.waitForFunction(() => window.__nlViewer, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(over <= 0, 'no sideways scrolling with the 3D viewer open');
  await page.locator('#fp-stage').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'tests/out/shots/explorer-3d-iphone.png' });
  ok(errors.length === 0, 'no script errors');
  await ctx.close();
});

await test('Explorer: no WebGL falls back to the plan', async () => {
  const { page, ctx } = await open('/tests/out/fixture-demo/?unit=T3', 'desktop', () => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : orig.call(this, t, ...a); };
  });
  await page.click('.fp-tab[data-view="3d"]');
  await page.waitForTimeout(1500);
  ok(/cannot show 3D models/.test(await page.innerText('#fp-body')), 'clear message when 3D is not supported');
  ok(!(await page.$('#fp-stage canvas')), 'no broken canvas left behind');
  const ev = await page.evaluate(() => window.__nlEvents.map(e => e.event));
  ok(ev.includes('viewer_3d_opened') && ev.includes('viewer_3d_failed'), '3D opened / failed events');
  await ctx.close();
});

/* ===================== Regression: existing site untouched ===================== */
await test('Regression: existing homepage', async () => {
  const diff = execSync('git diff --name-only HEAD -- index.html update-site.py .github README.md images/listing-* images/news-*').toString().trim();
  ok(diff === '', 'existing site files unchanged: ' + diff);
  const { page, ctx, errors } = await open('/');
  ok((await page.title()) === 'Dave Ng Property', 'homepage title');
  ok(await page.$('#pg-home') && await page.$('#pg-launches') && await page.$('#pg-about'), 'homepage sections present');
  ok(await page.evaluate(() => typeof window.submitLeadForm === 'function'), 'existing enquiry form handler present');
  ok(errors.length === 0, 'homepage has no script errors: ' + errors.slice(0, 3).join(' | '));
  await ctx.close();
});

await browser.close();
const pass = results.filter(r => r.pass).length, fail = results.length - pass;
writeFileSync('tests/out/results.json', JSON.stringify({ date: new Date().toISOString(), pass, fail, results }, null, 2));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
