const test = require("node:test"),
  assert = require("node:assert/strict");
const t = require("targaryen");
const { rules } = require("../database.rules.json");
const now = 1800000000000;
const auth = { uid: "verified", token: { email_verified: true } };
const path = "/privateAgreements/p";
const data = {
  a: {
    version: 1,
    values: [
      "",
      "Demo",
      "ABC",
      "JMD",
      "Tech",
      "",
      "2026-01-01",
      "2027-01-01",
      "",
      "",
      "",
    ],
    uid: "verified",
    userId: "u",
    by: "Test",
    at: now,
  },
};
function db(role = "Admin", active = true) {
  return t.database(
    {
      rules: {
        ".read": rules[".read"],
        ".write": rules[".write"],
        privateAgreements: rules.privateAgreements,
        agreementAccess: rules.agreementAccess,
      },
    },
    {
      agreementAccess: { verified: { portalId: "u", role, active } },
      manpowerProfiles: { p: { name: "Demo" } },
    },
    now,
  );
}
for (const [name, actor, role, active] of [
  ["anonymous", null],
  ["unverified", { uid: "verified", token: { email_verified: false } }],
  ["unapproved", { uid: "different", token: { email_verified: true } }],
  ["inactive", auth, "Admin", false],
  ["other role", auth, "Supervisor"],
]) {
  test("denies " + name, () => {
    const client = db(role, active).as(actor);
    assert.equal(client.read("/privateAgreements").allowed, false);
    assert.equal(client.write(path, data, { now }).allowed, false);
  });
}
for (const role of ["Admin", "Project Coordinator", "Document Controller"]) {
  test(
    role + " read, create, edit, stale revision and grant protection",
    () => {
      const client = db(role).as(auth);
      assert.equal(client.read("/privateAgreements").allowed, true);
      assert.equal(
        client.write("/agreementAccess/verified/role", "Admin").allowed,
        false,
      );
      assert.equal(client.read("/agreementAccess/other").allowed, false);
      assert.equal(
        client.write(path, { a: { ...data.a, uid: "someone" } }, { now })
          .allowed,
        false,
      );
      const result = client.write(path, data, { now });
      assert.equal(
        result.allowed,
        true,
        JSON.stringify(result.info).slice(-500),
      );
      const after = result.newDatabase.as(auth);
      assert.equal(
        after.write(path, { a: { ...data.a, by: "changed" } }, { now }).allowed,
        false,
      );
      assert.equal(
        after.write(path, { a: { ...data.a, version: 2 } }, { now }).allowed,
        true,
      );
    },
  );
}
