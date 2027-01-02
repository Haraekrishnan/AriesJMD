const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("fs"),
  ts = require("typescript");
const { NextRequest } = require("next/server");
function load(file, mocks = {}) {
  const out = {};
  new Function(
    "require",
    "exports",
    "fetch",
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2021,
      },
    }).outputText,
  )((id) => mocks[id] || require(id), out, mocks.fetch);
  return out;
}
test("separate vendor session, scoped daily logs, locked usage, Dropbox and reviewer workflow", async () => {
  const auth = load("src/lib/vendor-auth.ts");
  const store = {
    users: { admin: { name: "Admin", role: "Admin", status: "active" } },
    agreementPortal: {
      credentials: { admin: { rotated: true, digest: "test" } },
      roleSessions: {
        [auth.hash("staff")]: {
          id: "admin",
          binding: auth.hash("test"),
          until: Date.now() + 60000,
        },
      },
    },
    vehicles: { van: { vehicleNumber: "DEMO" } },
    vendors: { one: { name: "Test supplier" }, two: { name: "Other" } },
    vehicleUsageRecords: {
      "2027-01": {
        records: { van: { days: { 1: { startKm: 0, endKm: 13 } } } },
      },
    },
  };
  function ref(path) {
    const parts = path.split("/").filter(Boolean),
      key = parts.pop(),
      parent = parts.reduce((o, k) => (o[k] ??= {}), store);
    return {
      child: (k) => ref(path + "/" + k),
      get: async () => ({ val: () => structuredClone(parent[key]) }),
      set: async (x) => (parent[key] = x),
      remove: async () => delete parent[key],
      transaction: async (fn) => {
        const value = fn(structuredClone(parent[key]));
        if (value === undefined) return { committed: false };
        parent[key] = value;
        return { committed: true, snapshot: { exists: () => true } };
      },
    };
  }
  let uploads = 0;
  const { POST } = load("src/app/api/agreements/vendors/route.ts", {
    "@/lib/vendor-auth": { ...auth, database: () => ({ ref }) },
    "@/lib/dropbox-token": { getAccessToken: async () => "mock" },
    "@/components/vehicle-usage-summary/usage-summary": load(
      "src/components/vehicle-usage-summary/usage-summary.ts",
    ),
    fetch: async (url, opts) => {
      assert.match(url, /dropboxapi/);
      assert.match(opts.headers["Dropbox-API-Arg"], /documents\/vendors/);
      uploads++;
      return new Response("ok");
    },
  });
  let cookie = "";
  async function call(action, body = {}, status = 200, staff = false) {
    const headers = {
      origin: "https://example.org",
      cookie: staff ? "aries-register-session=staff" : cookie,
    };
    let payload = JSON.stringify({
      action,
      company: staff,
      asset: "van",
      org: "one",
      day: "2027-01-01",
      month: "2027-01",
      version: 0,
      ...body,
    });
    if (action === "attach") {
      const form = new FormData();
      form.set("payload", payload);
      form.set("file", new File(["%PDF-1.4"], "invoice.pdf"));
      payload = form;
    }
    const res = await POST(
      new NextRequest("https://example.org/api/agreements/vendors", {
        method: "POST",
        headers,
        body: payload,
      }),
    );
    if (action === "download" && res.ok) {
      assert.equal(await res.text(), "ok");
      return;
    }
    const value = await res.json();
    assert.equal(res.status, status, action + JSON.stringify(value.message));
    if (action === "login" && res.ok)
      cookie = res.headers.get("set-cookie").split(";")[0];
    return value;
  }
  const scope = { area: "Site", category: "Vehicle services", ids: ["van"] };
  await call("scope", scope, 200, true);
  await call("scope", { ...scope, org: "two" }, 409, true);
  const account = {
    name: "Supplier",
    email: "test@example.org",
    password: "demo-password",
  };
  await call("create", account, 200, true);
  await call("login", { ...account, password: "invalid" }, 401);
  await call("login", account);
  await call("directory", { company: true }, 403);
  assert.equal(
    (await call("load", { org: "two" })).profile.name,
    "Test supplier",
  );
  await call("mark", { asset: "unassigned" }, 403);
  await call("mark", { status: "On duty", start: "12", end: "10" }, 400);
  await call("mark", { status: "On duty", start: "12", end: "42" });
  assert.equal((await call("load", {}, 200, true)).days[0].end, "42");
  await call("mark", { status: "Allocated" }, 409);
  const before = structuredClone(store.agreementPortal.vendorDesk.records);
  for (const [i, status] of [
    "Weekly off",
    "Maintenance",
    "Standby",
  ].entries()) {
    await call("mark", { status, version: i + 1, day: "2027-01-0" + (i + 2) });
  }
  const report = (await call("queue", {}, 200, true)).records.find(
    (r) => r.id === "one",
  );
  assert.ok(report.assets.van);
  assert.deepEqual(report.days.map((d) => d.status).sort(), [
    "Maintenance",
    "On duty",
    "Standby",
    "Weekly off",
  ]);
  await call("mark", { version: 4, status: "Standby" }, 403, true);
  store.agreementPortal.vendorDesk.records = before;
  const pi = {
    version: 1,
    reference: "TEST",
    amount: "42000",
    kind: "Proforma",
  };
  await call("attach", pi, 400);
  assert.equal(uploads, 0);
  store.vehicleUsageRecords["2027-01"].records.van.isLocked = true;
  await call("mark", { version: 1, status: "Allocated" }, 400);
  await call("attach", pi);
  assert.equal(uploads, 1);
  const result = await call("load", {}, 200, true);
  assert.equal(result.summaries[0].km, 13);
  const review = { version: 2, id: result.files[0].id, status: "Approved" };
  await call("review", review, 403);
  await call("download", { id: review.id }, 200, true);
  await call(
    "review",
    { ...review, status: "Returned", note: "Correct invoice" },
    200,
    true,
  );
  await call("attach", { ...pi, version: 3, reference: "Revised" });
  const revised = (await call("load")).files.find(
    (f) => f.status === "Under review",
  );
  await call("review", { ...review, id: revised.id, version: 4 }, 200, true);
  assert.equal(
    (await call("load")).files.find((f) => f.id === revised.id).status,
    "Approved",
  );
  assert.equal((await call("load")).trend.at(-1).approved, 42000);
  await call("ticket", {
    version: 5,
    topic: "Operations",
    subject: "Test",
    note: "Question",
  });
  const ticket = (await call("load", {}, 200, true)).tickets[0];
  await call("reply", { version: 6, id: ticket.id, note: "Answer" }, 200, true);
  assert.ok(
    (await call("load")).events.some(
      (e) => e.ticket === ticket.id && e.note === "Answer",
    ),
  );
  const job = {
    version: 7,
    reference: "Inspection",
    status: "Scheduled",
    note: "Check brakes",
  };
  await call("service", { ...job, asset: "unknown" }, 403);
  await call("service", { ...job, day: "2027-02-01" }, 400);
  await call("service", job);
  assert.ok(
    (await call("load", {}, 200, true)).events.some(
      (e) => e.action === "service" && e.reference === job.reference,
    ),
  );
  const contract = {
    version: 8,
    kind: "Contract",
    reference: "AGR",
    amount: "5600",
    until: "2027-03-01",
    note: "Travel",
  };
  await call("attach", contract, 400);
  await call("attach", { ...contract, until: "2026-01-01" }, 400, true);
  await call("attach", contract, 200, true);
  const doc = (await call("load")).files.find((f) => f.kind === "Contract");
  assert.equal(doc.amount, 5600);
  assert.equal(doc.until, contract.until);
  assert.equal(doc.note, contract.note);
  await call("download", { id: doc.id });

  store.users.r = { name: "Reviewer", role: "Reviewer", status: "active" };
  store.roles = {
    review: { name: "Reviewer", permissions: ["review_vendors"] },
  };
  store.agreementPortal.vendorDesk.directory.orgs.two = {
    name: "Other",
    category: "Vehicle services",
    assets: { car: "Demo" },
  };
  const assignment = { employee: "r", ids: ["one"], limited: true };
  await call("assignReviewer", assignment, 200, true);
  const sess = store.agreementPortal.roleSessions[auth.hash("staff")];
  store.agreementPortal.credentials.r = store.agreementPortal.credentials.admin;
  sess.id = "r";
  assert.deepEqual(
    (await call("queue", {}, 200, true)).records.map((o) => o.id),
    ["one"],
  );
  assert.equal((await call("directory", {}, 200, true)).orgs.length, 1);
  await call("load", { org: "two" }, 403, true);
  await call("download", { org: "two", id: doc.id }, 403, true);
  await call("assignReviewer", { ...assignment, ids: ["two"] }, 403, true);
  sess.id = "admin";
  await call("assignReviewer", { ...assignment, ids: [] }, 200, true);
  sess.id = "r";
  assert.equal((await call("queue", {}, 200, true)).records.length, 0);
  await call("load", {}, 403, true);
  sess.id = "admin";
  await call("toggle", { email: account.email }, 200, true);
  await call("load", {}, 401);
});

test("vendor sessions are redirected before employee pages render", () => {
  const { proxy } = load("src/proxy.ts");
  function request(path, cookie = "aries-vendor-session=sample") {
    return proxy(
      new NextRequest("https://example.org" + path, { headers: { cookie } }),
    );
  }
  for (const path of [
    "/",
    "/login",
    "/dashboard",
    "/vendor-review",
    "/ehs",
    "/ehs/observations",
    "/account",
    "/manpower-list",
  ]) {
    assert.equal(
      request(path).headers.get("location"),
      "https://example.org/vendor",
    );
    assert.equal(request(path, "").headers.get("x-middleware-next"), "1");
  }
  for (const path of ["/vendor", "/api/agreements/vendors"])
    assert.equal(request(path).headers.get("x-middleware-next"), "1");
  for (const path of ["/api/agreements", "/api/upload/dropbox"])
    assert.equal(request(path).status, 403);
});
