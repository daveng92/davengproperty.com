// Browser tests for the development pages. Run from the repo root:
//   node tests/e2e/run.mjs            (needs: npx playwright install chromium, once)
// Serves files from disk (no web server) and blocks the internet, so it is repeatable offline.
import { chromium } from 'playwright';
import { serveRepo, BASE } from './serve.mjs';
import { writeFileSync, mkdirSync, mkdtempSync, cpSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  const V = typeof vp === 'string' ? VIEWPORTS[vp] : { width: vp.viewport.width, height: vp.viewport.height, ...vp };
  const ctx = await browser.newContext({ viewport: { width: V.width, height: V.height }, isMobile: !!V.isMobile, hasTouch: !!V.hasTouch, deviceScaleFactor: V.deviceScaleFactor || 1 });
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
  ok(/430 homes/.test(await page.getAttribute('meta[name=description]', 'content')), 'description uses confirmed facts');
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
  const facts = await page.$$eval('.nl-fact', fs => fs.map(f => ({ label: f.querySelector('dt').textContent, tbc: !!f.querySelector('.tag-tbc'), value: f.querySelector('dd').textContent })));
  const byLabel = Object.fromEntries(facts.map(f => [f.label, f]));
  ok(byLabel['Number of homes'] && /^430/.test(byLabel['Number of homes'].value) && !byLabel['Number of homes'].tbc, '430 homes shown as developer-confirmed');
  ok(byLabel['Blocks'] && !byLabel['Blocks'].tbc && /14 blocks/.test(byLabel['Blocks'].value), '14 blocks shown as developer-confirmed');
  ok(byLabel['Developer'] && !byLabel['Developer'].tbc && /CDL Divine/.test(byLabel['Developer'].value) && !byLabel['Tenure'].tbc && /25,207\.2 sq m/.test(byLabel['Site area'].value) && !byLabel['Site area'].tbc, 'developer, tenure and site area confirmed from the HDB land sale record');
  ok(byLabel['District'] && !byLabel['District'].tbc && byLabel['Expected vacant possession'] && /28 February 2032/.test(byLabel['Expected vacant possession'].value), 'district and vacant possession date from the developer briefing deck');
  ok(byLabel['Car park'] && /352 lots/.test(byLabel['Car park'].value) && /24 November 2025/.test(byLabel['Tenure'].value), 'car park and lease start from the developer briefing deck');
  ok(/Showflat opens 11 December 2026/.test(await page.innerText('.nl-preview')) && !/to be confirmed/i.test(await page.innerText('.nl-preview')), 'launch dates shown as confirmed by the agent (9 Dec 2026)');
  ok(!byLabel['Expected TOP'], 'pending fact (expected TOP) is hidden');
  ok((text.match(/S\$\d/g) || []).length === 10 && /Guide prices are indicative starting prices as at 9 December 2026/.test(text), 'only the agent\'s dated guide prices are shown, with their note');
  ok(!/direct developer|developer'?s sales team|official (web)?site|independent agent/i.test(text), 'page does not claim to be the developer or its sales team, and has no "independent agent" wording');
  ok(/subject to change without prior notice/i.test(text) && /do not depict the actual unit/i.test(text), 'disclaimer: subject to change, does not depict the actual unit');
  ok(/R069350A/.test(text) && /L3008899K/.test(text) && /Huttons Asia Pte Ltd/.test(text), 'agent CEA number, agency and licence shown');
  const foot = await page.innerText('footer');
  ok(/Dave Ng/.test(foot) && /CEA Registration No\. R069350A/.test(foot) && /Huttons Asia Pte Ltd/.test(foot) && /Estate Agent Licence No\. L3008899K/.test(foot) && /\+65 8370 5070/.test(foot), 'footer: name, CEA registration, agency and licence, contact number');
  ok(!(await page.$('#agent')) && !(await page.$('img[src*="agent-dave-ng"]')), 'no agent section or agent photos on the page');
  const chips = await page.$$eval('.fp-chip', cs => cs.map(c => c.dataset.unit));
  ok(chips.join() === '3D1,3PS1,3PS2,4P1,4P2,4PS1,4PS2,5P1', 'all 8 official unit types listed: ' + chips.join());
  const with3d = await page.$$eval('.fp-chip .fp-3d', cs => cs.map(c => c.closest('.fp-chip').dataset.unit));
  ok(with3d.join() === chips.join(), 'every unit type offers its validated 3D model: ' + with3d.join());
  const D = await page.evaluate(() => JSON.parse(document.getElementById('nl-data').textContent));
  const sizes = Object.fromEntries(D.types.map(t => [t.code, t.areaSqft]));
  ok(JSON.stringify(sizes) === JSON.stringify({ '3D1': 829, '3PS1': 883, '3PS2': 915, '4P1': 1066, '4P2': 1076, '4PS1': 1163, '4PS2': 1173, '5P1': 1313 }), 'unit sizes match the brochure');
  ok(D.types.reduce((n, t) => n + t.homes, 0) === 430, 'homes per type add up to 430');
  for (const t of D.types) {
    const st = await page.evaluate(u => fetch(u).then(r => r.ok && r.headers.get('content-type') === 'image/webp').catch(() => false), t.plan);
    ok(st, `official plan image exists for ${t.code}`);
  }
  ok(await page.$('#site-plan img') && /illustrative purposes only/.test(await page.innerText('#site-plan')) && !/ES20260521-50017-CG01/.test(await page.innerText('#site-plan')), 'site plan with its illustrative-only note, no plan reference line (removed at Dave\'s request)');
  ok((await page.$$('#site-plan .nl-fac li')).length === 47, 'all 47 facilities from the site plan listed');
  ok(/Last updated/.test(text), '"last updated" note');
  for (let y = 0, H = await page.evaluate(() => document.body.scrollHeight); y <= H; y += 500) { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(60); }
  await page.waitForTimeout(900);
  const hidden = await page.$$eval('.nl-reveal', es => es.filter(e => getComputedStyle(e).opacity !== '1').map(e => (e.closest('section') || e).id));
  ok(hidden.length === 0, 'hidden after scrolling: ' + hidden.join());
  ok(await page.$$eval('.nl-reveal', es => es.every(e => getComputedStyle(e).opacity === '1')), 'sections become visible when scrolled to');
  await ctx.close();
});

await test('Wynwood Grand: every unit type opens in 3D first, official plan one tap away', async () => {
  const { page, ctx, errors } = await open('/wynwood-grand/?unit=4P1');
  const codes = await page.$$eval('.fp-chip', cs => cs.map(c => c.dataset.unit));
  ok(codes.length === 8, 'eight unit types listed');
  ok(await page.$$eval('.fp-chip', cs => cs.every(c => c.querySelector('.fp-3d'))), 'every unit type is marked 3D');
  const tabs = await page.$$eval('.fp-tab', ts => ts.map(t => t.dataset.view));
  ok(tabs[0] === '3d' && tabs[1] === 'plan', '"3D model" tab comes before "Official plan"');
  ok((await page.getAttribute('.fp-tab[data-view="3d"]', 'aria-selected')) === 'true', '3D is selected by default');
  await page.locator('#fp-card').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => window.__nlViewer && document.querySelectorAll('.fpv-label').length > 8, null, { timeout: 20000 }); await page.waitForTimeout(500);
  const body = await page.innerText('#fp-body');
  ok(!/DRAFT/.test(body), 'validated model is not labelled draft');
  ok(/illustrative purposes only/.test(body) && /not included in the sale/.test(body), 'visualisation and furniture disclaimers beside the model');
  await page.click('.fp-tab[data-view="plan"]');
  ok(await page.$('#fp-body img[src$="/floor-plans/4P1.webp"]'), 'Official plan tab shows the developer plan');
  ok(/Sale and Purchase Agreement/.test(await page.innerText('#fp-body')), "developer's plan notes shown under the plan");
  // every type: 3D opens by default with the rooms from its official plan
  const expect = { '3D1': ['Bedroom 2', 'Bedroom 3', 'Master Bedroom', 'Kitchen'], '3PS1': ['Study', 'Bedroom 3', 'WC'], '3PS2': ['Study', 'Bedroom 3', 'WC'],
    '4P1': ['Bedroom 4', 'Master Bedroom', 'WC'], '4P2': ['Bedroom 4', 'Master Bedroom', 'WC'], '4PS1': ['Bedroom 4', 'Study', 'Household shelter'],
    '4PS2': ['Bedroom 4', 'Study', 'Household shelter'], '5P1': ['Bedroom 5', 'Junior Master Bedroom', 'Bath 3', 'Master Bedroom'] };
  for (const c of codes) {
    await page.click(`.fp-chip[data-unit="${c}"]`);
    ok((await page.getAttribute('.fp-tab[data-view="3d"]', 'aria-selected')) === 'true', `${c}: 3D shown first`);
    await page.waitForFunction(() => window.__nlViewer && document.querySelectorAll('.fpv-label').length > 6, null, { timeout: 20000 }); await page.waitForTimeout(400);
    const labels = await page.$$eval('.fpv-label', ls => ls.map(l => l.textContent));
    ok((expect[c] || []).every(r => labels.includes(r)), `${c}: model has ${(expect[c] || []).join(', ')}`);
    ok(decodeURIComponent(await page.getAttribute('a[data-wa]', 'href')).includes('unit type ' + c), `${c}: WhatsApp message carries the unit type`);
    if (c === '3PS1' || c === '5P1') await page.screenshot({ path: `tests/out/shots/wynwood-${c.toLowerCase()}-3d.png` });
  }
  await page.evaluate(() => window.__nlViewer.focusRoom('bed5')); await page.waitForTimeout(800);
  ok(/Bedroom 5/.test(await page.innerText('#fp-room')), 'room focus works on the real model');
  ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));
  await ctx.close();
});

await test('Wynwood Grand: 3D site model and sun study', async () => {
  const { page, ctx, errors } = await open('/wynwood-grand/');
  ok(await page.evaluate(() => !!(document.querySelector('#site-3d').compareDocumentPosition(document.querySelector('#site-plan')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'site model sits before the official site plan');
  await page.locator('#st-stage').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => window.__nlSite, null, { timeout: 30000 }); await page.waitForTimeout(800);
  ok(await page.$('#st-stage canvas'), 'site model canvas created');
  const st = await page.$$eval('.site-stack', ls => ls.length), bl = await page.$$eval('.site-block', ls => ls.length);
  ok(st === 54 && bl === 14, `54 stacks and 14 blocks labelled (${st}, ${bl})`);
  ok(/not modelled/.test(await page.innerText('#site-3d')) && !/Unit outlines traced/.test(await page.innerText('#site-3d')), 'site model keeps its sun-study note, without the traced-outline sentence (removed at Dave\'s request)');
  await page.selectOption('#st-month', '5'); await page.fill('#st-time', '480'); await page.dispatchEvent('#st-time', 'input');
  ok(/Morning sun from the (north-east|east|south-east)/.test(await page.innerText('#st-sunpos')), 'morning sun direction named in words (8 am in June)');
  ok(await page.$eval('.site-sun', e => /Morning sun/.test(e.textContent) && e.style.display !== 'none'), 'sun marker labelled on the compass ring');
  ok(await page.$$eval('.site-cmp', es => es.map(e => e.textContent).join('|')) === 'N|E · sunrise|S|W · sunset', 'compass ring marks N, E (sunrise), S, W (sunset)');
  await page.fill('#st-time', '960'); await page.dispatchEvent('#st-time', 'input');
  ok(/Afternoon sun from the/.test(await page.innerText('#st-sunpos')) && await page.$eval('.site-sun', e => /Afternoon sun/.test(e.textContent)), 'afternoon sun named at 4 pm');
  await page.click('[data-st-block="47"]'); await page.waitForTimeout(600);
  ok(/Stack \d+ · Blk 47/.test(await page.innerText('#st-panel')), 'picking a block selects one of its stacks');
  await page.click('[data-st-pick="53"]'); await page.waitForTimeout(400);
  const panel = await page.innerText('#st-panel');
  ok(/Stack 53/.test(panel) && /Outer walls face/.test(panel) && /h in the morning/.test(panel), 'stack panel: type, facing and sun hours');
  ok(await page.evaluate(() => { const c = document.querySelector('#st-heat'); if (!c || c.width < 100) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n > d.length / 40; }), 'month-by-hour sun chart drawn');
  await page.evaluate(() => window.__nlSite.select('20')); await page.waitForTimeout(500);   // stack 20: lower floors shaded by Blk 33 in the afternoon
  ok(await page.$$eval('.st-bylevel tr[data-st-floor]', rs => rs.length) === 8, 'sun shown for each of the 8 storeys');
  const lv = await page.$$eval('.st-bylevel tr[data-st-floor]', rs => rs.map(r => r.querySelectorAll('td')[1].textContent + r.querySelectorAll('td')[2].textContent));
  ok(new Set(lv).size > 1, 'storeys differ in sun hours (' + lv.join(' ') + ')');
  await page.click('[data-st-floor="8"]');
  ok(/storey 8/.test(await page.innerText('.st-sum')), 'tapping a storey updates the year chart and summary');
  // colour by sun on each floor
  const col = () => page.evaluate(() => { const v = window.__nlSite; let c = null; v.scene.traverse(o => { if (!c && o.userData && o.userData.stack === '13' && o.userData.floor === 8 && o.material && o.material.color) c = o.material.color.getHexString(); }); return c; });
  const typeCol = await col();
  await page.click('[data-st-colour="sun"]'); await page.waitForTimeout(200);
  const sunCol = await col();
  ok(typeCol !== sunCol && !(await page.$eval('#st-legend-sun', e => e.hidden)) && await page.$eval('#st-legend-type', e => e.hidden), 'colour by sun recolours every storey and swaps the legend');
  await page.click('[data-st-colour="type"]');
  await page.click('[data-st-unit]'); await page.waitForTimeout(600);
  ok((await page.getAttribute('.fp-tab[data-view="3d"]', 'aria-selected')) === 'true', '"See the layout in 3D" opens the unit type in 3D');
  const ev = await page.evaluate(() => window.__nlEvents.map(e => e.event));
  ok(ev.includes('site_model_opened') && ev.includes('site_stack_selected'), 'site model analytics events');
  ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));
  await page.locator('#st-stage').scrollIntoViewIfNeeded(); await page.screenshot({ path: 'tests/out/shots/wynwood-site-3d.png' });
  await ctx.close();
});

await test('Wynwood Grand: walk-through of a unit', async () => {
  const { page, ctx, errors } = await open('/wynwood-grand/?unit=4P2');
  await page.locator('#fp-card').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => window.__nlViewer && document.querySelectorAll('.fpv-label').length > 6, null, { timeout: 20000 });
  ok(await page.$('[data-act="walk"]'), '"Walk through" button in the 3D toolbar');
  ok(await page.$$eval('.fpv-label', ls => ls.every(l => getComputedStyle(l).opacity === '0')), 'room names hidden until pointed at, so they do not cover the layout');
  await page.locator('#fp-stage').scrollIntoViewIfNeeded();
  const cb = await (await page.$('#fp-stage canvas')).boundingBox(); let named = null;
  for (let i = 3; i < 10 && !named; i++) for (let j = 2; j < 7 && !named; j++) { await page.mouse.move(cb.x + cb.width * i / 12, cb.y + cb.height * j / 8); await page.waitForTimeout(40); named = await page.$eval('.fpv-labels', l => { const h = l.querySelector('.is-hover'); return h && getComputedStyle(h).opacity !== '0' ? h.textContent : null; }); }
  ok(!!named, 'pointing at a room shows its name (' + named + ')');
  await page.click('[data-act="names"]');
  ok(await page.waitForFunction(() => [...document.querySelectorAll('.fpv-label')].every(l => getComputedStyle(l).opacity === '1'), null, { timeout: 3000 }).then(() => true, () => false), '"Room names" shows every name');
  await page.click('[data-act="names"]');
  await page.click('[data-act="walk"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => window.__nlViewer.walk.on) && !(await page.$eval('#fp-walk', e => e.hidden)), 'walk-through starts and shows its controls');
  ok(/Entrance/.test(await page.innerText('#fp-walk-room')), 'starts just inside the main entrance');
  const unreached = await page.evaluate(() => { const v = window.__nlViewer.walk, got = v.reachable(); return ['living', 'dining', 'kitchen', 'master', 'mbath', 'bed2', 'bed3', 'bed4', 'bath2', 'balcony'].filter(r => !got.includes(r)); });
  ok(unreached.length === 0, 'every main room reachable on foot through the doorways (' + unreached.join() + ')');
  const p0 = await page.evaluate(() => window.__nlViewer.walk.where());
  await page.dispatchEvent('[data-hold="fwd"]', 'pointerdown'); await page.waitForTimeout(1600); await page.dispatchEvent('[data-hold="fwd"]', 'pointerup');
  const p1 = await page.evaluate(() => window.__nlViewer.walk.where());
  ok(Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.5, 'holding forward walks into the home');
  const rooms = await page.evaluate(() => window.__nlViewer.walk.rooms().map(r => r.id));
  ok(['living', 'master', 'bed2', 'bed3', 'kitchen'].every(r => rooms.includes(r)), 'every main room can be visited');
  const wrong = await page.evaluate(ids => ids.filter(id => { window.__nlViewer.walk.goTo(id); return window.__nlViewer.walk.where().room !== id; }), rooms);
  ok(wrong.length === 0, '"Go to" puts you inside each room: ' + wrong.join());
  await page.selectOption('#fp-walk-go', 'master'); await page.waitForTimeout(200);
  ok(/Master/.test(await page.innerText('#fp-walk-room')), 'Go to menu moves to the master bedroom');
  // walls hold: walk forward for a long time from every direction and never leave the unit or stand in a wall
  const escaped = await page.evaluate(async () => {
    const v = window.__nlViewer.walk, out = [];
    for (let k = 0; k < 8; k++) { v.goTo('master'); v.turn(k * 45); for (let i = 0; i < 80; i++) v.step(0.1); const w = v.where(); if (!w.room) out.push(k + ':' + w.x.toFixed(2) + ',' + w.y.toFixed(2)); }
    return out;
  });
  ok(escaped.length === 0, 'cannot walk through walls or out of windows (' + escaped.join() + ')');
  await page.keyboard.press('Escape'); await page.waitForTimeout(700);
  ok(!(await page.evaluate(() => window.__nlViewer.walk.on)) && await page.$eval('#fp-walk', e => e.hidden), 'Escape leaves the walk-through and returns to the dollhouse view');
  ok((await page.evaluate(() => window.__nlEvents.map(e => e.event))).includes('walkthrough_started'), 'walk-through analytics event');
  ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));
  await ctx.close();
});

await test('Wynwood Grand: site model stays a fixed rectangle on phones', async () => {
  const { page, ctx, errors } = await open('/wynwood-grand/', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await page.evaluate(() => document.querySelector('#site-3d').scrollIntoView());
  await page.waitForFunction(() => window.__nlSite, null, { timeout: 30000 }); await page.waitForTimeout(1500);
  const a = await page.evaluate(() => { const s = document.querySelector('#st-stage'); return [s.clientWidth, s.clientHeight]; });
  await page.waitForTimeout(1500);
  const b = await page.evaluate(() => { const s = document.querySelector('#st-stage'); return [s.clientWidth, s.clientHeight]; });
  ok(a[1] === b[1] && a[1] < a[0], `stage does not grow and is wider than tall (${a} → ${b})`);
  const d0 = await page.evaluate(() => window.__nlSite.camera.position.distanceTo(window.__nlSite.controls.target));
  await page.click('[data-st-nav="in"]'); await page.waitForTimeout(500);
  const d1 = await page.evaluate(() => window.__nlSite.camera.position.distanceTo(window.__nlSite.controls.target));
  ok(d1 < d0 * 0.8, 'zoom-in button moves closer');
  const p0 = await page.evaluate(() => window.__nlSite.camera.position.toArray());
  await page.click('[data-st-nav="right"]'); await page.waitForTimeout(600);
  const p1 = await page.evaluate(() => window.__nlSite.camera.position.toArray());
  ok(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 20, 'turn button rotates the view');
  ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));
  await ctx.close();
});

await test('Wynwood Grand: intro flyover video and agent photo', async () => {
  const { page, ctx, errors } = await open('/wynwood-grand/');
  const v = await page.$('#nl-video');
  ok(v, 'intro video embedded');
  ok(await page.evaluate(() => { const v = document.querySelector('#nl-video'); return v.muted && v.hasAttribute('playsinline') && v.hasAttribute('controls') && v.preload === 'none'; }), 'video is muted, inline, has controls and does not preload');
  ok(/indicative 3D site model/.test(await page.innerText('.nl-intro-video')) && /Not an artist/.test(await page.innerText('.nl-intro-video')), 'video caption says what it is');
  const head = await page.evaluate(() => fetch('/projects/wynwood-grand/marketing/flyover.mp4').then(r => r.ok));
  ok(head, 'video file served');
  ok(await page.$('.nl-hero-img[src*="aqua-sanctuary"]') && /Artist's impression/.test(await page.innerText('.nl-hero-credit')), 'hero uses the developer artist\'s impression with a credit');
  await page.locator('#nl-video').scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
  ok((await page.evaluate(() => window.__nlEvents.map(e => e.event))).includes('intro_video_viewed'), 'video view event when it comes on screen');
  ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));
  await ctx.close();
});

await test('Wynwood Grand: release build is blocked until approvals', async () => {
  // gate logic: take the approvals out for a moment, then put the files back exactly as they were
  const tmp = mkdtempSync(join(tmpdir(), 'wg-')), PD = 'projects/wynwood-grand';
  const files = ['project.json', ...readdirSync(join(PD, 'geometry')).map(f => 'geometry/' + f)], saved = files.map(f => readFileSync(join(PD, f)));
  let out = '';
  try {
    const P = JSON.parse(saved[0]); P.siteModelApproved = false; P.developerMaterials.publicUse = []; writeFileSync(join(PD, 'project.json'), JSON.stringify(P));
    files.slice(1).forEach((f, i) => { const G = JSON.parse(saved[i + 1]); G.validation.approvedBy = null; writeFileSync(join(PD, f), JSON.stringify(G)); });
    try { execSync(`python3 tools/build_project_page.py wynwood-grand --release --out ${join(tmp, 'out')}`, { stdio: 'pipe' }); }
    catch (e) { out = String(e.stdout); }
  } finally { files.forEach((f, i) => writeFileSync(join(PD, f), saved[i])); }
  ok(/RELEASE BLOCKED/.test(out) && /not yet approved by the agent/.test(out), 'release refuses models without the agent\'s approval');
  ok(/site model and sun study not yet approved/.test(out), 'release refuses the site model and sun study without approval');
  ok(/not cleared for public use/.test(out), 'release refuses the developer briefing images until cleared');
  // the real project: approvals recorded; only the p.11 location map is released from the deck
  out = execSync(`python3 tools/build_project_page.py wynwood-grand --release --no-developer-images --out ${join(tmp, 'pub')}`, { stdio: 'pipe' }).toString();
  const html = readFileSync(join(tmp, 'pub', 'wynwood-grand', 'index.html'), 'utf8');
  ok(/RELEASE/.test(out) && !/REVIEW BUILD/.test(html), 'public release builds, without the review banner');
  ok((html.match(/images\/developer\/[a-z-]+\.webp/g) || []).every(m => m.includes('location-map')) && html.includes('location-map.webp'), 'public release carries only the deck\'s location map');
  ok(html.includes('nl-gmap') && html.includes('t=k'), 'public release has the satellite Google map');
  rmSync(tmp, { recursive: true, force: true });
});

await test('Wynwood Grand: artist impressions, location map and interiors', async () => {
  const { page, ctx, errors } = await open('/wynwood-grand/');
  const btns = await page.$$eval('.nl-fac-btn', bs => bs.map(b => b.dataset.cap));
  ok(btns.length >= 12 && ['Culinary Pavilion', 'Gourmet Pavilion', '50 m Lap Pool', 'Water Lily Play', 'Arrival Water Court', 'Gymnasium'].every(n => btns.includes(n)), 'facilities with an artist\'s impression are marked (' + btns.length + ')');
  const cul = page.locator('.nl-fac-btn', { hasText: 'Culinary Pavilion' });
  await cul.scrollIntoViewIfNeeded(); await page.waitForTimeout(1200); await cul.hover(); await page.waitForTimeout(300);
  ok(!(await page.$eval('#nl-peek', e => e.hidden)) && /culinary-pavilion-sm/.test(await page.$eval('#nl-peek img', i => i.src)), 'hovering a facility shows a preview');
  await cul.click(); await page.waitForTimeout(300);
  ok(!(await page.$eval('#nl-lb', e => e.hidden)) && /culinary-pavilion\.webp/.test(await page.$eval('#nl-lb-img', i => i.src)) && /Culinary Pavilion/.test(await page.innerText('#nl-lb')), 'clicking opens the full artist\'s impression with its name');
  ok(await page.evaluate(() => fetch(document.querySelector('#nl-lb-img').src).then(r => r.ok)), 'image file served');
  await page.keyboard.press('Escape'); ok(await page.$eval('#nl-lb', e => e.hidden), 'Escape closes it');
  // location map
  await page.locator('#nl-lmap').scrollIntoViewIfNeeded();
  await page.click('[data-lm="in"]'); await page.click('[data-lm="right"]'); await page.waitForTimeout(300);
  let v = await page.evaluate(() => ({ ...window.__nlMap }));
  ok(v.s > 1.3 && v.r === 45, 'map zooms and rotates with the buttons');
  const bx = await (await page.$('#nl-lmap')).boundingBox();
  await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await page.mouse.down(); await page.mouse.move(bx.x + bx.width / 2 + 80, bx.y + bx.height / 2 + 30, { steps: 5 }); await page.mouse.up();
  await page.mouse.wheel(0, -300); await page.waitForTimeout(200);
  const v2 = await page.evaluate(() => ({ ...window.__nlMap }));
  ok(Math.abs(v2.x - v.x) > 40 && v2.s > v.s, 'map drags and wheel-zooms');
  await page.click('[data-lm="reset"]'); v = await page.evaluate(() => ({ ...window.__nlMap }));
  ok(v.s === 1 && v.r === 0 && v.x === 0, 'reset returns the map');
  ok(/Woodlands South MRT Station/.test(await page.innerText('#location')) && /Innova Primary School/.test(await page.innerText('#location')), 'map legend listed as text');
  // interiors
  ok(await page.$$eval('.nl-int-card', c => c.length) === 4 && /Kuche/.test(await page.innerText('.nl-int')), 'interior design images and provisions shown');
  ok(errors.length === 0, 'no script errors: ' + errors.join(' | '));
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
  ok(!/Dave/.test(was.join(' ')), 'WhatsApp messages do not name the agent');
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

await test('Wynwood Grand: live enquiry goes to the sheet, then the thank-you page', async () => {
  // release build with a stand-in Google Apps Script address; agent.json is put back exactly as it was
  const A = 'shared/agent.json', saved = readFileSync(A), EP = 'https://script.google.com/macros/s/TEST/exec';
  try {
    const J = JSON.parse(saved); J.leadForm.sheetEndpoint = EP; writeFileSync(A, JSON.stringify(J));
    execSync('python3 tools/build_project_page.py wynwood-grand --release --no-developer-images --out tests/out/live', { stdio: 'pipe' });
  } finally { writeFileSync(A, saved); }
  const { page, ctx, sent } = await open('/tests/out/live/wynwood-grand/');
  const got = [];
  await ctx.route(EP, r => { got.push(r.request().postData()); r.fulfill({ status: 200, body: '{"ok":true}' }); });
  await page.locator('#nl-form').scrollIntoViewIfNeeded();
  await page.fill('#f-name', 'Test Buyer'); await page.fill('#f-phone', '+65 9123 4567'); await page.fill('#f-email', 'buyer@example.com');
  await page.check('#f-consent'); await page.click('#nl-form button[type=submit]');
  await page.waitForURL(/\/thank-you\/$/, { timeout: 5000 }).catch(() => {});
  const lead = got[0] ? JSON.parse(got[0]) : {};
  ok(lead.name === 'Test Buyer' && lead.phone === '+65 9123 4567' && lead.email === 'buyer@example.com' && lead.consent === 'yes' && lead.project === 'Wynwood Grand', 'enquiry details sent to the Google Sheet script');
  ok(sent.length === 0, 'no second copy to the backup email service when the sheet takes it');
  ok(/\/thank-you\/$/.test(page.url()) && /contact you shortly/.test(await page.innerText('body')), 'visitor lands on "we will contact you shortly"');
  ok(/CEA Registration No\. R069350A/.test(await page.innerText('body')) && !!(await page.$('a[href*="wa.me/6583705070"]')), 'thank-you page keeps the agent details and a WhatsApp button');
  await ctx.close();
});

await test('Wynwood Grand: guide prices and confirmed preview dates (release)', async () => {
  const html = readFileSync('tests/out/live/wynwood-grand/index.html', 'utf8');
  ok(/Showflat opens 11 December 2026 · e-applications 11–27 December 2026 · booking day 16 January 2027/.test(html) && !/Preview dates to be announced/.test(html), 'release shows the agent-confirmed preview dates');
  const { page, ctx } = await open('/tests/out/live/wynwood-grand/');
  const rows = await page.$$eval('#prices tbody tr', trs => trs.map(t => t.innerText.replace(/\s+/g, ' ').trim()));
  ok(rows.length === 5, 'five guide prices');
  const want = [['3-Bedroom Deluxe', '829 sq ft', 'S$1.478m', 'S$1,783 psf'], ['3-Bedroom Premium + Study', '883 sq ft', 'S$1.588m', 'S$1,798 psf'],
    ['4-Bedroom Premium', '1,066 sq ft', 'S$1.908m', 'S$1,790 psf'], ['4-Bedroom Premium + Study', '1,163 sq ft', 'S$2.058m', 'S$1,770 psf'], ['5-Bedroom Premium', '1,313 sq ft', 'S$2.348m', 'S$1,788 psf']];
  ok(want.every((w, k) => w.every(x => (rows[k] || '').includes(x))), 'each row matches the prices Dave gave');
  ok(/as at 9 December 2026/.test(await page.innerText('#prices')) && /subject to change/.test(await page.innerText('#prices')), 'prices carry their date and a subject-to-change note');
  ok(!!(await page.$('header a[href="#prices"]')), 'Prices link in the menu');
  await ctx.close();
});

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
  await page.locator('#fp-stage').scrollIntoViewIfNeeded();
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
