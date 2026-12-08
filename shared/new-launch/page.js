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
const state = { unit: null, view: 'plan', viewer: null, intent: 'showflat' };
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
        <button class="fp-tab" role="tab" data-view="plan" aria-selected="${state.view === 'plan'}">Official plan</button>
        <button class="fp-tab" role="tab" data-view="3d" aria-selected="${state.view === '3d'}">3D model${t.modelStatus === 'draft' ? ' (draft)' : ''}</button></div>` : ''}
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
        <button class="fp-tool" type="button" data-cam="iso" aria-pressed="true">Dollhouse</button>
        <button class="fp-tool" type="button" data-cam="top" aria-pressed="false">Top-down</button>
        <button class="fp-tool" type="button" data-act="reset">Reset</button>
        <button class="fp-tool" type="button" data-act="furn" aria-pressed="true">Furnished</button>
        <button class="fp-tool" type="button" data-act="walls" aria-pressed="false">Full-height walls</button>
        <button class="fp-tool" type="button" data-act="fs">Full screen</button>
      </div>
      <div class="fp-stage fpv-stage" id="fp-stage"><div class="fp-loading">Loading the 3D model…</div></div>
      <p class="fp-room" id="fp-room" aria-live="polite"></p>
      <p class="fp-hint">Drag to turn, pinch or scroll to zoom, two fingers (or right-drag) to move. Tap a room to select it.</p>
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
      onRoomSelect(room) {
        const el = $('#fp-room'); if (!el) return;
        if (!room) { el.textContent = ''; return; }
        el.textContent = room.name + (room.statedAreaSqm ? ` · ${room.statedAreaSqm} sq m (as stated on plan)` : '') + (room.approx ? ' · shape approximate' : '');
      },
    });
    window.__nlViewer = state.viewer;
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
  if (b.dataset.cam) { v.setMode(b.dataset.cam); $$('[data-cam]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }
  if (b.dataset.act === 'reset') { v.reset(); $$('[data-cam]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.cam === 'iso'))); }
  if (b.dataset.act === 'furn') { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); v.setFurnished(on); }
  if (b.dataset.act === 'walls') { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); v.setWalls(on ? 'full' : 'low'); }
  if (b.dataset.act === 'fs') {
    const w = $('#fp-stage-wrap');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (w.requestFullscreen) w.requestFullscreen().catch(() => {});
    else if (w.webkitRequestFullscreen) w.webkitRequestFullscreen();
  }
});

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

/* ---------- start ---------- */
const first = new URLSearchParams(location.search).get('unit') || ((D.types.find(t => t.model) || D.types[0] || {}).code);
if (first && unitByCode(first)) selectUnit(first, false);
refreshWa();
window.__nl = { state, track, selectUnit };
