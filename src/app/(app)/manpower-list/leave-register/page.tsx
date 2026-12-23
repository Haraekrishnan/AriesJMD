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
import { useGeneral } from "@/contexts/general-provider";
import {
  headings,
  pasteRows,
  workbook,
  display,
  profileValues,
  type SheetFields,
} from "@/lib/leave-sheet";
import styles from "./sheet.module.css";

type Row = SheetFields & {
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
  const { projects } = useGeneral();
  const [paste, setPaste] = useState(false),
    [clipboard, setClipboard] = useState(""),
    [pasteError, setPasteError] = useState(""),
    [exporting, setExporting] = useState(false);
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
                    ...profileValues(p, projects),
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
    [options, projects],
  );
  const rows: Row[] = [...drafts, ...saved.map((r) => edits[r.id] || r)].filter(
    (r) => {
      const locked = !!r.original && !edits[r.id];
      return (
        (filter === "All" || (filter === "Locked") === locked) &&
        [
          r.employee,
          r.remarks,
          r.area,
          r.mobile,
          r.designation,
          r.reason,
          r.leaveStatus,
          r.rejoin,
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
  function importRows(text: string) {
    try {
      const values = pasteRows(text, options, projects);
      const inserted = values.map((value) => ({ ...blank(), ...value }));
      setDrafts((prev) => [...inserted, ...prev.filter(used)]);
      setFilter("All");
      setQuery("");
      setPaste(false);
      setClipboard("");
      setPasteError("");
      const flagged = inserted.filter(
        (r) => r.sourceDays || Object.keys(r.issues || {}).length,
      ).length;
      setMessage(
        values.length +
          " draft rows added. " +
          flagged +
          " need review. Check leave types before confirming.",
      );
      document.getElementById("sheet-scroll")?.scrollTo(0, 0);
    } catch (e) {
      setPaste(true);
      setClipboard(text);
      setPasteError(e instanceof Error ? e.message : "Check the pasted rows.");
    }
  }
  function used(r: Row) {
    return !!(
      r.employee ||
      r.start ||
      r.end ||
      r.remarks ||
      r.reason ||
      r.joined ||
      r.mobile ||
      r.area ||
      r.designation ||
      r.leaveStatus ||
      r.rejoin ||
      r.sourceDays ||
      Object.keys(r.issues || {}).length ||
      r.leaveType !== "Annual"
    );
  }
  async function download() {
    setExporting(true);
    try {
      const values = rows.filter(used).map((r, i) => {
        const meta = r.original?.register;
        return [
          i + 1,
          options.get(r.employee)?.name || r.employee,
          r.area || "",
          r.designation || "",
          r.issues?.joined || display(r.joined),
          r.sourceDays || days(r.start, r.end) || "",
          r.mobile || "",
          r.issues?.period || [display(r.start), display(r.end)].join(" to "),
          r.reason || "",
          r.leaveStatus || "",
          r.issues?.rejoin || display(r.rejoin),
          r.remarks,
          r.issues?.leaveType || r.leaveType,
          options.get(r.employee)?.employeeCode || "",
          meta?.enteredName || actor.name,
          meta ? stamp(meta.enteredAt) : "",
          meta?.updatedName || "",
          meta ? stamp(meta.updatedAt) : "",
          r.original?.status === "Cancelled"
            ? "Cancelled"
            : meta && !edits[r.id]
              ? "Locked"
              : "Draft",
        ];
      });
      const data = await workbook(values);
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(data)], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "JMD-Leave-Register.xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setMessage("Excel export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  }
  async function commit() {
    if (!confirm || busy) return;
    const row = confirm,
      p = options.get(row.employee);
    if (!p || (row.profileId && row.profileId !== p.id)) {
      setError("Select a valid employee from the list.");
      return;
    }
    if (row.sourceDays || Object.keys(row.issues || {}).length) {
      setError("Resolve the highlighted Excel values first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const target = ref(rtdb, "manpowerProfiles/" + p.id),
        eventId = push(target).key!;
      const data: Fields = {
        area: row.area || "",
        designation: row.designation || "",
        joined: row.joined || "",
        mobile: row.mobile || "",
        reason: row.reason || "",
        leaveStatus: row.leaveStatus || "",
        rejoin: row.rejoin || "",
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
    <div
      className={styles.page}
      onPaste={(e) => {
        const text = e.clipboardData.getData("text/plain");
        if (text.includes("\t") && !confirm && !log && !paste) {
          e.preventDefault();
          importRows(text);
        }
      }}
    >
      <div className={styles.bar}>
        <div>
          <Link href="/manpower-list" className="text-blue-700">
            ← Manpower list
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">Leave register</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setPasteError("");
              setPaste(true);
            }}
          >
            Paste from Excel
          </button>
          <button onClick={download} disabled={exporting}>
            {exporting ? "Preparing…" : "Download Excel"}
          </button>
          <button onClick={() => add(10)}>+ 10 rows</button>
          <button className={styles.primary} onClick={() => add(1)}>
            <Plus size={15} />
            Add row
          </button>
        </div>
      </div>
      <Dialog open={paste} onOpenChange={setPaste}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Paste from Excel</DialogTitle>
            <DialogDescription>
              Copy columns A–L (SR No. through Remark) or B–L (Name through
              Remark), with or without headings. Use day/month/year dates.
              Annual is the default unless Emergency is specified. Re Join is
              the actual return date.
            </DialogDescription>
          </DialogHeader>
          <textarea
            className="w-full rounded border p-3 text-sm"
            aria-label="Excel rows"
            placeholder="Paste Excel rows here"
            rows={7}
            value={clipboard}
            onChange={(e) => setClipboard(e.target.value)}
          />
          {pasteError && (
            <p role="alert" className="text-red-700">
              {pasteError}
            </p>
          )}
          <button
            className={styles.primary}
            disabled={!clipboard.trim()}
            onClick={() => importRows(clipboard)}
          >
            Add as drafts
          </button>
        </DialogContent>
      </Dialog>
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
          Use Paste from Excel or press Ctrl+V in a cell. Drafts stay in this
          tab. Excel exports the filtered rows. Days include both dates. Unlock
          to correct a saved row. Changes apply only after reconfirmation.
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
                  ...headings.slice(0, 13),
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
                function change(data: Partial<Row>, key: string) {
                  const issues = { ...r.issues };
                  delete issues[key];
                  patch(r, {
                    ...data,
                    issues,
                    ...(key === "period" ? { sourceDays: "" } : {}),
                  });
                }
                function cell(
                  key:
                    | "area"
                    | "designation"
                    | "joined"
                    | "mobile"
                    | "reason"
                    | "leaveStatus"
                    | "rejoin"
                    | "remarks",
                  title: string,
                  date = false,
                ) {
                  return (
                    <td>
                      {locked ? (
                        (date ? display(r[key]) : r[key]) || "—"
                      ) : (
                        <>
                          <input
                            aria-label={title}
                            type={date ? "date" : "text"}
                            maxLength={1000}
                            value={r[key] || ""}
                            onChange={(e) =>
                              change({ [key]: e.target.value }, key)
                            }
                          />
                          {r.issues?.[key] && (
                            <button
                              className={styles.warn}
                              onClick={() => change({ [key]: "" }, key)}
                            >
                              Invalid {r.issues[key]} · clear
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  );
                }
                return (
                  <tr key={r.id}>
                    <td>{i + 1}</td>
                    <td>
                      {meta ? (
                        r.employee
                      ) : (
                        <>
                          <input
                            aria-label="Employee"
                            placeholder="Type or select employee"
                            list="employees"
                            value={r.employee}
                            onChange={(e) => {
                              const employee = e.target.value,
                                p = options.get(employee);
                              const fill: Partial<Fields> = p
                                ? profileValues(p, projects)
                                : {};
                              if (p && r.issues?.employee) {
                                Object.assign(fill, {
                                  area: r.area || fill.area,
                                  designation:
                                    r.designation || fill.designation,
                                  joined: r.joined || fill.joined,
                                  mobile: r.mobile || fill.mobile,
                                });
                              }
                              if (p) change({ employee, ...fill }, "employee");
                              else patch(r, { employee });
                            }}
                          />
                          {(r.issues?.employee ||
                            (r.employee && !options.has(r.employee))) && (
                            <small className={styles.warn}>
                              Select a matching employee
                            </small>
                          )}
                        </>
                      )}
                    </td>
                    {cell("area", "Area of work")}
                    {cell("designation", "Designation")}
                    {cell("joined", "Joining date", true)}
                    <td>
                      {locked ? (
                        n
                      ) : (
                        <>
                          <input
                            aria-label="Duration in days"
                            type="number"
                            min={1}
                            max={36500}
                            disabled={!r.start}
                            value={n || ""}
                            onChange={(e) =>
                              change(
                                {
                                  end: endFor(r.start, Number(e.target.value)),
                                },
                                "period",
                              )
                            }
                          />
                          {r.sourceDays && (
                            <div className={styles.warn}>
                              Excel: {r.sourceDays}
                              <button
                                onClick={() => patch(r, { sourceDays: "" })}
                              >
                                Keep dates
                              </button>
                              {endFor(r.start, Number(r.sourceDays)) && (
                                <button
                                  onClick={() =>
                                    change(
                                      {
                                        end: endFor(
                                          r.start,
                                          Number(r.sourceDays),
                                        ),
                                      },
                                      "period",
                                    )
                                  }
                                >
                                  Use days
                                </button>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    {cell("mobile", "Mobile number")}
                    <td>
                      {locked ? (
                        display(r.start) + " – " + display(r.end)
                      ) : (
                        <>
                          <div className="flex items-center gap-1">
                            {(["start", "end"] as const).map((k) => (
                              <input
                                key={k}
                                type="date"
                                aria-label={k + " date"}
                                value={r[k]}
                                onChange={(e) =>
                                  change({ [k]: e.target.value }, "period")
                                }
                              />
                            ))}
                          </div>
                          {r.issues?.period && (
                            <small className={styles.warn}>
                              Check dates · {r.issues.period}
                            </small>
                          )}
                        </>
                      )}
                    </td>
                    {cell("reason", "Reason")}
                    {cell("leaveStatus", "Status")}
                    {cell("rejoin", "Actual rejoining date", true)}
                    {cell("remarks", "Remarks")}
                    <td>
                      {locked ? (
                        r.leaveType
                      ) : (
                        <>
                          <select
                            aria-label="Leave type"
                            value={r.issues?.leaveType ? "" : r.leaveType}
                            onChange={(e) =>
                              change(
                                {
                                  leaveType: e.target
                                    .value as Fields["leaveType"],
                                },
                                "leaveType",
                              )
                            }
                          >
                            {r.issues?.leaveType && (
                              <option value="">Choose type</option>
                            )}
                            <option>Annual</option>
                            <option>Emergency</option>
                          </select>
                          {r.issues?.leaveType && (
                            <small className={styles.warn}>
                              {r.issues.leaveType}
                            </small>
                          )}
                        </>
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
              This updates the selected employee’s leave history. Re Join
              records an actual return. Status is a register note. The
              employment status follows the leave dates.
            </DialogDescription>
          </DialogHeader>
          {confirm && (
            <div className="rounded-lg bg-slate-50 p-4">
              <p>
                {confirm.area} · {confirm.designation}
              </p>
              <p>
                {confirm.reason} {confirm.leaveStatus}
              </p>
              {confirm.rejoin && (
                <p>Actual return: {display(confirm.rejoin)}</p>
              )}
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
                <p>
                  {e.values.area} {e.values.designation} {e.values.reason}{" "}
                  {e.values.leaveStatus} {display(e.values.rejoin)}
                </p>
                <p className="break-words">{e.values.remarks}</p>
              </section>
            ))}
        </DialogContent>
      </Dialog>
    </div>
  );
}
