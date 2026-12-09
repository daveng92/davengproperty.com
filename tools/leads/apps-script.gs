/**
 * Wynwood Grand enquiries -> Google Sheet + instant WhatsApp alert + email alert.
 *
 * Setup (once, about 5 minutes):
 *  1. Open the sheet "Wynwood Grand – Enquiries" in Google Drive.
 *  2. Extensions > Apps Script. Delete what is there and paste this whole file. Save.
 *  3. Deploy > New deployment > type "Web app".
 *       Execute as: Me.   Who has access: Anyone.
 *     Approve the permissions (it edits this sheet, sends email as you and calls the WhatsApp alert service).
 *  4. Copy the Web app URL (ends in /exec) and send it to Claude.
 *  5. WhatsApp alerts (CallMeBot, free for personal use):
 *       a. On your phone, add the CallMeBot WhatsApp number shown at
 *          https://www.callmebot.com/blog/free-api-whatsapp-messages/ to your contacts.
 *       b. Send it this exact WhatsApp message:  I allow callmebot to send me messages
 *       c. It replies with your API key.
 *       d. Reload the sheet. In the new "Enquiries" menu choose "Set up WhatsApp alerts…" and paste the key.
 *          It sends a test WhatsApp straight away.
 *     The key is kept in this script's private settings, never in the website or in this file.
 *
 * Each enquiry adds a row to the "Leads" tab, then sends the WhatsApp alert and the email alert.
 * The page sends only what the visitor typed plus the page address and campaign tags.
 */
const ALERT_TO = 'davengproperty@hotmail.com';   // email alerts (add more, comma separated)
const WA_TO = '+6583705070';                     // your WhatsApp number for alerts
const SHEET = 'Leads';
const MAX_LEN = 2000;

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.website) return out({ ok: true });                                                   // spam trap
    if (!d.name || !d.phone) return out({ ok: false, error: 'missing name or phone' });
    const clean = v => String(v == null ? '' : v).slice(0, MAX_LEN);
    const cell = v => clean(v).replace(/^[=+\-@]/, "'$&");                                      // no formulas from the web
    const sh = SpreadsheetApp.getActive().getSheetByName(SHEET);
    const when = Utilities.formatDate(new Date(), 'Asia/Singapore', 'yyyy-MM-dd HH:mm');
    sh.appendRow([when, cell(d.name), cell(d.phone), cell(d.email), cell(d.request), cell(d.unit), cell(d.message),
                  cell(d.consent), cell(d.page), cell(d.source), 'New', '', '']);
    const wa = 'https://wa.me/' + String(d.phone).replace(/[^\d]/g, '').replace(/^(?=[89]\d{7}$)/, '65');
    const project = clean(d.project) || 'Wynwood Grand';
    // 1. WhatsApp alert (skipped quietly until the key is set up)
    try {
      sendWhatsApp_(`*New ${project} enquiry*\n${clean(d.name)} · ${clean(d.phone)}${d.email ? ' · ' + clean(d.email) : ''}\n` +
                    `Wants: ${clean(d.request)}${d.unit ? ' (' + clean(d.unit) + ')' : ''}\n` +
                    (d.message ? `Message: ${clean(d.message).slice(0, 300)}\n` : '') +
                    `Source: ${clean(d.source)}\nReply: ${wa}`);
    } catch (err) { console.warn('WhatsApp alert failed: ' + err); }
    // 2. email alert
    const h = v => clean(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    MailApp.sendEmail({
      to: ALERT_TO,
      subject: `New ${project} enquiry: ${clean(d.name).slice(0, 80)} (${clean(d.request).slice(0, 60)}${d.unit ? ', ' + clean(d.unit) : ''})`,
      htmlBody: `<p><b>${h(d.name)}</b> · ${h(d.phone)} · ${h(d.email) || 'no email'}</p>
                 <p>Wants: ${h(d.request)}<br>Unit type: ${h(d.unit) || 'not sure'}<br>Message: ${h(d.message) || '-'}</p>
                 <p>Source: ${h(d.source)}<br>Received: ${when} (SGT)</p>
                 <p><a href="${wa}">WhatsApp them</a> · <a href="${SpreadsheetApp.getActive().getUrl()}">Open the enquiries sheet</a></p>`,
    });
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function sendWhatsApp_(text) {
  const key = PropertiesService.getScriptProperties().getProperty('CALLMEBOT_APIKEY');
  if (!key) return false;
  const url = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(WA_TO) +
              '&text=' + encodeURIComponent(text.slice(0, 900)) + '&apikey=' + encodeURIComponent(key);
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('CallMeBot ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return true;
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Enquiries')
    .addItem('Set up WhatsApp alerts…', 'setupWhatsApp')
    .addItem('Send a test enquiry', 'testAlert')
    .addToUi();
}

function setupWhatsApp() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('WhatsApp alerts', 'Paste the API key that CallMeBot sent you on WhatsApp:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const key = r.getResponseText().trim();
  if (!/^\d{4,12}$/.test(key)) { ui.alert('That does not look like a CallMeBot key (it is a number). Nothing was saved.'); return; }
  PropertiesService.getScriptProperties().setProperty('CALLMEBOT_APIKEY', key);
  try { sendWhatsApp_('Wynwood Grand enquiry alerts are switched on. You will get a WhatsApp like this for every new enquiry.'); ui.alert('Saved. A test WhatsApp is on its way to ' + WA_TO + '.'); }
  catch (err) { ui.alert('Saved, but the test WhatsApp failed: ' + err); }
}

function doGet() { return out({ ok: true, service: 'Wynwood Grand enquiries' }); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function testAlert() {
  doPost({ postData: { contents: JSON.stringify({ name: 'Test enquiry', phone: '+65 8000 0000', request: 'book a showflat appointment', unit: '4PS2', consent: 'yes', page: 'test', source: 'test', project: 'Wynwood Grand' }) } });
}

// Diagnostic: sends one WhatsApp and logs CallMeBot's reply (the key itself is never logged).
function checkWhatsApp() {
  const key = PropertiesService.getScriptProperties().getProperty('CALLMEBOT_APIKEY');
  console.log('key saved: ' + (key ? 'yes, ' + String(key).length + ' digits' : 'NO'));
  if (!key) return;
  const url = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(WA_TO) +
              '&text=' + encodeURIComponent('Wynwood Grand alert test') + '&apikey=' + encodeURIComponent(key);
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  console.log('CallMeBot HTTP ' + r.getResponseCode() + ': ' + r.getContentText().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(String(key), '[key]').slice(0, 500));
}
