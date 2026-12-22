const test = require("node:test");
const assert = require("node:assert");
const load = require("./fake-google");

const complaint = { category: "Noise", staying: "yes", details: "Loud hallway", room: "0118", name: "Pat", email: "pat@example.com", phone: "+1 719 555 0142" };
const submit = (changes = {}, submissionId) => ({ action: "submit", submissionId, complaint: { ...complaint, ...changes } });

test("saves a complaint and emails only the manager", () => {
  const app = load();
  const reply = app.post(submit());
  assert.equal(reply.ok, true);
  assert.equal(app.rows.length, 2);
  assert.equal(app.mail.length, 1);
  assert.equal(app.mail[0].to, "boss@example.com");
  assert.equal(app.mail[0].replyTo, "pat@example.com");
  assert.match(app.mail[0].subject, /GUEST IS HERE NOW/);
  const [saved] = app.post({ action: "list", passcode: app.props.PASSCODE }).complaints;
  assert.equal(saved.id, reply.id);
  assert.equal(saved.room, "0118");
  assert.equal(saved.notified, "yes");
});

test("a retry is not saved or emailed twice", () => {
  const app = load();
  assert.equal(app.post(submit({}, "same")).id, app.post(submit({}, "same")).id);
  assert.equal(app.rows.length, 2);
  assert.equal(app.mail.length, 1);
});

test("a failed email still keeps the complaint and marks it", () => {
  const app = load({ mailFails: true });
  assert.equal(app.post(submit()).ok, true);
  assert.equal(app.post({ action: "list", passcode: app.props.PASSCODE }).complaints[0].notified, "no");
});

test("rejects bad input", () => {
  const app = load();
  for (const bad of [{ details: " " }, { category: "" }, { email: "a@b.com,c@d.com" }, { hp_check: "x" }]) {
    assert.equal(app.post(submit(bad)).ok, false);
  }
  assert.equal(app.post("not json").ok, false);
  assert.equal(app.rows.length, 1);
});

test("limits floods", () => {
  const app = load();
  for (let i = 0; i < 40; i++) assert.equal(app.post(submit()).ok, true);
  assert.equal(app.post(submit()).ok, false);
});

test("reading and updating need the passcode", () => {
  const app = load();
  const { id } = app.post(submit());
  for (const passcode of [undefined, "", "wrong"]) {
    const reply = app.post({ action: "list", passcode });
    assert.equal(reply.code, "passcode");
    assert.equal(reply.complaints, undefined);
    assert.equal(app.post({ action: "update", id, status: "Resolved", passcode }).ok, false);
  }
  const passcode = app.props.PASSCODE;
  assert.equal(app.post({ action: "update", id, status: "Resolved", notes: "=Fixed", passcode }).ok, true);
  assert.equal(app.post({ action: "update", id, status: "Nope", passcode }).ok, false);
  const [saved] = app.post({ action: "list", passcode }).complaints;
  assert.equal(saved.status, "Resolved");
  assert.equal(saved.notes, "=Fixed");
});
