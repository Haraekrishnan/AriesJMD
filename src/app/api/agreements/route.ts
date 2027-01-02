import { getAuth } from "firebase-admin/auth";
import { vendorLogin } from "@/lib/vendor-auth";
import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { check } from "@/lib/agreement-sheet";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const valid = (s: unknown): s is string =>
  typeof s === "string" &&
  /^[A-Za-z0-9_-]{1,128}$/.test(s) &&
  !Object.hasOwn(Object.prototype, s);
const error = (message: string, status = 403) =>
  NextResponse.json({ message }, { status });
import { randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { createTransport } from "nodemailer";
function encode(pass: string, salt = randomBytes(16).toString("hex")) {
  return { salt, digest: scryptSync(pass, salt, 64).toString("hex") };
}
function matches(pass: string, c: any) {
  return (
    typeof pass === "string" &&
    pass.length > 0 &&
    pass.length <= 512 &&
    !!c?.salt &&
    timingSafeEqual(
      Buffer.from(encode(pass, c.salt).digest),
      Buffer.from(c.digest),
    )
  );
}
const ok = () => NextResponse.json({ ok: true });
const mailer = () =>
  createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASS },
  });
export async function POST(req: NextRequest) {
  if (
    req.headers.get("origin") !== req.nextUrl.origin ||
    !req.headers.get("content-type")?.includes("application/json")
  )
    return error("Invalid request");
  try {
    const {
      id: requested,
      action,
      password,
      email,
      code,
      row,
      owner,
      target,
      changes,
    } = await req.json();
    const key = process.env.AGREEMENT_SERVICE_ACCOUNT;
    if (!key) return error("Portal setup unavailable", 503);
    const db = getDatabase(
      getApps().find((a) => a.name === "agreement-server") ||
        initializeApp(
          {
            credential: cert(JSON.parse(key)),
            databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
          },
          "agreement-server",
        ),
    );
    const root = db.ref("agreementPortal"),
      now = Date.now();
    const admin = process.env.AGREEMENT_ADMIN_ID;
    let id = requested;
    if (["login", "requestReset", "reset"].includes(action)) {
      if (typeof email !== "string" || !email.trim())
        return error("Invalid account");
      if(action==="login"){
        const vendor=await vendorLogin(root,email,password,req.cookies.get("aries-register-session")?.value)
        if(vendor)return vendor
      }
      const users =
        (
          await db
            .ref("users")
            .orderByChild("email")
            .equalTo(email)
            .limitToFirst(2)
            .get()
        ).val() || {};
      if (Object.keys(users).length !== 1) return error("Invalid account");
      id = Object.keys(users)[0];
    }
    if (!valid(id)) return error("Invalid account");
    const account = (await db.ref("users/" + id).get()).val();
    if (!account || account.status === "deactivated")
      return error("Account unavailable");
    const credRef = root.child("credentials/" + id);
    const cred = (await credRef.get()).val();
    const privileged =
      id === admin &&
      account.role === "Admin" &&
      account.email === process.env.AGREEMENT_ADMIN_EMAIL;
    const challenge = root.child("passwordCodes/" + id);
    const token = req.cookies.get("aries-register-session")?.value;
    const deny =
      "Use Forgot password on the portal sign-in page to replace your previous password before using this feature.";
    if (action === "requestReset" || action === "reset") {
      if (
        !account.email ||
        !/^\S+@[^\s,;]+$/.test(account.email) ||
        (id === admin && !privileged)
      )
        return error("Invalid email");
      await challenge.get();
      if (action === "requestReset") {
        const pin = String(randomInt(100000, 1000000));
        const result = await challenge.transaction((old) =>
          old?.at > now - 60000
            ? undefined
            : { at: now, tries: 0, email, digest: hash(pin) },
        );
        if (!result.committed) return error("Please wait one minute", 429);
        await mailer().sendMail({
          from: process.env.GMAIL_USER,
          to: { name: "", address: email },
          subject: "Portal password reset",
          text:
            "Your password reset code is " +
            pin +
            ". It expires in ten minutes. Do not share it.",
        });
        return ok();
      }
      if (
        typeof password !== "string" ||
        password.length < 8 ||
        password.length > 512 ||
        matches(password, cred)
      )
        return error("Choose a new password of at least eight characters.");
      const result = await challenge.transaction((old) =>
        !old
          ? { invalid: true }
          : old.email !== email || old.at < now - 600000 || old.tries >= 5
            ? undefined
            : old.digest === hash(String(code))
              ? null
              : { ...old, tries: old.tries + 1 },
      );
      if (!result.committed || result.snapshot.exists())
        return error("Invalid or expired code");
      await credRef.set({ ...encode(password), changedAt:now, rotated: true });
      return ok();
    }
    if (action === "login") {
      const attempts = root.child("attempts/" + id);
      await attempts.get();
      const checkLimit = await attempts.transaction((old) =>
        !old || old.start < now - 300000
          ? { start: now, count: 1 }
          : old.count >= 12
            ? undefined
            : { ...old, count: old.count + 1 },
      );
      if (!checkLimit.committed) return error("Retry later", 429);
      if (!matches(password, cred)) return error("Invalid account");
      await attempts.remove();
      if (!["active", "locked"].includes(account.status))
        return error("Your account status needs administrator review. Contact your portal admin.");
      const secret = randomBytes(32).toString("hex");
      await root
        .child("roleSessions/" + hash(secret))
        .set({ id, binding: hash(cred.digest), until: now + 86400000 });
      await db.ref("activityLogs").push().set({userId:id,action:"User Logged In",timestamp:new Date(now).toISOString()});
      const res = NextResponse.json({
        user: { ...account, id, password: undefined },
      });
      res.cookies.set("aries-register-session", secret, {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/api/agreements",
        maxAge: 86400,
      });
      return res;
    }
    const sessions = root.child("roleSessions/" + hash(token || "missing"));
    const session = (await sessions.get()).val();
    if (
      !token ||
      !cred ||
      !session ||
      session.id !== id ||
      session.until <= now ||
      session.binding !== hash(cred.digest)
    )
      return error("Sign out and sign back into the portal.", 401);
    if (action === "logout") {
      await sessions.remove();
      await db.ref("activityLogs").push().set({userId:id,action:"User Logged Out",timestamp:new Date(now).toISOString()});
      return ok();
    }
    if (action === "session") return ok();
    if (action === "databaseSession") {
      if(!["active","locked"].includes(account.status))return error("Account restricted");
      const app = getApps().find(a=>a.name==="agreement-server")!;
      const databaseToken = await getAuth(app).createCustomToken("aries-"+hash(id),{
        employeeId:id, portalSession:hash(token!), employeeUntil:session.until,
        activeEmployee:account.status==="active",
      });
      return NextResponse.json({ databaseToken, locked:account.status==="locked", until:session.until },
        {headers:{"Cache-Control":"private, no-store"}});
    }
    if (account.status !== "active") return error("Account restricted");
    const definitions = (await db.ref("roles").get()).val() || {};
    const roles = Object.values<{ name: string; permissions?: string[] }>(
      definitions,
    ).filter((r) => r?.name === account.role);
    const can = (p: string) =>
      roles.length === 1 &&
      Array.isArray(roles[0].permissions) &&
      roles[0].permissions.includes(p);
    if (!cred.rotated) {
      if (
        action === "account" &&
        target === id &&
        changes &&
        !changes.password &&
        changes.email === account.email
      ) {
        const p = Object.fromEntries(
          ["name", "avatar", "signatureBase64", "signatureUrl"]
            .filter((k) => typeof changes[k] === "string")
            .map((k) => [k, changes[k]]),
        );
        await db.ref("users/" + id).update(p);
        return ok();
      }
      return error(deny);
    }
    if (action === "role") {
      if (!privileged || !valid(target) || !can("manage_roles"))
        return error("Administrator required");
      const old = definitions[target];
      if (
        old?.name === "Admin" &&
        (!changes ||
          changes.name !== "Admin" ||
          !changes.permissions?.includes("manage_roles"))
      )
        return error(
          "Keep the administrator role and role management permission.",
        );
      if (changes !== null) {
        if (
          typeof changes.name !== "string" ||
          !changes.name.trim() ||
          !Array.isArray(changes.permissions) ||
          !changes.permissions.every((x: unknown) => typeof x === "string") ||
          Object.keys(definitions).some(
            (k) => k !== target && definitions[k].name === changes.name,
          )
        )
          return error("Invalid or duplicate role");
      }
      await db.ref("roles/" + target).set(
        changes === null
          ? null
          : {
              name: changes.name,
              permissions: changes.permissions,
              isEditable: old?.isEditable ?? true,
            },
      );
      return ok();
    }
    if (action === "account") {
      if (!valid(target) || !changes) return error("Invalid account");
      const manager = privileged && can("manage_users");
      const locker = can("manage_user_lock_status") && target !== admin;
      const allowed = manager
        ? [
            "name",
            "email",
            "avatar",
            "signatureBase64",
            "signatureUrl",
            "role",
            "status",
            "supervisorId",
            "projectIds",
            "canApproveTransfers",
            "planningScore",
          ]
        : id === target
          ? ["name", "email", "avatar", "signatureBase64", "signatureUrl"]
          : locker
            ? ["status"]
            : [];
      if (!allowed.length) return error("Permission denied");
      if(typeof changes.email==="string" && (await root.child("vendorDesk/directory/users/"+hash(changes.email.trim().toLowerCase())).get()).exists())return error("Email reserved for a vendor");
      if (Object.hasOwn(changes, "status") && !["active","locked","deactivated"].includes(changes.status))
        return error("Select a valid account status");
      if (manager && !Object.hasOwn(changes, "status") && !(await db.ref("users/" + target).get()).exists())
        return error("Account status is required");
      const patch: Record<string, any> = {};
      for (const k of allowed)
        if (Object.hasOwn(changes, k))
          patch["users/" + target + "/" + k] = changes[k];
      if (
        target === admin &&
        ((changes.role && changes.role !== "Admin") ||
          (changes.email &&
            changes.email !== process.env.AGREEMENT_ADMIN_EMAIL) ||
          (changes.status && changes.status !== "active"))
      )
        return error("Protected administrator");
      if (changes.password && (manager || target === id)) {
        if (
          typeof changes.password !== "string" ||
          changes.password.length < 8 ||
          changes.password.length > 512
        )
          return error("Use at least eight characters");
        patch["agreementPortal/credentials/" + target] = {
          ...encode(changes.password),
          changedAt:now, rotated: true,
        };
      }
      if (!Object.keys(patch).length) return error("Permission denied");
      await db.ref().update(patch);
      return ok();
    }
    if (!can("access_agreement_register"))
      return error("Your role does not have Agreement Register access.");
    const records = db.ref("privateAgreements");
    if (action === "read")
      return NextResponse.json({ data: (await records.get()).val() || {} });
    if (
      action !== "save" ||
      !valid(owner) ||
      !valid(row?.id) ||
      !Number.isSafeInteger(row.version) ||
      !Array.isArray(row.v) ||
      row.v.length !== 11 ||
      !row.v.every((v: unknown) => typeof v === "string" && v.length < 5000)
    )
      return error("Invalid row");
    const profile = (await db.ref("manpowerProfiles/" + owner).get()).val();
    if (!profile || check(row.v, [{ ...profile, id: owner }]))
      return error("Check employee and agreement dates.", 400);
    const ref = records.child(owner);
    const initial = (await ref.get()).val();
    const result = await ref.transaction((old) => {
      if (!old && initial) return null;
      const entries = old || {};
      if (
        (entries[row.id]?.version ?? 0) !== row.version ||
        Object.keys(entries).some(
          (k) =>
            k !== row.id &&
            entries[k].values[6] === row.v[6] &&
            entries[k].values[7] === row.v[7],
        )
      )
        return;
      return {
        ...entries,
        [row.id]: {
          version: row.version + 1,
          values: row.v,
          by: account.name,
          userId: id,
          at: now,
        },
      };
    });
    if (!result.committed || !result.snapshot.exists())
      return error(
        "Duplicate or modified agreement. Reload and check the row.",
        409,
      );
    return NextResponse.json({ entries: result.snapshot.val() });
  } catch {
    return error("Agreement service unavailable.", 503);
  }
}
