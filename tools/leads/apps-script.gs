/**
 * Wynwood Grand enquiries -> Google Sheet + instant email alert.
 *
 * Setup (once, about 3 minutes):
 *  1. Open the sheet "Wynwood Grand – Enquiries" in Google Drive.
 *  2. Extensions > Apps Script. Delete what is there and paste this whole file. Save.
 *  3. Deploy > New deployment > type "Web app".
 *       Execute as: Me.   Who has access: Anyone.
 *     Approve the permissions (it needs to edit this sheet and send email as you).
 *  4. Copy the Web app URL (ends in /exec) and send it to Claude, or paste it into
 *     shared/agent.json -> leadForm.sheetEndpoint, then rebuild the page.
 *  5. Optional: run testAlert() once from the editor to see a test row and email.
 *
 * Each enquiry adds a row to the "Leads" tab and emails ALERT_TO straight away.
 * The page sends only what the visitor typed plus the page address and campaign tags.
 */
const ALERT_TO = 'davengproperty@hotmail.com';   // where new-enquiry alerts go (add more, comma separated)
const SHEET = 'Leads';
const MAX_LEN = 2000;

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const clean = v => String(v == null ? '' : v).replace(/^[=+\-@]/, "'$&").slice(0, MAX_LEN); // no formulas from the web
    if (!d.name || !d.phone) return out({ ok: false, error: 'missing name or phone' });
    if (d.website) return out({ ok: true });                                                   // spam trap
    const sh = SpreadsheetApp.getActive().getSheetByName(SHEET);
    const when = Utilities.formatDate(new Date(), 'Asia/Singapore', 'yyyy-MM-dd HH:mm');
    sh.appendRow([when, clean(d.name), clean(d.phone), clean(d.email), clean(d.request), clean(d.unit), clean(d.message),
                  clean(d.consent), clean(d.page), clean(d.source), 'New', '', '']);
    const wa = 'https://wa.me/' + String(d.phone).replace(/[^\d]/g, '').replace(/^(?=[89]\d{7}$)/, '65');
    MailApp.sendEmail({
      to: ALERT_TO,
      subject: `New ${clean(d.project) || 'Wynwood Grand'} enquiry: ${clean(d.name)} (${clean(d.request)}${d.unit ? ', ' + clean(d.unit) : ''})`,
      htmlBody: `<p><b>${clean(d.name)}</b> · ${clean(d.phone)} · ${clean(d.email) || 'no email'}</p>
                 <p>Wants: ${clean(d.request)}<br>Unit type: ${clean(d.unit) || 'not sure'}<br>Message: ${clean(d.message) || '-'}</p>
                 <p>Source: ${clean(d.source)}<br>Received: ${when} (SGT)</p>
                 <p><a href="${wa}">WhatsApp them</a> · <a href="${SpreadsheetApp.getActive().getUrl()}">Open the enquiries sheet</a></p>`,
    });
    return out({ ok: true });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return out({ ok: true, service: 'Wynwood Grand enquiries' }); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function testAlert() {
  doPost({ postData: { contents: JSON.stringify({ name: 'Test enquiry', phone: '+65 8000 0000', request: 'book a showflat appointment', unit: '4PS2', consent: 'yes', page: 'test', source: 'test', project: 'Wynwood Grand' }) } });
}
