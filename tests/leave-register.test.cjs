const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const src = require("fs").readFileSync("src/lib/leave-register.ts", "utf8");
const api = {};
new Function(
  "exports",
  "require",
  ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText,
)(api, require);
const { canManageLeave, days, endFor, saveLeave } = api;
const actor = { id: "a", role: "Document Controller", name: "A" };
const p = { name: "Employee", status: "Working", id: "p", other: 35 };
const data = {
  leaveType: "Annual",
  start: "2026-08-01",
  end: "2026-08-03",
  remarks: "Test",
};
const save = (
  p1 = p,
  values = data,
  prev = undefined,
  user = actor,
  key = "entry",
) =>
  saveLeave(
    p1,
    key,
    user,
    values,
    prev,
    prev ? "second" : "first",
    prev ? 201 : 101,
    new Date(2026, 7, 2),
  );
test("three authorized roles, everyone else rejected", () => {
  for (const role of ["Admin", "Project Coordinator", "Document Controller"])
    assert.ok(canManageLeave(role));
  for (const role of ["Assistant Document Controller", "Manager", undefined])
    assert.throws(() => save(p, data, undefined, { ...actor, role }));
});
test("duration and inverse include start and leap day", () => {
  assert.equal(days(data.start, data.start), 1);
  assert.equal(endFor("2028-02-28", 3), "2028-03-01");
  assert.equal(days("2028-02-28", "2028-03-01"), 3);
  assert.throws(() => save(p, { ...data, end: "2026-07-31" }));
  assert.throws(() => save(p, { ...data, start: "2026-02-29" }));
});
test("current leave updates profile once and preserves unrelated fields", () => {
  const next = save();
  assert.equal(next.status, "On Leave");
  assert.equal(next.other, 35);
  assert.equal(next.leaveHistory.entry.register.enteredBy, "a");
  assert.throws(() => save(next));
  assert.throws(() => save(next, data, undefined, actor, "next"));
});
test("future and historical entries do not put current worker on leave", () => {
  const future = save(p, { ...data, start: "2026-08-03" });
  assert.equal(future.status, "Working");
  assert.equal(future.leaveHistory.entry.leaveEndDate, undefined);
  const past = save(p, { ...data, end: "2026-08-01" });
  assert.equal(past.status, "Working");
  assert.ok(past.leaveHistory.entry.leaveEndDate);
});
test("correction updates same ID, restores current status, retains prior values and rejects stale edits", () => {
  const first = save(),
    old = first.leaveHistory.entry;
  const second = save(first, { ...data, start: "2026-08-03" }, old, {
    ...actor,
    name: "B",
    id: "b",
    role: "Admin",
  });
  assert.equal(second.status, "Working");
  assert.equal(Object.keys(second.leaveHistory).length, 1);
  const m = second.leaveHistory.entry.register;
  assert.equal(m.enteredBy, "a");
  assert.equal(m.updatedName, "B");
  assert.equal(m.updatedAt, 201);
  assert.equal(m.events.first.values.start, data.start);
  assert.equal(m.events.second.by, "b");
  assert.throws(() => save(second, data, old));
});
test("existing legacy leave blocks overlaps, cancelled leave does not", () => {
  const prev = save().leaveHistory.entry;
  const other = { ...p, leaveHistory: { prev } };
  assert.throws(() => save(other));
  prev.status = "Cancelled";
  assert.ok(save(other).leaveHistory.prev);
});
test("alerts follow calendar days, including day 30 across months", () => {
  const status = (start, end) =>
    api.leaveTiming(
      { leaveStartDate: start, plannedEndDate: end },
      "2026-12-15",
    );
  assert.equal(status("2026-12-16", "2026-12-20").kind, "upcoming");
  assert.equal(status("2027-01-14", "2027-01-15").kind, "upcoming");
  assert.equal(status("2027-01-15", "2027-01-17").kind, "later");
  assert.equal(status("2026-12-15", "2026-12-17").label, "Starts today");
  assert.equal(status("2026-12-11", "2026-12-15").label, "Ends today");
  assert.equal(status("2026-12-11", "2026-12-14").label, "1d overdue");
});
test("drafts, cancelled, ended and returned leaves are excluded", () => {
  const old = { leaveStartDate: "2026-12-01", plannedEndDate: "2026-12-04" };
  for (const extra of [
    { status: "Cancelled" },
    { rejoinedDate: "2026-12-05" },
    { leaveEndDate: "2026-12-04" },
  ])
    assert.equal(
      api.leaveTiming({ ...old, ...extra }, "2026-12-06").kind,
      "closed",
    );
  assert.equal(api.leaveTiming(undefined, "2026-12-06").kind, "draft");
});
test("a past register import still needs a return date", () => {
  const historical = save(p, { ...data, end: "2026-08-01" }).leaveHistory.entry;
  assert.equal(api.leaveTiming(historical, "2026-08-02").kind, "overdue");
});
