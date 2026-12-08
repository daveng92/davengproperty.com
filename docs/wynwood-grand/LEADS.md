# Enquiries: Google Sheet with instant alert

**Sheet:** "Wynwood Grand – Enquiries" in Dave's Google Drive (daveng0707@gmail.com), tab `Leads`.
Columns: Received (SGT), Name, Mobile, Email, Wants, Unit type, Message, Consent given, Page, Source / campaign, Status, Follow-up notes, Next action date.

**How an enquiry gets there:** the page posts the form to a Google Apps Script web app (`tools/leads/apps-script.gs`), which adds a row and emails `davengproperty@hotmail.com` straight away, with a one-tap WhatsApp link to the buyer. A hidden spam trap drops bot submissions; cells starting with `=`, `+`, `-`, `@` are neutralised so nothing in a form can run as a formula.

**One-time setup (Dave, about 3 minutes):**
1. Open the sheet → Extensions → Apps Script → paste `tools/leads/apps-script.gs` → Save.
2. Deploy → New deployment → Web app → Execute as **Me**, access **Anyone** → approve.
3. Send the Web app URL (ends in `/exec`) to Claude, or put it in `shared/agent.json` → `leadForm.sheetEndpoint` and rebuild.
4. Run `testAlert()` once to see a test row and email.

Until step 3 is done, and whenever the sheet cannot be reached, the form falls back to the existing email service (formsubmit, same as davengproperty.com).

**Privacy (PDPA):** the form asks for consent naming Dave Ng and Huttons Asia Pte Ltd. Keep the sheet private (do not share it by link), and delete enquiries you no longer need for the purpose they were collected for.
