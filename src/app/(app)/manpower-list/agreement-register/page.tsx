"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { ref, runTransaction, serverTimestamp } from "firebase/database";
import { rtdb } from "@/lib/rtdb";
import { useAuth } from "@/contexts/auth-provider";
import { useManpower } from "@/contexts/manpower-provider";
import { useGeneral } from "@/contexts/general-provider";
import { canManageLeave } from "@/lib/leave-register";
import {
  headers,
  applyCells,
  calculate,
  check,
  empty,
  exportSheet,
  matchPerson,
  range,
  dateValue,
  type Person,
} from "@/lib/agreement-sheet";
import css from "./grid.module.css";

type Row = {
  id: string;
  owner?: string;
  version: number;
  v: string[];
  audit?: string;
};
const blank = (): Row => ({ id: crypto.randomUUID(), version: 0, v: empty() });
const used = (r: Row) => r.v.some(Boolean);
export default function Page() {
  const { user } = useAuth();
  if (!user || !canManageLeave(user.role))
    return <p className="p-6">Agreement register access is restricted.</p>;
  return <Register key={user.id} actor={user} />;
}
function Register({ actor }: { actor: { id: string; name: string } }) {
  const { manpowerProfiles: people } = useManpower();
  const { projects } = useGeneral();
  const [pending, set] = useState<Row[]>([]);
  const [today, time] = useState(new Date()),
    [message, say] = useState(""),
    [busy, lock] = useState(false),
    [filter, select] = useState("All"),
    [query, search] = useState("");
  useEffect(() => {
    set([blank()]);
    const timer = setInterval(() => time(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    if (pending.some(used)) window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);
  const saved: Row[] = (people as Person[]).flatMap((p) =>
    Object.entries(p.agreements || {}).map(([id, a]) => ({
      id,
      owner: p.id,
      version: a.version,
      v: a.values,
      audit: a.by + " · " + new Date(a.at).toLocaleString(),
    })),
  );
  const dirty = new Set(pending.map((r) => r.id));
  const visible = saved
    .filter(
      (r) =>
        !dirty.has(r.id) &&
        (filter === "All" || calculate(r.v, today)[9] === filter) &&
        r.v.join(" ").toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => a.v[7].localeCompare(b.v[7]));
  const rows = [...pending, ...visible];
  function replace(i: number, r: Row) {
    set((prev) => prev.map((x, k) => (k === i ? r : x)));
  }
  function paste(e: React.ClipboardEvent<HTMLTableElement>) {
    const el = (e.target as HTMLElement).closest("td");
    if (!el || busy) return;
    e.preventDefault();
    const i = el.closest("tr")!.sectionRowIndex;
    try {
      const { rows: data, col } = range(
        e.clipboardData.getData("text/plain"),
        el.cellIndex,
      );
      if (i >= pending.length || col > 10) throw Error("Select a draft cell.");
      const next = pending.slice();
      data.forEach((values, n) => {
        const row = next[i + n] || blank();
        if (row.owner && (col <= 2 || data.length > 1))
          throw Error(
            "Use new rows for bulk paste. Existing employee IDs stay fixed.",
          );
        next[i + n] = {
          ...row,
          v: applyCells(row.v, col, values, people, projects),
        };
      });
      set(next);
      say("Pasted " + data.length + " rows. Review and save changes.");
    } catch (e) {
      say((e as Error).message);
    }
  }
  async function save() {
    const changes = pending.filter(used);
    const issues = changes.map((r) => check(r.v, people));
    if (issues.some(Boolean)) {
      say("Correct the highlighted rows before saving.");
      return;
    }
    lock(true);
    let count = 0;
    try {
      for (const row of changes) {
        const p = matchPerson(row.v, people)!;
        if (row.owner && row.owner !== p.id)
          throw Error("Employee changed. Reload the register.");
        const result = await runTransaction(
          ref(rtdb, "manpowerProfiles/" + p.id),
          (current: Person | null) => {
            if (!current) return current;
            const entries = current.agreements || {};
            if ((entries[row.id]?.version ?? 0) !== row.version) return;
            if (
              Object.entries(entries).some(
                ([key, a]) =>
                  key !== row.id &&
                  a.values[6] === row.v[6] &&
                  a.values[7] === row.v[7],
              )
            )
              return;
            return {
              ...current,
              agreements: {
                ...entries,
                [row.id]: {
                  values: row.v,
                  version: row.version + 1,
                  by: actor.name,
                  userId: actor.id,
                  at: serverTimestamp(),
                },
              },
            };
          },
          { applyLocally: false },
        );
        if (!result.committed || !result.snapshot.exists())
          throw Error(
            row.v[1] +
              " has a duplicate agreement, changed record or missing profile.",
          );
        count++;
        set((prev) => prev.filter((x) => x.id !== row.id));
      }
      say("Saved " + count + " agreement(s).");
      select("All");
      search("");
    } catch (e) {
      say("Saved " + count + ". " + (e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function download() {
    try {
      const bytes = await exportSheet(
        rows.filter(used).map((r) => r.v),
        today,
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([bytes], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
      );
      a.download = "JMD-Agreements.xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch {
      say("Excel export failed. Please retry.");
    }
  }
  return (
    <main className={css.page}>
      <p role="alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-amber-950">
        Use sample data only. Do not enter real employee agreement details until database access is restricted.
      </p>
      <Link href="/manpower-list">← Manpower list</Link>
      <div className={css.bar}>
        <h1>Agreement Register</h1>
        <button onClick={download}>Download Excel</button>
        {[1, 10].map((n) => (
          <button
            key={n}
            disabled={busy}
            onClick={(e) => {
              set((prev) => [...Array.from({ length: n }, blank), ...prev]);
              e.currentTarget
                .closest("main")
                ?.querySelector("table")
                ?.parentElement?.scrollTo(0, 0);
            }}
          >
            + {n === 1 ? "Add row" : "10 rows"}
          </button>
        ))}
        <button disabled={busy || !pending.some(used)} onClick={save}>
          {busy
            ? "Saving…"
            : "Save changes (" + pending.filter(used).length + ")"}
        </button>
      </div>
      <div className={css.bar}>
        {["All", "Expired", "Expiring Soon", "Active"].map((status) => (
          <button
            key={status}
            aria-pressed={filter === status}
            onClick={() => select(status)}
          >
            {status}{" "}
            {
              saved.filter(
                (r) => status === "All" || calculate(r.v, today)[9] === status,
              ).length
            }
          </button>
        ))}
        <input
          placeholder="Search saved agreements"
          aria-label="Search saved agreements"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <p>
        Paste Excel rows into Employee Name. Enter moves down and Tab moves
        across. Expiring Soon includes the next 30 days. Save edits before
        leaving.
      </p>
      <p role="status">{message}</p>
      {[1, 2].map((k) => (
        <datalist key={k} id={"people" + k}>
          {people.map((p) => (
            <option key={p.id} value={k === 1 ? p.name : p.employeeCode}>
              {k === 1 ? p.employeeCode : p.name}
            </option>
          ))}
        </datalist>
      ))}
      <div className={css.scroll}>
        <table
          onPaste={paste}
          onKeyDown={(e) => {
            const input = e.target as HTMLInputElement;
            if (
              input.tagName !== "INPUT" ||
              !["Enter", "ArrowUp", "ArrowDown"].includes(e.key)
            )
              return;
            if (input.list && e.key !== "Enter") return;
            e.preventDefault();
            const cell = input.closest("td")!,
              index =
                cell.closest("tr")!.sectionRowIndex +
                (e.shiftKey || e.key === "ArrowUp" ? -1 : 1);
            if (index === pending.length) set((prev) => [...prev, blank()]);
            const table = e.currentTarget;
            requestAnimationFrame(() =>
              table.tBodies[0].rows[index]?.cells[cell.cellIndex]
                .querySelector("input")
                ?.focus(),
            );
          }}
        >
          <thead>
            <tr>
              {[...headers, "Actions"].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const edit = i < pending.length,
                v = calculate(r.v, today),
                error = edit && used(r) ? check(v, people) : "";
              return (
                <tr key={r.id} data-status={v[9]} title={r.audit}>
                  {v.map((value, j) => (
                    <td key={j}>
                      {j === 0 ? (
                        i + 1
                      ) : edit && j !== 8 && j !== 9 && !(r.owner && j <= 2) ? (
                        <input
                          aria-label={headers[j]}
                          disabled={busy}
                          list={j <= 2 ? "people" + j : undefined}
                          placeholder={j >= 5 && j <= 7 ? "DD-MMM-YY" : ""}
                          value={value}
                          onChange={(e) => {
                            const copy = r.v.slice();
                            copy[j] = e.target.value;
                            if (j <= 2) copy[3 - j] = "";
                            replace(i, { ...r, v: copy });
                          }}
                          onBlur={(e) => {
                            if (j <= 2 && e.target.value && !r.v[3 - j])
                              replace(i, {
                                ...r,
                                v: applyCells(
                                  r.v,
                                  j,
                                  [e.target.value],
                                  people,
                                  projects,
                                ),
                              });
                            else if (j >= 5 && j <= 7 && dateValue(value)) {
                              const copy = r.v.slice();
                              copy[j] = dateValue(value);
                              replace(i, { ...r, v: copy });
                            }
                          }}
                        />
                      ) : j >= 5 && j <= 7 && value ? (
                        value.split("-").reverse().join("/")
                      ) : (
                        value
                      )}
                    </td>
                  ))}
                  <td>
                    {error && <small>{error}</small>}
                    <button
                      disabled={busy}
                      onClick={(e) =>
                        edit
                          ? set((prev) => prev.filter((x) => x.id !== r.id))
                          : (set((prev) => [r, ...prev]),
                            e.currentTarget
                              .closest("table")
                              ?.parentElement?.scrollTo(0, 0))
                      }
                    >
                      {edit ? "Discard" : "Edit"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
