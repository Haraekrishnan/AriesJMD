import { NextResponse } from "next/server";
import type { Reference } from "firebase-admin/database";
import {
  scryptSync,
  timingSafeEqual,
  randomBytes,
  createHash,
} from "node:crypto";
import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";

export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const valid = (s: unknown): s is string =>
  typeof s === "string" &&
  /^[A-Za-z0-9_-]{1,128}$/.test(s) &&
  !Object.hasOwn(Object.prototype, s);
export function encode(pass: string, salt = randomBytes(16).toString("hex")) {
  return { salt, digest: scryptSync(pass, salt, 64).toString("hex") };
}
export function matches(pass: string, c: any) {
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
export function database() {
  const key = process.env.AGREEMENT_SERVICE_ACCOUNT;
  if (!key) throw Error("Portal setup unavailable");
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
  return db;
}

export async function vendorLogin(
  root: Reference,
  email: string,
  password: string,
  staffToken?: string,
) {
  const desk = root.child("vendorDesk");
  const uid = hash(email.trim().toLowerCase()),
    now = Date.now();
  const user = (await desk.child("directory/users/" + uid).get()).val();
  if (!user) return null;
  const fail = (message: string, status: number) =>
    NextResponse.json({ message }, { status });
  if (!user.enabled) return fail("Invalid email or password", 401);
  const attempts = desk.child("attempts/" + uid);
  await attempts.get();
  if (
    !(
      await attempts.transaction((old) =>
        !old || old.start < now - 300000
          ? { start: now, count: 1 }
          : old.count >= 12
            ? undefined
            : { ...old, count: old.count + 1 },
      )
    ).committed
  )
    return fail("Try again in five minutes", 429);
  if (!matches(password, user)) return fail("Invalid email or password", 401);
  await attempts.remove();
  const secret = randomBytes(32).toString("hex");
  await desk.child("sessions/" + hash(secret)).set({
    uid,
    binding: hash(user.digest + user.version),
    until: now + 86400000,
  });
  if (staffToken) await root.child("roleSessions/" + hash(staffToken)).remove();
  const res = NextResponse.json({ ok: true, landing: "/vendor" });
  res.cookies.set("aries-vendor-session", secret, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: 86400,
  });
  res.cookies.set("aries-register-session", "", {
    path: "/api/agreements",
    maxAge: 0,
    httpOnly: true,
    secure: true,
  });
  return res;
}
