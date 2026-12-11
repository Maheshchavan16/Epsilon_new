/**
 * Epsilon Clubs lead receiver.
 * Adds every website lead to this Google Sheet and emails the team.
 *
 * Setup (5 minutes):
 * 1. Create a Google Sheet called "Epsilon Leads". Open Extensions > Apps Script.
 * 2. Paste this whole file, replace the SECRET and TEAM_EMAILS below.
 * 3. Deploy > New deployment > type "Web app".
 *      Execute as: Me        Who has access: Anyone
 * 4. Copy the Web app URL. Put it in EPSILON_LEAD_WEBHOOK_URL on the server.
 *    Put the same SECRET in EPSILON_LEAD_WEBHOOK_SECRET.
 */
const SECRET = 'CHANGE_ME_TO_A_LONG_RANDOM_TEXT';
const TEAM_EMAILS = 'hello@epsilonclubs.com'; // comma separate for more than one
const SHEET_NAME = 'Leads';
const HEADERS = [
  'Received (IST)', 'Lead ID', 'Name', 'City', 'Phone', 'Email', 'Age group',
  'Campaign', 'Source', 'Medium', 'Content', 'Term', 'Landing page', 'Form page', 'Referrer', 'fbclid', 'Status', 'Notes'
];

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.secret !== SECRET) return json({ ok: false, error: 'forbidden' });
    const lead = data.lead;

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      sheet.setFrozenRows(1);
      sheet.getRange('E:E').setNumberFormat('@'); // keep +91... as text
    }

    // Do not add the same lead twice if the server retries.
    const ids = sheet.getRange(2, 2, Math.max(sheet.getLastRow() - 1, 1), 1).getValues().flat();
    if (ids.indexOf(lead.id) === -1) {
      sheet.appendRow([
        Utilities.formatDate(new Date(lead.created_at), 'Asia/Kolkata', 'dd MMM yyyy HH:mm'),
        lead.id, lead.name, lead.city, lead.phone, lead.email, lead.age_group,
        lead.utm_campaign || '', lead.utm_source || '', lead.utm_medium || '', lead.utm_content || '', lead.utm_term || '',
        lead.landing_page || '', lead.page || '', lead.referrer || '', lead.fbclid || '', 'New', ''
      ]);
      const body =
        'New website lead\n\n' +
        'Name: ' + lead.name + '\nCity: ' + lead.city + '\nPhone: ' + lead.phone + '\nEmail: ' + lead.email + '\n' +
        'Age group: ' + (lead.age_group || '-') + '\n\n' +
        'Campaign: ' + (lead.utm_campaign || 'direct / organic') + '\nSource: ' + (lead.utm_source || '-') + '\n' +
        'Form on: ' + (lead.page || '-') + '\n\nWhatsApp: https://wa.me/' + String(lead.phone).replace(/\D/g, '');
      MailApp.sendEmail(TEAM_EMAILS, 'New Epsilon lead: ' + lead.name + ' (' + lead.city + ')', body);
    }
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
