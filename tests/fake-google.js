// Runs apps-script/Code.gs in Node against small stand-ins for Google's services.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

module.exports = function load({ mailFails = false } = {}) {
  const rows = [], mail = [], props = {}, cache = {};
  const store = (v) => (typeof v === "string" && v.startsWith("'") ? v.slice(1) : v);
  const sheet = {
    appendRow: (row) => rows.push(row.map(store)),
    setFrozenRows() {},
    getLastRow: () => rows.length,
    getDataRange: () => ({ getValues: () => rows.map((r) => [...r]) }),
    getRange: (r, c) => ({ setValue: (v) => { rows[r - 1][c - 1] = store(v); } }),
  };
  const book = { getSheets: () => [sheet], getId: () => "sheet-id", getUrl: () => "sheet-url" };
  const context = {
    console: { log() {}, error() {} },
    SpreadsheetApp: { create: () => book, openById: () => book, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => crypto.randomUUID(), sleep() {} },
    MailApp: { sendEmail: (...args) => { if (mailFails && args.length === 1) throw new Error("quota"); mail.push(args[0]); } },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
  };
  const source = fs.readFileSync(path.join(__dirname, "../apps-script/Code.gs"), "utf8")
    .replace("= 'manager@example.com';", "= 'boss@example.com';");
  vm.runInNewContext(source, context);
  context.setup();
  mail.length = 0;
  return { rows, mail, props, post: (body) => JSON.parse(context.doPost({ postData: { contents: typeof body === "string" ? body : JSON.stringify(body) } }).text) };
};
