const test = require("node:test"),
  assert = require("node:assert/strict"),
  t = require("targaryen");
const { rules } = require("../database.rules.json");
for (const path of [
  "agreementPortal",
  "agreementAccess",
  "privateAgreements",
]) {
  test(path + " is server only", () => {
    const db = t.database(
      {
        rules: {
          ".read": rules[".read"],
          ".write": rules[".write"],
          [path]: rules[path],
        },
      },
      {},
    );
    for (const auth of [
      null,
      { uid: "admin", token: { email_verified: true } },
    ]) {
      const c = db.as(auth);
      assert.equal(c.read("/" + path).allowed, false);
      assert.equal(
        c.write("/" + path + "/user", { active: true }).allowed,
        false,
      );
    }
  });
}
