"use client";
import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/auth-provider";
import { Button } from "@/components/ui/button";
export async function agreementRequest(id: string, action: string, body = {}) {
  const r = await fetch("/api/agreements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, id, action }),
  });
  const data = await r.json();
  if (!r.ok) throw Object.assign(new Error(data.message), { status: r.status });
  return data;
}
export function AgreementGate({
  id,
  admin = false,
  children,
}: {
  id: string;
  admin?: boolean;
  children: (data: any) => React.ReactNode;
}) {
  const [data, set] = useState<any>(null),
    [message, msg] = useState("Checking permissions…"),
    [verify, ask] = useState(false),
    [busy, wait] = useState(false);
  async function load() {
    try {
      set(await agreementRequest(id, admin ? "permissions" : "read"));
      ask(false);
    } catch (e: any) {
      if (e.status === 401 || e.status === 403) set(null);
      msg(e.message);
      ask(e.status === 401);
    }
  }
  useEffect(() => {
    void load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [id]);
  if (data) return <>{children(data)}</>;
  return (
    <div className="max-w-lg space-y-3 rounded-lg border bg-white p-5">
      <strong>Agreement Register</strong>
      <p role="status">{message}</p>
      {verify && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const code = new FormData(e.currentTarget).get("code");
            wait(true);
            try {
              await agreementRequest(id, "verify", { code });
              await load();
            } catch (e: any) {
              msg(e.message);
            } finally {
              wait(false);
            }
          }}
        >
          <Button
            disabled={busy}
            type="button"
            variant="outline"
            onClick={async () => {
              wait(true);
              try {
                await agreementRequest(id, "send");
                msg(
                  "Code sent to your approved email. Valid for five minutes.",
                );
              } catch (e: any) {
                msg(e.message);
              } finally {
                wait(false);
              }
            }}
          >
            Send email code
          </Button>
          <input
            className="rounded border px-2"
            required
            name="code"
            autoComplete="one-time-code"
            placeholder="8-digit code"
            pattern="[0-9]{8}"
          />
          <Button disabled={busy}>Verify</Button>
        </form>
      )}
    </div>
  );
}
export default function AgreementPermissions() {
  const { user, users } = useAuth();
  const [target, select] = useState(""),
    [version, bump] = useState(0),
    [message, msg] = useState(""),
    [busy, wait] = useState(false);
  if (user?.role !== "Admin") return null;
  return (
    <details className="rounded-lg border bg-white p-4">
      <summary className="cursor-pointer font-semibold">
        Agreement Register permissions
      </summary>
      <AgreementGate key={user.id + version} id={user.id} admin>
        {({ grants, admin }) => {
          const u = users.find((x) => x.id === target);
          return (
            <div className="mt-3 space-y-3">
              <p>
                Allow a team member to view, edit and export all agreements.
                Verify their email before granting access.
              </p>
              <select
                className="w-full rounded border p-2"
                value={target}
                onChange={(e) => {
                  select(e.target.value);
                  msg("");
                }}
              >
                <option value="">Choose a user</option>
                {users
                  .filter((x) => x.id !== admin)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {grants[x.id] ? "✓ " : ""}
                      {x.name} · {x.role} · {x.email}
                    </option>
                  ))}
                {Object.keys(grants)
                  .filter((k) => !users.some((x) => x.id === k))
                  .map((k) => (
                    <option key={k} value={k}>
                      ✓ {grants[k].email} (removed)
                    </option>
                  ))}
              </select>
              {target && (
                <Button
                  disabled={busy}
                  onClick={async () => {
                    const enabled = !grants[target];
                    if (
                      !confirm(
                        enabled
                          ? "Grant full agreement access to " + u?.email + "?"
                          : "Revoke access for " + grants[target].email + "?",
                      )
                    )
                      return;
                    wait(true);
                    try {
                      await agreementRequest(user.id, "grant", {
                        target,
                        enabled,
                        email: u?.email,
                      });
                      msg(enabled ? "Access granted." : "Access revoked.");
                      bump((x) => x + 1);
                    } catch (e: any) {
                      msg(e.message);
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  {grants[target] ? "Revoke access" : "Grant access"}
                </Button>
              )}
              <p role="status">{message}</p>
            </div>
          );
        }}
      </AgreementGate>
    </details>
  );
}
