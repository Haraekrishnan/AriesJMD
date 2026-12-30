import { NextRequest, NextResponse } from "next/server";
import { randomBytes, randomInt, createHash } from "node:crypto";
import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { Resend } from "resend";
import { check } from "@/lib/agreement-sheet";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const valid = (s: unknown): s is string =>
  typeof s === "string" &&
  /^[A-Za-z0-9_-]{1,128}$/.test(s) &&
  !Object.hasOwn(Object.prototype, s);
const error = (message: string, status = 403) =>
  NextResponse.json({ message }, { status });
export async function POST(req: NextRequest) {
  if (
    req.headers.get("origin") !== req.nextUrl.origin ||
    !req.headers.get("content-type")?.includes("application/json")
  )
    return error("Invalid request");
  try {
    const { id, action, code, target, enabled, email, row, owner } =
      await req.json();
    const {
      AGREEMENT_ADMIN_ID: admin,
      AGREEMENT_ADMIN_EMAIL: mail,
      AGREEMENT_SERVICE_ACCOUNT: key,
      RESEND_API_KEY,
      GMAIL_USER,
    } = process.env;
    if (!admin || !mail || !key || !RESEND_API_KEY || !GMAIL_USER)
      return error("Agreement access is awaiting server setup.", 503);
    if (!valid(id)) return error("Invalid account");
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
    const root = db.ref("agreementPortal");
    const account = (await db.ref("users/" + id).get()).val();
    const grant =
      id === admin
        ? { email: mail, version: "admin", role: "Admin" }
        : (await root.child("grants/" + id).get()).val();
    if (
      !grant ||
      !account ||
      grant.email !== account.email ||
      grant.role !== account.role ||
      ["locked", "deactivated"].includes(account.status)
    )
      return error("Access restricted. Contact your portal administrator.");
    const now = Date.now(),
      challenge = root.child("codes/" + id),
      binding = hash(JSON.stringify([id, grant.email, grant.version]));
    if (action === "send") {
      const pin = String(randomInt(10000000, 100000000));
      const sent = await challenge.transaction((old) =>
        old?.at > now - 60000
          ? undefined
          : { at: now, tries: 0, digest: hash(binding + pin) },
      );
      if (!sent.committed)
        return error("Wait one minute before requesting another code.", 429);
      const result = await new Resend(RESEND_API_KEY).emails.send({
        from: "Aries Marine <" + GMAIL_USER + ">",
        to: grant.email,
        subject: "Agreement register verification",
        text:
          "Your verification code is " +
          pin +
          ". It expires in 5 minutes. Do not share this code.",
      });
      if (result.error) return error("Could not send code.", 503);
      return NextResponse.json({ sent: true });
    }
    if (action === "verify") {
      await challenge.get();
      const result = await challenge.transaction((old) =>
        !old || old.at < now - 300000 || old.tries >= 5
          ? undefined
          : old.digest === hash(binding + code)
            ? null
            : { ...old, tries: old.tries + 1 },
      );
      if (!result.committed || result.snapshot.exists())
        return error("Invalid or expired code.");
      const token = randomBytes(32).toString("hex");
      await root
        .child("sessions/" + id)
        .set({ digest: hash(token + binding), until: now + 28800000 });
      const res = NextResponse.json({ verified: true });
      res.cookies.set("aries-agreement", token, {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/api/agreements",
        maxAge: 28800,
      });
      return res;
    }
    const session = (await root.child("sessions/" + id).get()).val();
    if (
      !session ||
      session.until <= now ||
      session.digest !==
        hash((req.cookies.get("aries-agreement")?.value || "") + binding)
    )
      return error("Verify your email", 401);
    if (action === "logout") {
      await root.child("sessions/" + id).remove();
      return NextResponse.json({ ok: true });
    }
    if (action === "permissions" || action === "grant") {
      if (id !== admin) return error("Administrator required");
      if (action === "grant") {
        if (!valid(target) || target === admin || typeof enabled !== "boolean")
          return error("Invalid selection");
        const u = (await db.ref("users/" + target).get()).val();
        if (enabled && (!u || !email || email !== u.email))
          return error("Check the account email.");
        await root.update({
          ["grants/" + target]: enabled
            ? { email, role: u.role, version: randomBytes(16).toString("hex") }
            : null,
          ["sessions/" + target]: null,
          ["audit/" + root.push().key]: { target, enabled, at: now, by: id },
        });
      }
      return NextResponse.json({
        grants: (await root.child("grants").get()).val() || {},
        admin,
      });
    }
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
    await ref.get();
    const result = await ref.transaction((old) => {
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
    if (!result.committed)
      return error(
        "Duplicate or modified agreement. Reload and check the row.",
        409,
      );
    return NextResponse.json({ entries: result.snapshot.val() });
  } catch {
    return error("Agreement service unavailable.", 503);
  }
}
