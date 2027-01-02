import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { database, encode, vendorLogin, hash, valid } from "@/lib/vendor-auth";
import { getAccessToken } from "@/lib/dropbox-token";
import { usageTotals } from "@/components/vehicle-usage-summary/usage-summary";

const cookie = "aries-vendor-session",
  path = "/";
const json = (data: any, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (message: string, status = 400) => json({ message }, status);
const text = (v: any) => (typeof v === "string" ? v.trim().slice(0, 600) : "");
const entries = (o: any): [string, any][] => Object.entries(o || {});
const categories = [
  "Vehicle services",
  "Equipment rental",
  "Materials & PPE",
  "Manpower supply",
  "Accommodation",
  "Testing & certification",
  "General contracting",
];
async function dropbox(
  method: "upload" | "download",
  id: string,
  body?: ArrayBuffer,
) {
  return fetch("https://content.dropboxapi.com/2/files/" + method, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + (await getAccessToken()),
      "Dropbox-API-Arg": JSON.stringify({ path: "/documents/vendors/" + id }),
      ...(body ? { "Content-Type": "application/octet-stream" } : {}),
    },
    body,
    cache: "no-store",
  });
}

export async function POST(req: NextRequest) {
  if (req.headers.get("origin") !== req.nextUrl.origin)
    return fail("Invalid origin", 403);
  try {
    const multipart = req.headers
      .get("content-type")
      ?.startsWith("multipart/form-data");
    const form = multipart ? await req.formData() : null;
    const b = form ? JSON.parse(String(form.get("payload"))) : await req.json();
    const { action, month, asset } = b,
      now = Date.now(),
      db = database(),
      root = db.ref("agreementPortal"),
      desk = root.child("vendorDesk");
    const get = async (p: string) => (await desk.child(p).get()).val();
    const read = async (p: string) => (await db.ref(p).get()).val();
    const email = text(b.email).toLowerCase(),
      uid = hash(email);
    const token = req.cookies.get(cookie)?.value,
      sessionRef = desk.child("sessions/" + hash(token || ""));
    if (action === "login") {
      return (
        (await vendorLogin(
          root,
          email,
          b.password,
          req.cookies.get("aries-register-session")?.value,
        )) ?? fail("Invalid email or password", 401)
      );
    }
    if (action === "logout") {
      await sessionRef.remove();
      const res = json({});
      res.cookies.set(cookie, "", { path, maxAge: 0 });
      return res;
    }
    function expired() {
      const res = fail("Please sign in", 401);
      res.cookies.set(cookie, "", { path, maxAge: 0 });
      return res;
    }
    let scopeIds: string[] | null = null,
      fleetManager = false;
    let org = b.org,
      actor = "",
      admin = false;
    const company = b.company === true;
    if (company && token)
      return fail("Vendor session cannot access company records", 403);
    if (company) {
      const secret = req.cookies.get("aries-register-session")?.value;
      const s =
        secret &&
        (await root.child("roleSessions/" + hash(secret)).get()).val();
      if (!s || !valid(s.id) || s.until <= now)
        return fail("Sign in to the company portal again", 401);
      const staff = await read("users/" + s.id),
        cred = (await root.child("credentials/" + s.id).get()).val();
      if (
        !cred?.digest ||
        hash(cred.digest) !== s.binding ||
        staff?.status !== "active"
      )
        return fail("Company session unavailable", 403);
      if (!cred.rotated)
        return fail(
          "Please reset your employee password using Forgot password before managing supplier records.",
          403,
        );
      admin = staff.role === "Admin";
      const roles = entries(await read("roles")).filter(
        ([, r]) => r.name === staff.role,
      );

      const perms =
        roles.length === 1 && Array.isArray(roles[0][1].permissions)
          ? roles[0][1].permissions
          : [];
      fleetManager = perms.includes("manage_vehicle_usage");
      if (!admin) {
        if (!fleetManager && !perms.includes("review_vendors"))
          return fail("Access denied", 403);
        const grant = await get("reviewers/" + s.id);
        scopeIds = grant?.limited
          ? Array.isArray(grant.ids)
            ? grant.ids
            : []
          : null;
      }
      actor = "Aries · " + staff.name;
    } else {
      const s = token && (await sessionRef.get()).val();
      if (!s || s.until <= now) return expired();
      const u = await get("directory/users/" + s.uid);
      if (!u?.enabled || s.binding !== hash(u.digest + u.version))
        return expired();
      org = u.org;
      actor = u.name + " · " + u.email;
    }

    const allowed = (id: string, o: any) =>
      admin ||
      (scopeIds !== null
        ? scopeIds.includes(id)
        : fleetManager && o.category === categories[0]);
    if (["reviewers", "assignReviewer"].includes(action)) {
      if (!admin) return fail("Admin access required", 403);
      const roles = entries(await read("roles"));
      const users = entries(await read("users")).filter(
        ([id, u]) =>
          valid(id) &&
          u.status === "active" &&
          u.role !== "Admin" &&
          roles.some(
            ([, r]) =>
              r.name === u.role &&
              Array.isArray(r.permissions) &&
              r.permissions.some((p: string) =>
                ["review_vendors", "manage_vehicle_usage"].includes(p),
              ),
          ),
      );
      const grants = await get("reviewers");
      if (action === "reviewers")
        return json({
          staff: users.map(([id, u]) => ({
            id,
            name: u.name,
            role: u.role,
            grant: grants?.[id] || null,
          })),
        });
      const orgs = await get("directory/orgs");
      if (
        !users.some(([id]) => id === b.employee) ||
        !Array.isArray(b.ids) ||
        !b.ids.every((id: any) => valid(id) && Object.hasOwn(orgs || {}, id))
      )
        return fail("Check employee and suppliers");
      const grant = { ids: b.ids, limited: b.limited === true, actor, at: now };
      await desk.child("reviewers/" + b.employee).set(grant);
      return json({});
    }
    if (company && action === "queue") {
      if (typeof month !== "string" || !/^20\d\d-(0[1-9]|1[012])$/.test(month))
        return fail("Invalid month");
      const suppliers = entries(await get("directory/orgs")).filter(([id, o]) =>
        allowed(id, o),
      );
      const records: any[] = [];
      for (let i = 0; i < suppliers.length; i += 8)
        records.push(
          ...(await Promise.all(
            suppliers.slice(i, i + 8).map(async ([id, o]) => {
              const m = (await get("records/" + id + "/" + month)) || {};
              const list = (x: any) =>
                entries(x).map(([key, v]) => ({ ...v, id: key }));
              return {
                id,
                name: o.name,
                area: o.area,
                category: o.category,
                assets: o.assets || {},
                history: m.history || {},
                assignments: Object.keys(o.assets || {}).length,
                entries: Object.keys(m.days || {}).length,
                days: list(m.days),
                files: list(m.files),
                tickets: list(m.tickets),
                events: list(m.events).map((e) => ({
                  id: e.id,
                  action: e.action,
                  at: e.at,
                  actor: e.actor,
                  label: e.label,
                  name: e.name,
                  status: e.status,
                })),
              };
            }),
          )),
        );
      return json({ records, admin });
    }
    if (company && action === "directory") {
      const d = (await get("directory")) || {};
      const orgs = entries(d.orgs)
        .filter(([id, o]) => allowed(id, o))
        .map(([id, o]) => ({ id, ...o }));
      if (!admin || !b.setup) return json({ orgs });
      return json({
        orgs,
        categories,
        users: entries(d.users).map(([, u]) => ({
          name: u.name,
          email: u.email,
          enabled: u.enabled,
          org: u.org,
        })),
        vendors: entries(await read("vendors"))
          .filter(([id, v]) => valid(id) && v?.name)
          .map(([id, v]) => ({ id, name: v.name })),
        vehicles: entries(await read("vehicles"))
          .filter(([id, v]) => valid(id) && v?.vehicleNumber)
          .map(([id, v]) => ({ id, name: v.vehicleNumber })),
      });
    }
    if (admin && ["create", "reset", "toggle", "scope"].includes(action)) {
      const scope = action === "scope";
      if (!scope && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
        return fail("Enter an email");
      if (
        ["create", "reset"].includes(action) &&
        (typeof b.password !== "string" ||
          b.password.length < 10 ||
          b.password.length > 512)
      )
        return fail("Use 10–512 characters");
      const cred = ["create", "reset"].includes(action)
        ? encode(b.password)
        : {};
      if (action === "create") {
        const staff = await read("users");
        if (
          entries(staff).some(([, u]) => text(u?.email).toLowerCase() === email)
        )
          return fail("Email is already assigned to an employee", 409);
      }
      let profile: any;
      if (scope) {
        if (!valid(org) || !categories.includes(b.category) || !text(b.area))
          return fail("Choose a supplier, category and work area");
        const v = await read("vendors/" + org);
        if (!v?.name) return fail("Choose an existing vendor");
        const assets: Record<string, string> = {};
        if (b.category === categories[0]) {
          const fleet = await read("vehicles");
          for (const id of b.ids)
            if (valid(id) && fleet?.[id]?.vehicleNumber)
              assets[id] = fleet[id].vehicleNumber;
        } else
          for (const label of text(b.services)
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean))
            assets[hash(label)] = label;
        if (!Object.keys(assets).length)
          return fail("Assign at least one vehicle or service");
        profile = {
          name: v.name,
          category: b.category,
          area: text(b.area),
          assets,
          by: actor,
          at: now,
        };
      }
      const ref = desk.child("directory");
      const previous = (await ref.get()).val();
      const result = await ref.transaction((d) => {
        // The SDK can start a transaction with an empty local cache.
        if (!d && previous) return null;
        d ??= {};
        d.users ??= {};
        d.orgs ??= {};
        const u = d.users[uid];
        if (scope) {
          if (d.orgs[org] && d.orgs[org].category !== profile.category) return;
          if (
            profile.category === categories[0] &&
            entries(d.orgs).some(
              ([id, o]) =>
                id !== org &&
                Object.keys(profile.assets).some((k) => o.assets?.[k]),
            )
          )
            return;
          if (profile.category === categories[0]) {
            // A vehicle's historical sheets are keyed by vehicle, not by supplier.
            d.owners ??= {};
            for (const id of Object.keys(profile.assets)) {
              if (d.owners[id] && d.owners[id] !== org) return;
              d.owners[id] = org;
            }
          }
          d.orgs[org] = profile;
        } else if (action === "create") {
          if (u || !valid(org) || !d.orgs[org] || !text(b.name)) return;
          d.users[uid] = {
            org,
            email,
            name: text(b.name),
            enabled: true,
            ...cred,
            version: now,
            by: actor,
          };
        } else {
          if (!u) return;
          d.users[uid] = {
            ...u,
            ...cred,
            enabled: action === "toggle" ? !u.enabled : u.enabled,
            version: now,
            by: actor,
          };
        }
        return d;
      });
      return result.committed && result.snapshot.exists()
        ? json({})
        : fail(
            "Check the account, category or vehicle assignment. Emails and vehicles must be unique.",
            409,
          );
    }
    if (!valid(org)) return fail("Select a vendor");
    const profile = await get("directory/orgs/" + org);
    const fleet = profile?.category === categories[0];
    if (!profile || (company && !allowed(org, profile)))
      return fail("Access denied", 403);
    if (typeof month !== "string" || !/^20\d\d-(0[1-9]|1[012])$/.test(month))
      return fail("Invalid month");
    const base = "records/" + org + "/",
      location = base + month;
    const data = (await get(location)) || {};
    const contact = (await get(base + "contact")) || {};
    const log = { actor, at: now, action };
    if (
      action !== "load" &&
      action !== "download" &&
      action !== "contact" &&
      (data.version || 0) !== b.version
    )
      return fail("Records changed. Refresh before retrying.", 409);
    if (action === "contact" && !company) {
      if (!text(b.name) || !text(b.phone))
        return fail("Enter contact name and phone");
      await desk.child(base).update({
        contact: {
          name: text(b.name),
          phone: text(b.phone),
          email: text(b.email),
          address: text(b.address),
          gst: text(b.gst),
          ...log,
        },
        [month + "/events/" + randomUUID()]: log,
      });
      return json({});
    }

    const assets = { ...profile.assets, ...(company ? data.history : {}) };
    const usage = async (id: string) => {
      if (!fleet) return { complete: !!data.closed?.[id] };
      const vehicle = await read("vehicles/" + id);
      const driver = valid(vehicle?.driverId)
        ? await read("drivers/" + vehicle.driverId + "/name")
        : "";
      const sheet = await read(
        "vehicleUsageRecords/" + month + "/records/" + id,
      );
      const details = {
        driver: driver || "",
        vehicleStatus: text(vehicle?.status),
        seats: Number(vehicle?.seatingCapacity) || 0,
        validity: {
          Insurance: text(vehicle?.insuranceValidity),
          Fitness: text(vehicle?.fitnessValidity),
          Tax: text(vehicle?.taxValidity),
          PUCC: text(vehicle?.puccValidity),
          VAP: text(vehicle?.vapValidity),
        },
        complete: sheet?.isLocked === true,
      };
      if (!details.complete && !company) return details;
      const totals = usageTotals(sheet, new Date(month + "-01T12:00:00"));
      return {
        ...details,
        km: totals.km,
        ot: totals.overtime,
        days: entries(sheet?.days)
          .filter(([, v]) => v)
          .map(([day, v]) => ({
            day,
            start: v.startKm ?? "",
            end: v.endKm ?? "",
            ot: v.overtime ?? "",
          })),
      };
    };
    if (action === "load") {
      const summaries = await Promise.all(
        entries(assets).map(async ([id, label]) => ({
          id,
          label,
          ...(await usage(id)),
        })),
      );
      const visible = (o: any) =>
        entries(o)
          .filter(([, v]) => !v.asset || Object.hasOwn(assets, v.asset))
          .map(([id, v]) => ({ id, ...v }))
          .sort((a, b) => b.at - a.at);
      const months = Array.from({ length: 6 }, (_, i) =>
        new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 6 + i, 1))
          .toISOString()
          .slice(0, 7),
      );
      const trend = await Promise.all(
        months.map(async (period) => {
          const docs =
            period === month ? data.files : await get(base + period + "/files");
          const rows = visible(docs).filter(
            (f) =>
              f.kind === "Proforma" &&
              f.status !== "Returned" &&
              typeof f.amount === "number",
          );
          return {
            period,
            total: rows.reduce((sum, f) => sum + f.amount, 0),
            approved: rows.reduce(
              (sum, f) => sum + (f.status === "Approved" ? f.amount : 0),
              0,
            ),
          };
        }),
      );
      const members = entries(await get("directory/users"))
        .filter(([, u]) => u.org === org && u.enabled)
        .map(([, u]) => text(u.name));
      return json({
        members,
        trend,
        tickets: visible(data.tickets),
        profile: {
          code: "V-" + hash(org).slice(0, 6).toUpperCase(),
          name: profile.name,
          category: profile.category,
          area: profile.area,
        },
        contact,
        actor,
        summaries,
        days: visible(data.days),
        files: visible(data.files),
        events: visible(data.events),
        version: data.version || 0,
        fleet,
      });
    }
    if (action === "download") {
      const f = valid(b.id) && data.files?.[b.id];
      if (!f || !Object.hasOwn(assets, f.asset))
        return fail("Unavailable", 403);
      const res = await dropbox("download", b.id);
      if (!res.ok) return fail("Dropbox download unavailable", 502);
      return new Response(res.body, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition":
            "attachment; filename*=UTF-8''" + encodeURIComponent(f.name),
          "Cache-Control": "private,no-store",
        },
      });
    }
    const changes: Record<string, any> = {};
    let event: any = { ...log, note: text(b.note) };
    if (action === "ticket" || action === "reply" || action === "resolve") {
      const id = action === "ticket" ? randomUUID() : b.id;
      const prev = valid(id) && data.tickets?.[id];
      if (action !== "ticket" && !prev) return fail("Ticket unavailable", 403);
      if (action === "ticket" && (!text(b.subject) || !text(b.topic)))
        return fail("Enter ticket details");
      if (action !== "resolve" && !event.note) return fail("Enter a message");
      const ticket = prev || {
        subject: text(b.subject),
        topic: text(b.topic),
        reference: text(b.reference),
        priority: text(b.priority),
        created: now,
      };
      const status =
        action === "resolve"
          ? ticket.status === "Resolved"
            ? "Open"
            : "Resolved"
          : company
            ? "In progress"
            : "Open";
      changes["tickets/" + id] = { ...ticket, status, at: now };
      event = { ...event, ticket: id, status, name: ticket.subject };
    } else if (action === "message") {
      if (!event.note) return fail("Enter a message");
    } else {
      if (!valid(asset) || !Object.hasOwn(assets, asset))
        return fail("Assignment unavailable", 403);
      event = { ...event, asset, label: assets[asset] };
      const info = await usage(asset);
      const invoice = entries(data.files).find(
        ([, f]) =>
          f.asset === asset && f.kind === "Proforma" && f.status !== "Returned",
      );
      const day = text(b.day);
      const correctDate =
        /^\d{4}-\d\d-\d\d$/.test(day) &&
        day.startsWith(month + "-") &&
        Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().slice(0, 10) === day;
      if (action === "service" && !company) {
        if (
          !correctDate ||
          !event.note ||
          !text(b.reference) ||
          !["Scheduled", "In progress", "Completed"].includes(b.status)
        )
          return fail("Enter the service date, work, status and notes");
        event = {
          ...event,
          day,
          status: b.status,
          reference: text(b.reference),
          name: text(b.reference),
        };
      } else if (action === "close" && company && !fleet && !invoice)
        changes["closed/" + asset] = !info.complete;
      else if (action === "mark" && !company) {
        if (
          !correctDate ||
          info.complete ||
          invoice ||
          ![
            "Allocated",
            "On duty",
            "Completed",
            "Off duty",
            "Weekly off",
            "Maintenance",
            "Standby",
            "Unavailable",
          ].includes(b.status)
        )
          return fail("Invalid date or closed allocation");
        const start = text(b.start),
          end = text(b.end);
        if (
          fleet &&
          ([start, end].some((x) => x && !/^\d{1,8}(\.\d{1,2})?$/.test(x)) ||
            (end && (!start || +end < +start)))
        )
          return fail("Check opening and closing kilometres");
        event = {
          ...event,
          day,
          status: b.status,
          start,
          end,
          site: text(b.site),
          driver: text(b.driver),
        };
        changes["days/" + day + "_" + asset] = event;
      } else if (action === "review" && company) {
        const f = valid(b.id) && data.files?.[b.id];
        if (
          !f ||
          f.asset !== asset ||
          f.status !== "Under review" ||
          !["Approved", "Returned"].includes(b.status) ||
          (!info.complete && b.status === "Approved") ||
          (!event.note && b.status === "Returned")
        )
          return fail("Check completion and enter a reason for returns");
        event = { ...event, status: b.status, file: b.id, name: f.name };
        changes["files/" + b.id] = { ...f, status: b.status, review: event };
      } else if (
        action === "attach" &&
        (!company ||
          ["Purchase order", "Contract", "Payment advice"].includes(b.kind))
      ) {
        const file = form?.get("file");
        if (
          !(file instanceof File) ||
          file.size > 4000000 ||
          !(
            company
              ? ["Purchase order", "Contract", "Payment advice"]
              : [
                  "Proforma",
                  "Duty slip",
                  fleet ? "Maintenance" : "Service evidence",
                  "Compliance",
                  "Other",
                ]
          ).includes(b.kind)
        )
          return fail("Choose a PDF, JPG or PNG up to 4 MB");
        const pi = b.kind === "Proforma";
        if (
          (pi || company) &&
          b.amount &&
          (!/^\d{1,10}(\.\d{1,2})?$/.test(b.amount) || +b.amount <= 0)
        )
          return fail("Invalid invoice amount");
        if (
          company &&
          b.until &&
          (!/^\d{4}-\d\d-\d\d$/.test(b.until) ||
            !Number.isFinite(Date.parse(b.until)) ||
            new Date(b.until).toISOString().slice(0, 10) !== b.until ||
            b.until < day)
        )
          return fail("Invalid end or delivery date");
        if (pi && (!info.complete || invoice || !text(b.reference)))
          return fail("Complete the sheet and check the proforma number first");
        if (!pi && !correctDate) return fail("Choose a valid date");
        const bytes = await file.arrayBuffer(),
          signature = Buffer.from(bytes).subarray(0, 8).toString("hex");
        const ext = signature.startsWith("255044462d")
          ? "pdf"
          : signature.startsWith("ffd8ff")
            ? "jpg"
            : signature === "89504e470d0a1a0a"
              ? "png"
              : "";
        if (!ext) return fail("Unsupported file");
        const id = randomUUID();
        const upload = await dropbox("upload", id, bytes);
        if (!upload.ok) return fail("Dropbox upload failed", 502);
        event = {
          ...event,
          file: id,
          name:
            file.name
              .replace(/\.[^.]*$/, "")
              .replace(/[^a-zA-Z0-9 _-]/g, "_")
              .slice(0, 96) +
            "." +
            ext,
          day: pi ? month : day,
          kind: b.kind,
          ...(company ? { until: text(b.until), note: text(b.note) } : {}),
          ...((pi || company) && b.amount ? { amount: Number(b.amount) } : {}),
          reference: text(b.reference),
        };
        changes["files/" + id] = {
          ...event,
          status: pi ? "Under review" : "Received",
        };
      } else return fail("Action unavailable", 403);
      changes["history/" + asset] = assets[asset];
    }
    changes["events/" + randomUUID()] = event;
    const result = await desk.child(location).transaction((old) => {
      if (old && (old.version || 0) !== b.version) return;
      old ??= {};
      for (const [key, value] of Object.entries(changes)) {
        const [group, id] = key.split("/");
        old[group] ??= {};
        old[group][id] = value;
      }
      old.version = b.version + 1;
      return old;
    });
    return result.committed
      ? json({})
      : fail("Records changed. Refresh before retrying.", 409);
  } catch {
    return fail(
      "Could not complete the request. Check portal and Dropbox configuration.",
      503,
    );
  }
}
