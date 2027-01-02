const test = require("node:test"),
  assert = require("node:assert/strict"),
  ts = require("typescript"),
  fs = require("fs");
const { NextRequest } = require("next/server");
test("portal session and role grants, revocation and locked accounts", async () => {
  const store = {
    "users/a": { email: "a@example.org", role: "Admin" },
    "users/b": { email: "b@example.org", role: "Staff" },
  };

  const ref = (k) => ({
    orderByChild: () => ({
      equalTo: (email) => ({
        limitToFirst: () => ({
          get: async () => ({
            val: () =>
              Object.fromEntries(
                ["a", "b"]
                  .filter((id) => store["users/" + id].email === email)
                  .map((id) => [id, store["users/" + id]]),
              ),
          }),
        }),
      }),
    }),
    remove: async () => delete store[k],
    child: (x) => ref(k + "/" + x),
    push: () => ({ key: "log",set:async()=>{} }),
    get: async () => ({ val: () => store[k], exists: () => store[k] != null }),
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
    "@/lib/agreement-sheet": {},
  };
  const helper = {};
  new Function(
    "require",
    "exports",
    ts.transpileModule(fs.readFileSync("src/lib/vendor-auth.ts", "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  )(require, helper);
  mock["@/lib/vendor-auth"] = helper;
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
    AGREEMENT_SERVICE_ACCOUNT: "{}",
    AGREEMENT_ADMIN_ID: "a",
    AGREEMENT_ADMIN_EMAIL: "a@example.org",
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
        body: JSON.stringify({
          id,
          email: id + "@example.org",
          action,
          ...fields,
        }),
      }),
    );
    assert.equal(r.status, status, id + action);
    if (id === "vendor" && status === 200) {
      assert.equal((await r.json()).landing, "/vendor");
      assert.ok(r.cookies.get("aries-vendor-session")?.value);
      assert.ok(!r.cookies.get("aries-register-session")?.value);
    }
    if (r.headers.has("set-cookie"))
      cookies[id] = r.headers.get("set-cookie").split(";")[0];
  }

  const vendor = {
    ...helper.encode("demo-supplier"),
    enabled: true,
    version: 1,
  };
  store[
    "agreementPortal/vendorDesk/directory/users/" +
      helper.hash("vendor@example.org")
  ] = vendor;
  await call("vendor", "login", 401, { password: "wrong" });
  await call("vendor", "login", 200, {
    password: "demo-supplier",
    email: "Vendor@example.org",
  });
  vendor.enabled = false;
  await call("vendor", "login", 401, { password: "demo-supplier" });
  store.roles = { staff: { name: "Staff", permissions: ["view_all"] } };

  for (const id of ["a", "b"]) {
    store["users/" + id].status = "active";
    store["agreementPortal/credentials/" + id] = {
      salt: "demo",
      digest: require("crypto")
        .scryptSync("sample", "demo", 64)
        .toString("hex"),
      rotated: false,
    };
  }
  delete store["users/b"].status;
  await call("b", "login", 403, {password:"sample"});
  assert.equal(cookies.b,undefined);
  store["users/b"].status="active";
  await call("b", "read", 401);
  await call("a", "login", 200, { password: "sample" });
  store.roles.admin = { name: "Admin", permissions: ["manage_roles"] };
  const change = {
    target: "staff",
    changes: { name: "Staff", permissions: ["access_agreement_register"] },
  };
  await call("a", "role", 403, change);
  store["agreementPortal/credentials/a"].rotated = true;
  await call("a", "role", 200, change);
  store.roles.admin.permissions.push("manage_users");
  await call("a","account",403,{target:"b",changes:{status:null}});
  await call("a","account",403,{target:"new",changes:{name:"Missing status"}});
  store["agreementPortal/credentials/b"].rotated = true;

  await call("b", "login", 403, { password: "wrong" });
  await call("b", "login", 200, { password: "sample" });
  await call("b", "read", 403);
  store.roles.staff.permissions.push("access_agreement_register");
  await call("b", "read", 200);
  store.roles.staff.permissions = [];
  await call("b", "read", 403);
  await call("b", "save", 403);
  store.roles.staff.permissions = ["access_agreement_register"];
  store["users/b"].status = "locked";
  await call("b", "read", 403);
});
