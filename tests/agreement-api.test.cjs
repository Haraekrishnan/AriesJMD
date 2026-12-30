const test = require("node:test"),
  assert = require("node:assert/strict"),
  ts = require("typescript"),
  fs = require("fs");
const { NextRequest } = require("next/server");
test("admin grants and revokes access, email verification, replay and role checks", async () => {
  const store = {
    "users/a": { email: "a@example.org", role: "Admin" },
    "users/b": { email: "b@example.org", role: "Staff" },
  };
  let pin;
  const ref = (k) => ({
    child: (x) => ref(k + "/" + x),
    push: () => ({ key: "log" }),
    get: async () => ({ val: () => store[k] }),
    set: async (v) => (store[k] = v),
    update: async (v) =>
      Object.entries(v).forEach(([x, y]) => (store[k + "/" + x] = y)),
    transaction: async (fn) => {
      const v = fn(store[k]);
      if (v !== undefined) store[k] = v;
      return {
        committed: v !== undefined,
        snapshot: { exists: () => v != null },
      };
    },
  });
  const mock = {
    "firebase-admin/app": { getApps: () => [{ name: "agreement-server" }] },
    "firebase-admin/database": { getDatabase: () => ({ ref }) },
    resend: {
      Resend: class {
        emails = {
          send: async (x) => {
            pin = x.text.match(/\d{8}/)[0];
            return {};
          },
        };
      },
    },
    "@/lib/agreement-sheet": {},
  };
  const mod = {};
  const src = fs.readFileSync("src/app/api/agreements/route.ts", "utf8");
  new Function(
    "require",
    "exports",
    ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )((k) => mock[k] || require(k), mod);
  Object.assign(process.env, {
    AGREEMENT_ADMIN_ID: "a",
    AGREEMENT_ADMIN_EMAIL: "a@example.org",
    AGREEMENT_SERVICE_ACCOUNT: "{}",
    RESEND_API_KEY: "test",
    GMAIL_USER: "test",
  });
  const cookies = {};
  async function call(id, action, status, fields = {}) {
    const r = await mod.POST(
      new NextRequest("https://portal.test/api/agreements", {
        method: "POST",
        headers: {
          origin: "https://portal.test",
          "content-type": "application/json",
          cookie: cookies[id] || "",
        },
        body: JSON.stringify({ id, action, ...fields }),
      }),
    );
    assert.equal(r.status, status, id + action);
    if (r.headers.has("set-cookie"))
      cookies[id] = r.headers.get("set-cookie").split(";")[0];
  }
  await call("b", "read", 403);
  await call("a", "grant", 401);
  await call("a", "send", 200);
  await call("a", "verify", 403, { code: "bad" });
  await call("a", "verify", 200, { code: pin });
  await call("a", "verify", 403, { code: pin });
  await call("a", "grant", 200, {
    target: "b",
    email: "b@example.org",
    enabled: true,
  });
  await call("b", "read", 401);
  await call("b", "send", 200);
  await call("b", "verify", 200, { code: pin });
  await call("b", "read", 200);
  await call("b", "permissions", 403);
  await call("a", "grant", 200, { target: "b", enabled: false });
  await call("b", "read", 403);
});
