/*
 * New launch development page behaviour (shared). Reads the JSON the build script embeds in
 * #nl-data. The 3D engine (Three.js, ~700 KB) is only downloaded when a buyer opens a 3D model,
 * so the page itself stays light. Everything works without 3D: plans, enquiries, WhatsApp.
 */
const D = JSON.parse(document.getElementById('nl-data').textContent);
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- analytics: uses whatever the site already has; adds no new provider ---------- */
export function track(event, props = {}) {
  const p = { project: D.slug, ...props };
  try {
    if (window.gtag) window.gtag('event', event, p);
    if (Array.isArray(window.dataLayer)) window.dataLayer.push({ event, ...p });
    if (window.zaraz && window.zaraz.track) window.zaraz.track(event, p);
  } catch (e) { /* never break the page for analytics */ }
  (window.__nlEvents = window.__nlEvents || []).push({ event, ...p });
}
track('development_page_view');
document.addEventListener('click', e => {
  const a = e.target.closest('[data-track]');
  if (a) track(a.dataset.track, { where: a.dataset.where || null, unit: state.unit || null });
});

/* ---------- WhatsApp links always carry the development and the selected unit type ---------- */
const state = { unit: null, view: '3d', viewer: null, intent: 'showflat' };
const INTENT_TEXT = {
  showflat: 'book a showflat appointment', floorplans: 'get the latest floor plans', prices: 'get the latest price information',
  eligibility: 'check my EC eligibility', agent: 'speak with you',
};
function waText(intent) {
  const first = D.agent.name.split(' ')[0];
  const unit = state.unit ? ` (unit type ${state.unit})` : '';
  const want = intent && INTENT_TEXT[intent] ? ` I would like to ${INTENT_TEXT[intent]}.` : ' I would like to find out more.';
  return `Hi ${first}, I am interested in ${D.name}${unit}.${want}`;
}
function waHref(intent) { return `https://wa.me/${D.agent.whatsapp}?text=${encodeURIComponent(waText(intent))}`; }
function refreshWa() { $$('[data-wa]').forEach(a => { a.href = waHref(a.dataset.intentWa || null); }); }

/* ---------- intents (hero buttons, chips and form select stay in step) ---------- */
function setIntent(intent) {
  if (!INTENT_TEXT[intent]) return;
  state.intent = intent;
  $$('.nl-intent').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.intent === intent)));
  const sel = $('#f-intent'); if (sel) sel.value = intent;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-intent]');
  if (b) setIntent(b.dataset.intent);
});
$('#f-intent')?.addEventListener('change', e => setIntent(e.target.value));

/* ---------- floor plan explorer ---------- */
const card = $('#fp-card');
function unitByCode(c) { return D.types.find(t => t.code === c); }
function specs(t) {
  const s = [];
  if (t.bedrooms != null) s.push(`${t.bedrooms} bedrooms`);
  if (t.bathrooms != null) s.push(`${t.bathrooms} bathrooms`);
  if (t.areaSqft) s.push(`${Number(t.areaSqft).toLocaleString('en-SG')} sq ft${t.areaSqm ? ` (${t.areaSqm} sq m)` : ''}`);
  if (t.study) s.push('Study');
  if (t.balcony) s.push('Balcony');
  (t.features || []).forEach(f => s.push(f));
  if (t.homes) s.push(`${t.homes} homes of this type`);
  return s;
}
function renderCard() {
  if (!card) return;
  const t = unitByCode(state.unit);
  if (!t) { card.innerHTML = '<div class="fp-body"><p class="fp-meta">Choose a unit type to see its plan.</p></div>'; return; }
  const has3d = !!t.model;
  if (!has3d && state.view === '3d') state.view = 'plan';
  card.innerHTML = `
    <div class="fp-head">
      <div><h3 class="fp-code">Type ${esc(t.code)}</h3>${t.name ? `<p class="fp-name">${esc(t.name)}</p>` : ''}<p class="fp-meta">${t.bedrooms != null ? esc(t.bedrooms) + '-bedroom' : ''}${t.areaSqft ? ' · ' + esc(Number(t.areaSqft).toLocaleString('en-SG')) + ' sq ft' : ''}</p></div>
      ${has3d ? `<div class="fp-tabs" role="tablist" aria-label="Plan view">
        <button class="fp-tab" role="tab" data-view="3d" aria-selected="${state.view === '3d'}">3D model${t.modelStatus === 'draft' ? ' (draft)' : ''}</button>
        <button class="fp-tab" role="tab" data-view="plan" aria-selected="${state.view === 'plan'}">Official plan</button></div>` : ''}
    </div>
    <div class="fp-specs">${specs(t).map(s => `<span class="fp-spec">${esc(s)}</span>`).join('')}</div>
    <div class="fp-body" id="fp-body"></div>
    <div class="fp-actions">
      <a class="btn btn-wa btn-sm" data-wa data-intent-wa="floorplans" data-track="whatsapp_click" data-where="floor_plan" target="_blank" rel="noopener" href="${waHref('floorplans')}">Ask about Type ${esc(t.code)}</a>
      <a class="btn btn-ghost btn-sm" href="#enquire" data-intent="showflat" data-track="showflat_click" data-where="floor_plan">Book a viewing</a>
    </div>`;
  renderBody();
}
function renderBody() {
  const t = unitByCode(state.unit), body = $('#fp-body');
  if (!t || !body) return;
  disposeViewer();
  if (state.view === '3d' && t.model) { mount3d(t, body); return; }
  body.innerHTML = t.plan
    ? `<div class="fp-plan"><img src="${esc(t.plan)}" alt="Official floor plan, Type ${esc(t.code)}" loading="lazy" data-zoom></div><p class="fp-credit">${esc(t.planCredit)} Tap the plan to enlarge.</p>${D.disclosures.plans ? `<p class="fp-credit">${esc(D.disclosures.plans)}</p>` : ''}`
    : `<div class="fp-plan"><div class="fp-plan-missing"><div><p>The official plan for Type ${esc(t.code)} is available on request.</p><a class="btn btn-wa btn-sm" data-wa data-intent-wa="floorplans" target="_blank" rel="noopener" href="${waHref('floorplans')}">Request the plan</a></div></div></div>`;
}
function selectUnit(code, fromUser) {
  state.unit = code;
  const tt = unitByCode(code); state.view = tt && tt.model ? '3d' : 'plan'; // 3D first, official plan one tap away
  $$('.fp-chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.unit === code)));
  const sel = $('#f-unit'); if (sel && [...sel.options].some(o => o.value === code)) sel.value = code;
  refreshWa(); renderCard();
  if (fromUser) track('unit_type_selected', { unit: code });
}
document.addEventListener('click', e => {
  const chip = e.target.closest('.fp-chip'); if (chip) { selectUnit(chip.dataset.unit, true); track('floor_plan_selected', { unit: chip.dataset.unit }); }
  const tab = e.target.closest('.fp-tab');
  if (tab) { state.view = tab.dataset.view; $$('.fp-tab').forEach(x => x.setAttribute('aria-selected', String(x === tab))); renderBody(); }
  const z = e.target.closest('[data-zoom]');
  if (z && $('#fp-zoom')) { const d = $('#fp-zoom'); $('img', d).src = z.src; $('img', d).alt = z.alt; d.showModal(); }
  if (e.target.closest('#fp-zoom [data-close]') || e.target.id === 'fp-zoom') $('#fp-zoom').close();
});
$('#f-unit')?.addEventListener('change', e => { if (e.target.value) selectUnit(e.target.value, true); else { state.unit = null; refreshWa(); } });

/* ---------- 3D ---------- */
function disposeViewer() { if (state.viewer) { try { state.viewer.dispose(); } catch (e) {} state.viewer = null; } }
async function mount3d(t, body) {
  const isDraft = t.modelStatus === 'draft';
  body.innerHTML = `
    ${isDraft ? '<p class="fp-disc" style="border-color:#b3532e;margin:0 0 10px">DRAFT MODEL for review only: not yet checked against the official plan. Not for publication.</p>' : ''}
    <div class="fp-stage-wrap" id="fp-stage-wrap">
      <div class="fp-tools" role="toolbar" aria-label="3D controls">
        <button class="fp-tool fp-tool-walk" type="button" data-act="walk" aria-pressed="false">Walk through</button>
        <button class="fp-tool" type="button" data-cam="iso" aria-pressed="true">Dollhouse</button>
        <button class="fp-tool" type="button" data-cam="top" aria-pressed="false">Top-down</button>
        <button class="fp-tool" type="button" data-act="reset">Reset</button>
        <button class="fp-tool" type="button" data-act="names" aria-pressed="false">Room names</button>
        <button class="fp-tool" type="button" data-act="furn" aria-pressed="true">Furnished</button>
        <button class="fp-tool" type="button" data-act="walls" aria-pressed="false">Full-height walls</button>
        <button class="fp-tool" type="button" data-act="fs">Full screen</button>
      </div>
      <div class="fp-stage-box">
        <div class="fp-stage fpv-stage" id="fp-stage"><div class="fp-loading">Loading the 3D model…</div></div>
        <div class="fp-walk" id="fp-walk" hidden>
          <div class="fp-walk-top">
            <span class="fp-walk-room" id="fp-walk-room" aria-live="polite"></span>
            <label class="fp-walk-go"><span class="sr-only">Go to room</span><select id="fp-walk-go"><option value="">Go to…</option></select></label>
            <button class="fp-walk-exit" type="button" data-walk-exit>Exit</button>
          </div>
          <div class="fp-walk-pad" role="group" aria-label="Walk controls">
            <button type="button" data-hold="fwd" class="up" aria-label="Walk forward">▲</button>
            <button type="button" data-hold="left" class="lt" aria-label="Turn left">⟲</button>
            <button type="button" data-hold="right" class="rt" aria-label="Turn right">⟳</button>
            <button type="button" data-hold="back" class="dn" aria-label="Walk back">▼</button>
          </div>
        </div>
      </div>
      <p class="fp-room" id="fp-room" aria-live="polite"></p>
      <p class="fp-hint" id="fp-hint">Drag to turn, pinch or scroll to zoom, two fingers (or right-drag) to move. Point at (or tap) a room to see its name, or press <b>Room names</b> to show them all. Press <b>Walk through</b> to explore at eye level.</p>
    </div>
    <p class="fp-disc">${esc(D.disclosures.visualisation || '')}</p>
    <p class="fp-credit">Compare with the <button type="button" class="fp-tool" style="min-height:30px" data-view-plan>official plan</button>.</p>`;
  track('viewer_3d_opened', { unit: t.code });
  const stage = $('#fp-stage');
  try {
    const [{ mountViewer, webglAvailable }, geo] = await Promise.all([
      import(new URL(`../floor-plan-viewer/viewer.js?v=${D.build}`, import.meta.url).href),
      fetch(t.model).then(r => { if (!r.ok) throw new Error('model-missing'); return r.json(); }),
    ]);
    if (!webglAvailable()) throw new Error('webgl-unavailable');
    if (state.unit !== t.code || state.view !== '3d') return; // user moved on while loading
    stage.innerHTML = '';
    state.viewer = await mountViewer(stage, geo, {
      furnished: true,
      onWalkRoom(room) { const el = $('#fp-walk-room'); if (el) el.textContent = room ? room.name : 'Doorway'; },
      onRoomSelect(room) {
        const el = $('#fp-room'); if (!el) return;
        if (!room) { el.textContent = ''; return; }
        el.textContent = room.name + (room.statedAreaSqm ? ` · ${room.statedAreaSqm} sq m (as stated on plan)` : '') + (room.approx ? ' · shape approximate' : '');
      },
    });
    window.__nlViewer = state.viewer;
    const go = $('#fp-walk-go');
    if (go && state.viewer.walk) go.insertAdjacentHTML('beforeend', geo.rooms.filter(r => r.name && r.kind !== 'ledge' && r.label !== false).map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join(''));
  } catch (err) {
    stage.innerHTML = `<div class="fp-plan-missing"><div><p>${err.message === 'webgl-unavailable'
      ? 'Your browser cannot show 3D models (WebGL is switched off or not supported).'
      : 'The 3D model could not be loaded.'} The official plan is below.</p></div></div>`;
    const t2 = unitByCode(state.unit);
    if (t2 && t2.plan) stage.insertAdjacentHTML('afterend', `<div class="fp-plan" style="margin-top:12px"><img src="${esc(t2.plan)}" alt="Official floor plan, Type ${esc(t2.code)}"></div>`);
    track('viewer_3d_failed', { unit: t.code, reason: err.message });
  }
}
document.addEventListener('click', e => {
  const v = state.viewer;
  if (e.target.closest('[data-view-plan]')) { state.view = 'plan'; $$('.fp-tab').forEach(x => x.setAttribute('aria-selected', String(x.dataset.view === 'plan'))); renderBody(); return; }
  const b = e.target.closest('.fp-tool'); if (!b || !v) return;
  if (b.dataset.act === 'walk') {
    if (v.walk.on) v.setMode('iso'); else { v.setMode('walk'); track('walkthrough_started', { unit: state.unit }); }
    syncWalk(); return;
  }
  if (b.dataset.cam) { v.setMode(b.dataset.cam); $$('[data-cam]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); syncWalk(); }
  if (b.dataset.act === 'reset') { v.reset(); $$('[data-cam]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.cam === 'iso'))); syncWalk(); }
  if (b.dataset.act === 'names') { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); v.showAllLabels(on); }
  if (b.dataset.act === 'furn') { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); v.setFurnished(on); }
  if (b.dataset.act === 'walls') { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); v.setWalls(on ? 'full' : 'low'); }
  if (b.dataset.act === 'fs') {
    const w = $('#fp-stage-wrap');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (w.requestFullscreen) w.requestFullscreen().catch(() => {});
    else if (w.webkitRequestFullscreen) w.webkitRequestFullscreen();
  }
});

/* ---------- full screen: re-frame the model to the new size ---------- */
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => setTimeout(() => {
  const v = state.viewer; if (!v || (v.walk && v.walk.on)) return;
  const cam = ($$('[data-cam]').find(x => x.getAttribute('aria-pressed') === 'true') || {}).dataset;
  v.setMode(cam && cam.cam === 'top' ? 'top' : 'iso');
}, 120)));

/* ---------- walk-through controls ---------- */
function syncWalk() {
  const v = state.viewer, on = !!(v && v.walk && v.walk.on);
  const hud = $('#fp-walk'); if (hud) hud.hidden = !on;
  $$('[data-act="walk"]').forEach(x => { x.setAttribute('aria-pressed', String(on)); x.textContent = on ? 'Exit walk-through' : 'Walk through'; });
  $$('[data-cam], [data-act="walls"]').forEach(x => { x.disabled = on; });
  if (on) $$('[data-cam]').forEach(x => x.setAttribute('aria-pressed', 'false'));
  else if (v && !$$('[data-cam]').some(x => x.getAttribute('aria-pressed') === 'true')) $$('[data-cam]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.cam === 'iso')));
  const h = $('#fp-hint');
  if (h) h.innerHTML = on ? 'Drag to look around. Tap the floor to walk there, or hold the arrows (keyboard: arrow keys or W A S D). Use <b>Go to…</b> to jump to a room.'
    : 'Drag to turn, pinch or scroll to zoom, two fingers (or right-drag) to move. Point at (or tap) a room to see its name, or press <b>Room names</b> to show them all. Press <b>Walk through</b> to explore at eye level.';
  const go = $('#fp-walk-go'); if (go) go.value = '';
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-walk-exit]') && state.viewer) { state.viewer.setMode('iso'); syncWalk(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'fp-walk-go' && e.target.value && state.viewer) { state.viewer.walk.goTo(e.target.value); e.target.value = ''; }
});
const holdOff = () => { const v = state.viewer; if (v && v.walk) ['fwd', 'back', 'left', 'right'].forEach(d => v.walk.hold(d, false)); };
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-hold]'); const v = state.viewer; if (!b || !v || !v.walk) return;
  e.preventDefault(); v.walk.hold(b.dataset.hold, true);
});
['pointerup', 'pointercancel', 'blur'].forEach(t => window.addEventListener(t, holdOff));
document.addEventListener('pointerout', e => { if (e.target.closest && e.target.closest('[data-hold]')) holdOff(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.viewer && state.viewer.walk && state.viewer.walk.on) { state.viewer.setMode('iso'); syncWalk(); } });

/* ---------- map loads only on request (privacy and speed) ---------- */
document.addEventListener('click', e => {
  if (!e.target.closest('[data-map-load]')) return;
  const m = $('#nl-map');
  m.innerHTML = `<iframe title="Map of ${esc(D.name)}" src="${esc(m.dataset.src)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;
  track('map_opened');
});

/* ---------- enquiry form (same email service as the rest of davengproperty.com) ---------- */
const form = $('#nl-form');
form?.addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('#nl-form-msg'), btn = $('button[type=submit]', form);
  const F = form.elements;
  const name = F['name'].value.trim(), phone = F['phone'].value.trim();
  msg.className = 'nl-form-msg full';
  if (!name || !/^[+\d][\d\s-]{6,}$/.test(phone)) { msg.textContent = 'Please enter your name and a valid mobile number.'; msg.classList.add('err'); return; }
  if (!$('#f-consent').checked) { msg.textContent = 'Please tick the consent box so I can reply to you.'; msg.classList.add('err'); return; }
  const fd = new FormData();
  fd.append('name', name); fd.append('phone', phone); fd.append('email', F['email'].value.trim());
  fd.append('project', D.name); fd.append('request', INTENT_TEXT[F['intent'].value] || F['intent'].value);
  fd.append('unit_type', F['unit'].value || 'not specified'); fd.append('message', F['message'].value.trim());
  fd.append('_subject', `${D.name} enquiry: ${F['intent'].value}${F['unit'].value ? ' / Type ' + F['unit'].value : ''}`);
  fd.append('_template', 'table'); fd.append('_captcha', 'false'); fd.append('_honey', '');
  btn.disabled = true; btn.textContent = 'Sending…';
  track('enquiry_submitted', { intent: F['intent'].value, unit: F['unit'].value || null });
  try {
    if (D.review) throw new Error('review-build'); // review builds never send real enquiries
    const r = await fetch(D.lead.endpoint, { method: 'POST', body: fd, headers: { Accept: 'application/json' } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || String(j.success) !== 'true') throw new Error('send-failed');
    msg.textContent = 'Thank you. I will be in touch shortly.'; msg.classList.add('ok'); form.reset(); setIntent(state.intent);
  } catch (err) {
    msg.innerHTML = err.message === 'review-build'
      ? 'Review build: enquiries are not sent. On the live page this goes to Dave by email.'
      : `Sorry, that did not send. Please <a href="${waHref(F['intent'].value)}" target="_blank" rel="noopener">WhatsApp me</a> instead.`;
    msg.classList.add('err');
  } finally { btn.disabled = false; btn.textContent = 'Send enquiry'; }
});

/* ---------- gentle reveal on scroll ---------- */
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.nl-reveal').forEach(el => io.observe(el));
} else $$('.nl-reveal').forEach(el => el.classList.add('in'));

/* ---------- 3D site model + sun study ---------- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const clock = m => { const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0'); return `${(h + 11) % 12 + 1}:${mm} ${h < 12 ? 'am' : 'pm'}`; };
const site = { v: null, data: null, sun: null, floor: '4', timer: 0 };
const COMPASS_WORD = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };
function facing(faces) {
  const by = {}; let tot = 0;
  for (const [az, len] of faces) { const k = COMPASS[Math.round(az / 45) % 8]; by[k] = (by[k] || 0) + len; tot += len; }
  return Object.entries(by).filter(([, l]) => l / tot >= 0.15).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
function sunHours(rows) { // average hours a day with at least 20% of the outer walls in direct sun, before / after 1 pm
  let am = 0, pm = 0;
  rows.forEach(r => [...r].forEach((d, i) => { if (+d >= 2) (7 * 60 + 15 * i < 13 * 60 ? am++ : pm++); }));
  return { am: am * 0.25 / rows.length, pm: pm * 0.25 / rows.length };
}
function drawHeat(canvas, rows) {
  const W = 49, Hh = 12, cw = 8, ch = 13, L = 30, T = 4, B = 18;
  canvas.width = (L + W * cw + 4) * 2; canvas.height = (T + Hh * ch + B) * 2;
  const g = canvas.getContext('2d'); g.scale(2, 2); g.font = '9px Inter, system-ui, sans-serif'; g.fillStyle = '#5f6878';
  rows.forEach((r, m) => {
    g.fillStyle = '#5f6878'; g.fillText(MONTHS[m].slice(0, 3), 2, T + m * ch + 10);
    [...r].forEach((d, i) => {
      const v = +d / 9, am = 7 * 60 + 15 * i < 13 * 60;
      g.fillStyle = v === 0 ? '#eef0f3' : am ? `rgba(61,143,214,${0.25 + 0.75 * v})` : `rgba(230,150,20,${0.25 + 0.75 * v})`;
      g.fillRect(L + i * cw, T + m * ch, cw - 1, ch - 1);
    });
  });
  g.fillStyle = '#5f6878';
  [7, 9, 11, 13, 15, 17, 19].forEach(h => g.fillText(h > 12 ? `${h - 12}pm` : `${h}am`, L + (h - 7) * 4 * cw - 6, T + Hh * ch + 12));
  const mo = site.v ? site.v.state.month : 0, mi = site.v ? site.v.state.minutes : 900;
  g.strokeStyle = '#0a101b'; g.lineWidth = 1.5; g.strokeRect(L + ((mi - 420) / 15) * cw - 1, T + mo * ch - 1, cw + 1, ch + 1);
}
function timeline(row, minutes) {  // one day as a strip: blue = morning sun, orange = afternoon sun, grey = shade
  const cells = [...row].map((d, i) => { const v = +d / 9, am = 7 * 60 + 15 * i < 13 * 60;
    return `<i style="background:${v === 0 ? '#e6e9ee' : am ? `rgba(47,127,208,${0.3 + 0.7 * v})` : `rgba(232,140,16,${0.3 + 0.7 * v})`}"></i>`; }).join('');
  const at = minutes == null ? '' : `<b style="left:${Math.max(0, Math.min(100, (minutes - 420) / 720 * 100))}%"></b>`;
  return `<div class="st-tl">${cells}${at}</div>`;
}
function stackPanel(s) {
  const panel = $('#st-panel'), D2 = site.data, S = site.sun.stacks[s.stack];
  const t = D.types.find(x => x.code === s.type) || {};
  const N = D.site.storeys, mo = site.v ? site.v.state.month : 0, mi = site.v ? site.v.state.minutes : 900;
  const rows = S.floors[site.floor], h = sunHours(rows), face = facing(S.faces);
  const blk = D2.blocks.find(b => b.block === s.block);
  const fl = `storey ${site.floor}`;
  const dir = face.map(k => k.includes('E') ? `<span class="e">${k} · morning sun</span>` : k.includes('W') ? `<span class="w">${k} · afternoon sun</span>`
    : `<span class="o">${k} · ${k === 'N' ? 'some sun mid-year' : 'some sun at year end'}</span>`).join('');
  const levels = [];
  for (let f = N; f >= 1; f--) {
    const r = S.floors[String(f)], hh = sunHours([r[mo]]);
    levels.push(`<tr class="${String(f) === site.floor ? 'on' : ''}" data-st-floor="${f}"><th>${f === N ? 'Top' : f === 1 ? 'Lowest' : ''} ${f}</th><td class="bar">${timeline(r[mo], mi)}</td><td>${hh.am.toFixed(1)}h</td><td>${hh.pm.toFixed(1)}h</td></tr>`);
  }
  panel.innerHTML = `
    <h3>Stack ${esc(s.stack)} · Blk ${esc(s.block)}</h3>
    <p class="st-sub">Units #01-${esc(s.stack)} to #0${N}-${esc(s.stack)}${s.type === '5P1' && s.stack === '01' ? ' (5P1 from #03)' : ''}</p>
    <dl class="st-kv"><dt>Unit type</dt><dd>${esc(s.type)}${t.name ? ' · ' + esc(t.name) : ''}${t.areaSqft ? ' · ' + esc(Number(t.areaSqft).toLocaleString('en-SG')) + ' sq ft' : ''}</dd>
      <dt>Outer walls face</dt><dd><div class="st-dir">${dir}</div></dd></dl>
    <p class="fp-gh" style="margin-top:14px">Sun on each floor in ${MONTHS[mo]}</p>
    <div class="st-axis" style="margin-left:52px;margin-right:78px"><span>7am</span><span>10am</span><span>1pm</span><span>4pm</span><span>7pm</span></div>
    <table class="st-bylevel" aria-label="Direct sun on the outer walls of stack ${esc(s.stack)} on each storey through the day"><thead class="sr-only"><tr><th>Storey</th><th>Day</th><th>Morning</th><th>Afternoon</th></tr></thead><tbody>${levels.join('')}</tbody></table>
    <div class="st-key"><span><i style="background:#2f7fd0"></i>morning sun (east)</span><span><i style="background:#e88c10"></i>afternoon sun (west)</span><span><i style="background:#e6e9ee"></i>shade</span><span>black line = time chosen</span></div>
    <p class="fp-gh" style="margin-top:16px">Storey ${esc(site.floor)} through the year <span class="st-sub" style="font-weight:400">(tap a floor above to change)</span></p>
    <canvas class="st-heat" id="st-heat" role="img" aria-label="Direct sun on the outer walls of stack ${esc(s.stack)}, storey ${esc(site.floor)}, by month and time of day"></canvas>
    <p class="st-sum">At ${fl}, on an average day the sun reaches this stack's outer walls for about <b>${h.am.toFixed(1)} h in the morning</b> and <b>${h.pm.toFixed(1)} h in the afternoon</b> (after 1 pm).</p>
    <div class="nl-cta" style="margin-top:12px"><a class="btn btn-ghost btn-sm" href="#floor-plans" data-st-unit="${esc(s.type)}">See the ${esc(s.type)} layout in 3D</a>
      <a class="btn btn-wa btn-sm" target="_blank" rel="noopener" data-track="whatsapp_click" data-where="site" href="https://wa.me/${D.agent.whatsapp}?text=${encodeURIComponent(`Hi ${D.agent.name.split(' ')[0]}, I am interested in ${D.name}, stack ${s.stack} (Blk ${s.block}, type ${s.type}). Could you share availability and prices?`)}">Ask about stack ${esc(s.stack)}</a></div>
    <p class="fp-gh" style="margin-top:16px">Blk ${esc(s.block)} at a glance (${fl}, whole year)</p>
    <table class="st-table"><thead><tr><th>Stack</th><th>Type</th><th>Faces</th><th class="n">AM h</th><th class="n">PM h</th></tr></thead><tbody>
    ${blk.stacks.map(id => { const x = D2.stacks.find(q => q.stack === id), y = site.sun.stacks[id], hh = sunHours(y.floors[site.floor]);
      return `<tr class="${id === s.stack ? 'on' : ''}" data-st-pick="${id}" style="cursor:pointer"><td>${id}</td><td>${esc(x.type)}</td><td>${esc(facing(y.faces).slice(0, 2).join(', '))}</td><td class="n">${hh.am.toFixed(1)}</td><td class="n">${hh.pm.toFixed(1)}</td></tr>`; }).join('')}
    </tbody></table>`;
  drawHeat($('#st-heat'), rows);
}
function blockButtons() {
  const box = $('#st-blocks'); if (!box) return;
  box.innerHTML = site.data.blocks.map(b => `<button type="button" data-st-block="${b.block}" aria-pressed="false">Blk ${b.block}</button>`).join('');
}
function setTimeUI() {
  if (!site.v) return;
  const m = +$('#st-month').value, t = +$('#st-time').value;
  const sp = site.v.setSun(m, t);
  $('#st-time-l').textContent = clock(t);
  const cw = COMPASS_WORD[COMPASS[Math.round(sp.az / 45) % 8]];
  $('#st-sunpos').innerHTML = sp.alt > 0 ? `<b class="${t < 780 ? 'am' : 'pm'}">${t < 780 ? 'Morning' : 'Afternoon'} sun from the ${cw}</b>, ${Math.round(sp.alt)}° above the horizon (${MONTHS[m]}). East-facing walls get the morning sun, west-facing walls the afternoon sun.` : 'Sun below the horizon';
  const sel = site.v.state.selected;
  if (sel && $('#st-panel .st-bylevel')) {
    const S = site.sun.stacks[sel];
    $$('#st-panel .st-bylevel tr[data-st-floor]').forEach(tr => { const f = tr.dataset.stFloor, hh = sunHours([S.floors[f][m]]);
      tr.querySelector('td.bar').innerHTML = timeline(S.floors[f][m], t); const tds = tr.querySelectorAll('td'); tds[1].textContent = hh.am.toFixed(1) + 'h'; tds[2].textContent = hh.pm.toFixed(1) + 'h'; });
    const gh = $('#st-panel .fp-gh'); if (gh) gh.textContent = `Sun on each floor in ${MONTHS[m]}`;
    drawHeat($('#st-heat'), S.floors[site.floor]);
  }
}
async function mountSiteModel() {
  if (site.v || !D.site) return;
  const stage = $('#st-stage');
  try {
    const [{ mountSite }, data, sun] = await Promise.all([
      import(new URL(`../site-viewer/site.js?v=${D.build}`, import.meta.url).href),
      fetch(D.site.base + 'site.json').then(r => r.json()), fetch(D.site.base + 'sun.json').then(r => r.json())]);
    site.data = data; site.sun = sun;
    const now = new Date(); $('#st-month').innerHTML = MONTHS.map((m, i) => `<option value="${i}"${i === now.getMonth() ? ' selected' : ''}>${m}</option>`).join('');
    stage.innerHTML = '';
    site.v = await mountSite(stage, data, { base: D.site.base, month: now.getMonth(), minutes: +$('#st-time').value,
      onSelect(s, fromUser) {
        $$('[data-st-block]').forEach(b => b.setAttribute('aria-pressed', String(!!s && b.dataset.stBlock === s.block)));
        if (s) { stackPanel(s); if (fromUser) track('site_stack_selected', { stack: s.stack, unit: s.type }); }
      } });
    window.__nlSite = site.v;
    blockButtons(); setTimeUI();
    track('site_model_opened');
  } catch (err) {
    stage.innerHTML = `<div class="fp-plan-missing"><div><p>${!window.WebGLRenderingContext ? 'Your browser cannot show 3D models.' : 'The 3D site model could not be loaded.'} The site plan is shown further down.</p></div></div>`;
  }
}
if (D.site && $('#st-stage')) {
  if ('IntersectionObserver' in window) {
    const io2 = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io2.disconnect(); mountSiteModel(); } }, { rootMargin: '300px 0px' });
    io2.observe($('#st-stage'));
  } else mountSiteModel();
  $('#st-month').innerHTML = MONTHS.map((m, i) => `<option value="${i}">${m}</option>`).join('');
  $('#st-month').addEventListener('change', setTimeUI);
  $('#st-time').addEventListener('input', () => { setTimeUI(); });
  $('#st-play').addEventListener('click', e => {
    const b = e.currentTarget;
    if (site.timer) { clearInterval(site.timer); site.timer = 0; b.setAttribute('aria-pressed', 'false'); b.textContent = 'Play the day'; return; }
    b.setAttribute('aria-pressed', 'true'); b.textContent = 'Pause';
    const r = $('#st-time'); if (+r.value >= 1140) r.value = 420;
    site.timer = setInterval(() => { r.value = Math.min(1140, +r.value + 15); setTimeUI(); if (+r.value >= 1140) b.click(); }, 160);
  });
  document.addEventListener('click', e => {
    const bb = e.target.closest('[data-st-block]');
    const cb = e.target.closest('[data-st-colour]');
    if (cb && site.v) { const mode = cb.dataset.stColour; site.v.setColourMode(mode, site.sun);
      $$('[data-st-colour]').forEach(x => x.setAttribute('aria-pressed', String(x === cb)));
      $('#st-legend-type').hidden = mode === 'sun'; $('#st-legend-sun').hidden = mode !== 'sun'; track('site_colour_mode', { mode }); return; }
    const nv = e.target.closest('[data-st-nav]');
    if (nv && site.v) { const a = nv.dataset.stNav; if (a === 'in') site.v.zoom(0.7); else if (a === 'out') site.v.zoom(1.4); else if (a === 'left') site.v.turn(-45); else if (a === 'right') site.v.turn(45); else if (a === 'top') site.v.topView(); else site.v.home(); return; }
    const pickStack = id => { site.v.select(id); site.v.focusStack(id); const s = site.data.stacks.find(q => q.stack === id); track('site_stack_selected', { stack: id, unit: s && s.type }); };
    if (bb && site.v) pickStack(site.data.blocks.find(b => b.block === bb.dataset.stBlock).stacks[0]);
    const pk = e.target.closest('[data-st-pick]'); if (pk && site.v) pickStack(pk.dataset.stPick);
    const fb = e.target.closest('[data-st-floor]'); if (fb && site.v) { site.floor = fb.dataset.stFloor; stackPanel(site.data.stacks.find(s => s.stack === site.v.state.selected)); }
    const su = e.target.closest('[data-st-unit]'); if (su) selectUnit(su.dataset.stUnit, true);
  });
}

/* ---------- intro video: plays (muted) only while on screen ---------- */
const vid = $('#nl-video');
if (vid && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { if (vid.preload === 'none') vid.preload = 'auto'; vid.play().catch(() => {}); track('intro_video_viewed'); }
    else vid.pause();
  }), { threshold: 0.5 }).observe(vid);
}

/* ---------- start ---------- */
const first = new URLSearchParams(location.search).get('unit') || ((D.types.find(t => t.model) || D.types[0] || {}).code);
if (first && unitByCode(first)) selectUnit(first, false);
refreshWa();
window.__nl = { state, track, selectUnit };
