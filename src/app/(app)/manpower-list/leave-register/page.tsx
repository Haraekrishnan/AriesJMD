"use client";
import { useEffect, useMemo, useState } from "react";
import { ref, push, runTransaction, serverTimestamp } from "firebase/database";
import {
  LockKeyhole,
  LockKeyholeOpen,
  History,
  Plus,
  Check,
} from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-provider";
import { useManpower } from "@/contexts/manpower-provider";
import { rtdb } from "@/lib/rtdb";
import {
  canManageLeave,
  fields,
  days,
  endFor,
  saveLeave,
  type Fields,
  type RegisterLeave,
} from "@/lib/leave-register";
import type { ManpowerProfile } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import styles from "./sheet.module.css";

type Row = Fields & {
  id: string;
  employee: string;
  original?: RegisterLeave;
  profileId?: string;
};
const blank = (): Row => ({
  id: push(ref(rtdb, "manpowerProfiles")).key!,
  employee: "",
  leaveType: "Annual",
  start: "",
  end: "",
  remarks: "",
});
const stamp = (time: number) =>
  new Date(time).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const label = (p: ManpowerProfile) =>
  p.name + " · " + (p.employeeCode || p.hardCopyFileNo || p.id.slice(-6));
export default function LeaveRegister() {
  const { user } = useAuth();
  if (!user || !canManageLeave(user.role))
    return (
      <p className="p-6">
        Leave register access is restricted to Admin, Project Coordinators and
        Document Controllers.
      </p>
    );
  return <Sheet key={user.id} actor={user} />;
}
function Sheet({
  actor,
}: {
  actor: { id: string; role: string; name: string };
}) {
  const { manpowerProfiles } = useManpower();
  const [drafts, setDrafts] = useState<Row[]>([]),
    [edits, setEdits] = useState<Record<string, Row>>({});
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState<Row | null>(null),
    [log, setLog] = useState<Row | null>(null);
  const storage = "leave-drafts-v1:" + actor.id;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storage) || "[]");
      setDrafts(Array.isArray(saved) && saved.length ? saved : [blank()]);
    } catch {
      setDrafts([blank()]);
    }
    setReady(true);
  }, [storage]);
  useEffect(() => {
    if (ready)
      try {
        sessionStorage.setItem(storage, JSON.stringify(drafts));
      } catch {
        setMessage(
          "Drafts cannot be saved in this tab. Confirm before leaving.",
        );
      }
  }, [ready, drafts, storage]);
  const people = useMemo(
    () => [...manpowerProfiles].sort((a, b) => a.name.localeCompare(b.name)),
    [manpowerProfiles],
  );
  const options = useMemo(() => {
    const counts = new Map<string, number>();
    people.forEach((p) =>
      counts.set(label(p), (counts.get(label(p)) || 0) + 1),
    );
    return new Map(
      people.map(
        (p) =>
          [
            label(p) + (counts.get(label(p))! > 1 ? " · " + p.id : ""),
            p,
          ] as const,
      ),
    );
  }, [people]);
  const saved = useMemo(
    () =>
      Array.from(options)
        .flatMap(([employee, p]) =>
          Object.entries(p.leaveHistory || {}).flatMap(([id, l]) => {
            const original = l as RegisterLeave;
            return original?.register
              ? [
                  {
                    employee,
                    id,
                    profileId: p.id,
                    original,
                    ...fields(original),
                  },
                ]
              : [];
          }),
        )
        .sort(
          (a, b) =>
            b.original.register!.updatedAt - a.original.register!.updatedAt,
        ),
    [options],
  );
  const rows: Row[] = [...drafts, ...saved.map((r) => edits[r.id] || r)].filter(
    (r) => {
      const locked = !!r.original && !edits[r.id];
      return (
        (filter === "All" || (filter === "Locked") === locked) &&
        [
          r.employee,
          r.remarks,
          r.leaveType,
          r.original?.register?.enteredName,
          r.start,
          r.end,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase().trim())
      );
    },
  );
  function add(n: number) {
    setFilter("All");
    setQuery("");
    setDrafts((prev) => [...Array.from({ length: n }, blank), ...prev]);
    document.getElementById("sheet-scroll")?.scrollTo(0, 0);
  }
  function patch(row: Row, data: Partial<Row>) {
    if (row.original)
      setEdits((prev) => ({ ...prev, [row.id]: { ...row, ...data } }));
    else
      setDrafts((prev) =>
        prev.map((r) => (r.id === row.id ? { ...r, ...data } : r)),
      );
  }
  function discard(r: Row) {
    if (r.original)
      setEdits((prev) => {
        const copy = { ...prev };
        delete copy[r.id];
        return copy;
      });
    else setDrafts((prev) => prev.filter((d) => d.id !== r.id));
  }
  async function commit() {
    if (!confirm || busy) return;
    const row = confirm,
      p = options.get(row.employee);
    if (!p || (row.profileId && row.profileId !== p.id)) {
      setError("Select a valid employee from the list.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const target = ref(rtdb, "manpowerProfiles/" + p.id),
        eventId = push(target).key!;
      const data: Fields = {
        leaveType: row.leaveType,
        start: row.start,
        end: row.end,
        remarks: row.remarks,
      };
      const result = await runTransaction(
        target,
        (current) => {
          if (
            !current ||
            current.name !== p.name ||
            current.employeeCode !== p.employeeCode ||
            current.status !== p.status
          )
            return;
          return saveLeave(
            current,
            row.id,
            actor,
            data,
            row.original,
            eventId,
            serverTimestamp() as unknown as number,
          );
        },
        { applyLocally: false },
      );
      if (!result.committed)
        throw Error(
          "Profile changed or unavailable. Refresh and check the employee.",
        );
      discard(row);
      setConfirm(null);
      setMessage(p.name + " · Leave confirmed and locked. Profile updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm leave.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.page}>
      <div className={styles.bar}>
        <div>
          <Link href="/manpower-list" className="text-blue-700">
            ← Manpower list
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">Leave register</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => add(10)}>+ 10 rows</button>
          <button className={styles.primary} onClick={() => add(1)}>
            <Plus size={15} />
            Add row
          </button>
        </div>
      </div>
      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className={styles.bar}>
          <div className="flex flex-wrap gap-2">
            {["All", "Drafts", "Locked"].map((v) => (
              <button
                key={v}
                aria-pressed={filter === v}
                onClick={() => setFilter(v)}
              >
                {v}{" "}
                {v === "All"
                  ? saved.length + drafts.length
                  : v === "Locked"
                    ? saved.length - Object.keys(edits).length
                    : drafts.length + Object.keys(edits).length}
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Search leave register"
            placeholder="Search name, code, date or remarks"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <p className="border-y bg-blue-50 px-4 py-2 text-xs text-blue-950">
          New drafts stay in this tab until confirmed. Days include both dates.
          Unlock to correct a saved row. Changes apply only after
          reconfirmation.
        </p>
        {message && (
          <p role="status" className="px-4 py-2 text-sm text-emerald-800">
            {message}
          </p>
        )}
        <datalist id="employees">
          {Array.from(options.keys()).map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <div id="sheet-scroll" className={styles.scroll}>
          <table>
            <thead>
              <tr>
                {[
                  "#",
                  "Employee • Code",
                  "Leave type",
                  "Start date",
                  "End date",
                  "Days",
                  "Remarks",
                  "Entered by",
                  "Last update",
                  "Action",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const meta = r.original?.register,
                  locked = !!meta && !edits[r.id],
                  n = days(r.start, r.end);
                return (
                  <tr key={r.id}>
                    <td>{i + 1}</td>
                    <td>
                      {meta ? (
                        r.employee
                      ) : (
                        <input
                          aria-label="Employee"
                          placeholder="Type or select employee"
                          list="employees"
                          value={r.employee}
                          onChange={(e) =>
                            patch(r, { employee: e.target.value })
                          }
                        />
                      )}
                    </td>
                    <td>
                      {locked ? (
                        r.leaveType
                      ) : (
                        <select
                          aria-label="Leave type"
                          value={r.leaveType}
                          onChange={(e) =>
                            patch(r, {
                              leaveType: e.target.value as Row["leaveType"],
                            })
                          }
                        >
                          <option>Annual</option>
                          <option>Emergency</option>
                        </select>
                      )}
                    </td>
                    {(["start", "end"] as const).map((k) => (
                      <td key={k}>
                        {locked ? (
                          r[k]
                        ) : (
                          <input
                            aria-label={k + " date"}
                            type="date"
                            value={r[k]}
                            onChange={(e) => patch(r, { [k]: e.target.value })}
                          />
                        )}
                      </td>
                    ))}
                    <td>
                      {locked ? (
                        n
                      ) : (
                        <input
                          aria-label="Duration in days"
                          type="number"
                          min={1}
                          max={36500}
                          disabled={!r.start}
                          value={n || ""}
                          onChange={(e) =>
                            patch(r, {
                              end: endFor(r.start, Number(e.target.value)),
                            })
                          }
                        />
                      )}
                    </td>
                    <td>
                      {locked ? (
                        r.remarks || "—"
                      ) : (
                        <input
                          aria-label="Remarks"
                          maxLength={1000}
                          value={r.remarks}
                          onChange={(e) =>
                            patch(r, { remarks: e.target.value })
                          }
                        />
                      )}
                    </td>
                    <td>
                      {meta ? (
                        <>
                          {meta.enteredName}
                          <small>{stamp(meta.enteredAt)}</small>
                        </>
                      ) : (
                        actor.name
                      )}
                    </td>
                    <td>
                      {meta ? (
                        <button
                          className={styles.history}
                          onClick={() => setLog(r)}
                        >
                          <History size={14} />
                          <span>
                            {meta.updatedName}
                            <small>{stamp(meta.updatedAt)}</small>
                          </span>
                        </button>
                      ) : (
                        "Draft"
                      )}
                    </td>
                    <td>
                      {locked ? (
                        <button
                          disabled={r.original?.status === "Cancelled"}
                          onClick={() => {
                            setFilter("All");
                            patch(r, {});
                            setMessage(
                              "Correction open for " +
                                r.employee +
                                ". The saved leave remains active until confirmed.",
                            );
                          }}
                        >
                          <LockKeyholeOpen size={14} />
                          {r.original?.status === "Cancelled"
                            ? "Cancelled"
                            : "Unlock"}
                        </button>
                      ) : (
                        <div className="flex gap-1">
                          <button
                            title={meta ? "Cancel correction" : "Remove draft"}
                            aria-label={
                              meta ? "Cancel correction" : "Remove draft"
                            }
                            onClick={() => discard(r)}
                          >
                            ×
                          </button>
                          <button
                            className={styles.primary}
                            onClick={() => {
                              setError("");
                              setConfirm(r);
                            }}
                          >
                            <Check size={14} />
                            Confirm
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && (
            <p className="p-8 text-center">
              No matching entries. Add a row or change the filter.
            </p>
          )}
        </div>
      </section>
      <Dialog
        open={!!confirm}
        onOpenChange={(v) => {
          if (!v && !busy) setConfirm(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm leave and lock row?</DialogTitle>
            <DialogDescription>
              This updates the selected employee’s leave history. Current leave
              changes a working employee’s status to On Leave. Future leave
              stays scheduled.
            </DialogDescription>
          </DialogHeader>
          {confirm && (
            <div className="rounded-lg bg-slate-50 p-4">
              <strong>{confirm.employee || "Select an employee"}</strong>
              <p>
                {confirm.leaveType} · {confirm.start} – {confirm.end} ·{" "}
                {days(confirm.start, confirm.end)} days
              </p>
              <p className="break-words">{confirm.remarks}</p>
            </div>
          )}
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-4">
            <button disabled={busy} onClick={() => setConfirm(null)}>
              Cancel
            </button>
            <button className={styles.primary} disabled={busy} onClick={commit}>
              <LockKeyhole size={14} />
              {busy ? "Saving…" : "Confirm & lock"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!log} onOpenChange={() => setLog(null)}>
        <DialogContent className="max-h-[85dvh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Leave history</DialogTitle>
            <DialogDescription>{log?.employee}</DialogDescription>
          </DialogHeader>
          {Object.values(log?.original?.register?.events || {})
            .reverse()
            .map((e, i) => (
              <section key={i} className="border-t pt-3 text-sm">
                <strong>
                  {e.action} · {e.name}
                </strong>
                <p>{stamp(e.at)}</p>
                <p>
                  {e.values.leaveType} · {e.values.start} – {e.values.end}
                </p>
                <p className="break-words">{e.values.remarks}</p>
              </section>
            ))}
        </DialogContent>
      </Dialog>
    </div>
  );
}
