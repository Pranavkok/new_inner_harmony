// Run once from the assessment leads spreadsheet's Apps Script editor.
function setupGuideDelivery() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName('Sheet1');
  if (!sheet || sheet.getRange('A1:F1').getDisplayValues()[0].join('|') !==
      'Timestamp|Name|Email|Phone|Archetype|PDF URL') {
    throw new Error('Open Apps Script from the assessment leads spreadsheet and check the Sheet1 headers.');
  }
  PropertiesService.getScriptProperties().setProperty('LEADS_ID', spreadsheet.getId());
  console.log('Guide delivery configured for ' + spreadsheet.getName());
}

const SITE = 'https://www.drgargee.com';
const GUIDES = ['The Achiever', 'The Explorer', 'The Harmonizer', 'The Nurturer', 'The Sage', 'The Visionary'];

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const name = String(data.name || '').trim();
    const email = String(data.email || '').trim();
    const phone = String(data.phone || '').trim();
    const names = data.archetypes || [data.archetype];
    if (!name || name.length > 150 || phone.length > 50 || email.length > 254 ||
        !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ||
        !Array.isArray(names) || !names.length || names.length > GUIDES.length ||
        names.some((n, i) => !GUIDES.includes(n) || names.indexOf(n) !== i)) {
      return result_('error');
    }

    // Only fetch files from the published library, regardless of submitted URLs.
    const guides = names.map(title => ({
      title,
      url: SITE + '/documents/archetype-guides/' + title.toLowerCase().replace(' ', '-') + '.pdf?v=2'
    }));
    const id = PropertiesService.getScriptProperties().getProperty('LEADS_ID');
    if (!id) throw new Error('Run setupGuideDelivery in the editor first.');
    const sheet = SpreadsheetApp.openById(id).getSheetByName('Sheet1');
    const fields = [name, email, phone].map(s => /^[=+@-]/.test(s) ? "'" + s : s);
    sheet.appendRow([new Date(), ...fields, names.join(', '), guides.map(g => g.url).join(', ')]);

    const attachments = [];
    let bytes = 0;
    for (const guide of guides) {
      try {
        const response = UrlFetchApp.fetch(guide.url, {muteHttpExceptions: true});
        if (response.getResponseCode() !== 200) continue;
        const blob = response.getBlob();
        if (blob.getContentType().split(';')[0] !== 'application/pdf') continue;
        const size = blob.getBytes().length;
        if (!size || bytes + size > 24000000) continue;
        attachments.push(blob.setName(guide.title + ' - Inner Guidance.pdf'));
        bytes += size;
      } catch (err) {
        console.warn('Using download link for ' + guide.title);
      }
    }

    const subject = (guides.length === 1 ? names[0] + ' Healing Guide' : 'Your Healing Guides') + ' | Inner Guidance';
    const copy = attachments.length === guides.length
      ? (guides.length === 1 ? 'Your guide is attached.' : 'Your guides are attached.')
      : 'Some attachments were unavailable. You can download every guide below.';
    const plain = ['Hello ' + name + ',', 'Thank you for completing the Inner Guidance assessment.', copy,
      ...guides.map(g => g.title + ' — ' + g.url), 'Dr. Gargee A. Gadgil', SITE].join('\n\n');
    const options = {name: 'Dr. Gargee A. Gadgil | Inner Guidance', attachments};
    let logo = SITE + '/images/apple-touch-icon.png';
    try {
      const image = UrlFetchApp.fetch(logo).getBlob();
      if (image.getContentType() === 'image/png') {
        options.inlineImages = {lotus: image};
        logo = 'cid:lotus';
      }
    } catch (err) {
      console.warn('Using hosted logo');
    }
    options.htmlBody = buildEmailHtml_(name, guides, copy, logo);
    GmailApp.sendEmail(email, subject, plain, options);
    return result_('success');
  } catch (error) {
    console.error(error.message);
    return result_('error');
  }
}

function result_(status) {
  return ContentService.createTextOutput(JSON.stringify({status, success: status === 'success'}))
    .setMimeType(ContentService.MimeType.JSON);
}

function buildEmailHtml_(name, guides, copy, logo) {
  const safeName = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const buttons = guides.map(g =>
    `<a href="${g.url}" style="display:inline-block;margin:4px 6px 4px 0;padding:12px 18px;background:#562f40;color:white;border-radius:24px;text-decoration:none">Download ${g.title} (PDF)</a>`
  ).join(' ');
  return `<div style="max-width:560px;margin:auto;padding:28px;background:#fffaf3;color:#512e3a;font:16px/1.6 Georgia,serif">
    <div style="text-align:center;letter-spacing:3px"><img width="76" height="76" src="${logo}" alt="Lotus and butterfly"><br>INNER GUIDANCE</div>
    <h2>Hello ${safeName},</h2>
    <p>Thank you for completing the Inner Guidance assessment. ${copy}</p>
    <p>${buttons}</p>
    <p>Warm regards,<br><strong>Dr. Gargee A. Gadgil</strong><br>Founder, <a href="${SITE}">Inner Guidance</a></p>
    <a href="mailto:drgargee.heals@gmail.com">drgargee.heals@gmail.com</a><br>
    <a href="https://www.instagram.com/drgargee.heals/">@drgargee.heals</a> ·
    <a href="https://wa.me/919152155022">9152155022 (WhatsApp / Call)</a>
  </div>`;
}
