/**
 * Complaint backend for Hampton Inn & Suites Salida.
 * Paste this into a Google Apps Script project (see README.md), then set the
 * address below THERE. Don't commit the real address to this public repository.
 */
const MANAGER_EMAIL = 'manager@example.com';

const COLUMNS = ['id', 'createdAt', 'status', 'category', 'staying', 'room', 'name',
  'email', 'phone', 'details', 'notes', 'notified'];
const STATUSES = ['New', 'In progress', 'Resolved'];
const LIMITS = { category: 60, room: 20, name: 100, email: 200, phone: 40, details: 4000 };
const MAX_PER_HOUR = 40;
const CALL_US = ' Please call the front desk at 719-539-7850.';

/** Run once from the editor. Creates the private sheet and prints the passcode. */
function setup() {
  if (MANAGER_EMAIL === 'manager@example.com') {
    throw new Error('Set MANAGER_EMAIL at the top of this file first.');
  }
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SHEET_ID')) {
    const book = SpreadsheetApp.create('Guest complaints - Hampton Inn & Suites Salida');
    const sheet = book.getSheets()[0];
    sheet.appendRow(COLUMNS);
    sheet.setFrozenRows(1);
    props.setProperty('SHEET_ID', book.getId());
  }
  if (!props.getProperty('PASSCODE')) resetPasscode();
  console.log('Sheet: ' + SpreadsheetApp.openById(props.getProperty('SHEET_ID')).getUrl());
  console.log('Manager passcode: ' + props.getProperty('PASSCODE'));
  MailApp.sendEmail(MANAGER_EMAIL, 'Complaint alerts are set up',
    'New guest complaints from the hotel website will arrive at this address.');
}

/** Run from the editor to replace the passcode, for example when a manager leaves. */
function resetPasscode() {
  const passcode = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  PropertiesService.getScriptProperties().setProperty('PASSCODE', passcode);
  console.log('New manager passcode: ' + passcode);
}

function doPost(e) {
  let result;
  try {
    const request = JSON.parse(e.postData.contents);
    if (request.action === 'submit') {
      result = submit_(request);
    } else {
      requirePasscode_(request.passcode);
      if (request.action === 'list') result = { complaints: readAll_().reverse() };
      else if (request.action === 'update') result = update_(request);
      else throw userError_('Unknown action.');
    }
    result.ok = true;
  } catch (error) {
    if (!error.forUser) console.error(error);
    result = {
      ok: false,
      code: error.code,
      error: error.forUser ? error.message : 'Something went wrong on our side.' + CALL_US,
    };
  }
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function submit_(request) {
  const input = request.complaint || {};
  if (input.hp_check) throw userError_("We couldn't accept this message." + CALL_US);

  const complaint = { staying: input.staying === 'yes' ? 'yes' : 'no', status: 'New', notes: '', notified: 'no' };
  Object.keys(LIMITS).forEach(function (field) {
    complaint[field] = String(input[field] || '').trim().slice(0, LIMITS[field]);
  });
  if (!complaint.category || !complaint.details) throw userError_('Please say what went wrong.');
  if (complaint.email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(complaint.email)) {
    throw userError_('Please check the email address.');
  }

  const cache = CacheService.getScriptCache();
  const retryKey = 'sent-' + String(request.submissionId || Utilities.getUuid()).slice(0, 64);
  const row = withLock_(function () {
    const earlier = cache.get(retryKey);
    if (earlier) {
      complaint.id = earlier;
      return null;
    }
    const hourKey = 'count-' + Math.floor(Date.now() / 3600000);
    const count = Number(cache.get(hourKey) || 0);
    if (count >= MAX_PER_HOUR) throw userError_("We're getting too many messages right now." + CALL_US);

    complaint.id = 'S-' + Utilities.getUuid().slice(0, 8).toUpperCase();
    complaint.createdAt = new Date().toISOString();
    const sheet = sheet_();
    sheet.appendRow(COLUMNS.map(function (column) { return asText_(complaint[column]); }));
    SpreadsheetApp.flush();
    cache.put(hourKey, String(count + 1), 3600);
    cache.put(retryKey, complaint.id, 21600);
    return sheet.getLastRow();
  });

  // The complaint is already saved, so a mail failure must not look like a lost message.
  if (row) {
    try {
      notify_(complaint);
      sheet_().getRange(row, COLUMNS.indexOf('notified') + 1).setValue('yes');
    } catch (error) {
      console.error(error);
    }
  }
  return { id: complaint.id };
}

function notify_(complaint) {
  const here = complaint.staying === 'yes';
  const message = {
    to: MANAGER_EMAIL,
    name: 'Salida guest complaints',
    subject: (here ? '[GUEST IS HERE NOW] ' : '') + 'Complaint: ' + complaint.category +
      (complaint.room ? ', room ' + complaint.room.replace(/\s+/g, ' ') : ''),
    body: [
      complaint.details,
      '',
      'Category: ' + complaint.category,
      'Still at the hotel: ' + (here ? 'Yes' : 'No'),
      'Room: ' + (complaint.room || 'Not given'),
      'Name: ' + (complaint.name || 'Not given'),
      'Email: ' + (complaint.email || 'Not given'),
      'Phone: ' + (complaint.phone || 'Not given'),
      'Reference: ' + complaint.id,
      '',
      complaint.email ? 'Reply to this email to answer the guest.' : 'The guest left no email, so replies to this message will not reach them.',
    ].join('\n'),
  };
  if (complaint.email) message.replyTo = complaint.email;
  MailApp.sendEmail(message);
}

function update_(request) {
  if (STATUSES.indexOf(request.status) === -1) throw userError_('Unknown status.');
  return withLock_(function () {
    const index = readAll_().findIndex(function (complaint) { return complaint.id === request.id; });
    if (index === -1) throw userError_('That complaint is no longer in the sheet.');
    const sheet = sheet_();
    const row = index + 2;
    sheet.getRange(row, COLUMNS.indexOf('status') + 1).setValue(request.status);
    sheet.getRange(row, COLUMNS.indexOf('notes') + 1)
      .setValue(asText_(String(request.notes || '').slice(0, 4000)));
    return {};
  });
}

function readAll_() {
  return sheet_().getDataRange().getValues().slice(1).map(function (row) {
    const complaint = {};
    COLUMNS.forEach(function (column, i) { complaint[column] = String(row[i]); });
    return complaint;
  });
}

function requirePasscode_(passcode) {
  const expected = PropertiesService.getScriptProperties().getProperty('PASSCODE');
  if (!expected || passcode !== expected) {
    Utilities.sleep(1000);
    throw userError_("That passcode isn't right.", 'passcode');
  }
}

function sheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return SpreadsheetApp.openById(id).getSheets()[0];
}

function withLock_(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return work();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/** A leading apostrophe makes Sheets store text as typed, never as a formula. */
function asText_(value) {
  return value ? "'" + value : '';
}

function userError_(message, code) {
  const error = new Error(message);
  error.forUser = true;
  error.code = code;
  return error;
}
