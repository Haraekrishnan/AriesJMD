"use client";
import { useState, useEffect } from "react";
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

  children,
}: {
  id: string;

  children: (data: any) => React.ReactNode;
}) {
  const [data, set] = useState<any>(null),
    [message, msg] = useState("Checking permissions…");
  async function load() {
    try {
      set(await agreementRequest(id, "read"));
    } catch (e: any) {
      if (e.status === 401 || e.status === 403) set(null);
      msg(e.message);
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
    </div>
  );
}
