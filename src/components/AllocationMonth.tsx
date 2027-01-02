"use client";
import { useState } from "react";
import "./allocation-month.css";
type Row = Record<string, any>;
const marks: Record<string, string> = {
  "On duty": "D",
  "Weekly off": "O",
  Maintenance: "M",
  Standby: "S",
  Completed: "D",
  Allocated: "A",
  "Off duty": "O",
  Unavailable: "U",
};
const quick = ["On duty", "Weekly off", "Maintenance", "Standby"];
const rupees = (n: number) =>
  n.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
  });
export function fromSupplier(data: Row) {
  return data.summaries.map((s: Row) => ({
    ...s,
    site: data.profile.area,
    log: data.days.filter((d: Row) => d.asset === s.id),
    invoice: data.files.find(
      (f: Row) =>
        f.asset === s.id && f.kind === "Proforma" && f.status !== "Returned",
    ),
  }));
}
export function fromQueue(orgs: Row[]) {
  return orgs.flatMap((o) =>
    Object.entries({ ...o.history, ...o.assets }).map(([id, label]) => ({
      id,
      label,
      org: o.id,
      supplier: o.name,
      site: o.area,
      log: (o.days || []).filter((d: Row) => d.asset === id),
      invoice: o.files.find(
        (f: Row) =>
          f.asset === id && f.kind === "Proforma" && f.status !== "Returned",
      ),
    })),
  );
}
export default function AllocationMonth({
  month,
  rows,
  query = "",
  edit,
  save,
  inspect,
}: {
  month: string;
  rows: Row[];
  query?: string;
  edit?: (r: Row, day: string) => void;
  save?: (fields: Row) => Promise<boolean>;
  inspect?: (r: Row, day: string) => void;
}) {
  const [site, plant] = useState(""),
    [part, range] = useState(0),
    [selection, select] = useState({ key: "", day: "" }),
    [saving, setSaving] = useState(false);
  const key = (r: Row) => JSON.stringify([r.org, r.id]);
  const [year, m] = month.split("-").map(Number);
  const dates = Array.from(
    { length: new Date(year, m, 0).getDate() },
    (_, i) => ({
      n: i + 1,
      day: month + "-" + String(i + 1).padStart(2, "0"),
      weekday: new Date(year, m - 1, i + 1).getDay(),
    }),
  ).filter((x) => !part || (part === 1 ? x.n <= 15 : x.n > 15));
  const sites = Array.from(
    new Set<string>(
      rows.flatMap((r) =>
        [r.site, ...r.log.map((d: Row) => d.site)].filter(Boolean),
      ),
    ),
  ).sort();
  const visible = rows.filter(
    (r) =>
      (!site || site === r.site || r.log.some((d: Row) => d.site === site)) &&
      [
        r.label,
        r.driver,
        r.site,
        r.supplier,
        ...r.log.flatMap((d: Row) => [
          d.driver,
          d.site,
          d.note,
          d.day,
          d.status,
          d.actor,
        ]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const current = visible.find((r) => key(r) === selection.key),
    day = selection.day;
  const record = current?.log.find((d: Row) => d.day === day);
  const locked = !!(current?.complete || current?.invoice);
  const amounts = visible
    .map((r) => r.invoice?.amount)
    .filter((v) => typeof v === "number");
  async function mark(status: string) {
    if (!current || locked || !save || saving || record?.status === status)
      return;
    if (
      record &&
      !confirm(
        "Change " +
          current.label +
          " on " +
          day +
          " from " +
          record.status +
          " to " +
          status +
          "? Existing readings and notes will be kept.",
      )
    )
      return;
    setSaving(true);
    try {
      await save({
        asset: current.id,
        day,
        status,
        site: record?.site || current.site || "",
        driver: record?.driver ?? current.driver ?? "",
        start: record?.start ?? "",
        end: record?.end ?? "",
        note: record?.note ?? "",
      });
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="amGrid">
      <div className="amTools">
        <strong>
          Daily allocation ·{" "}
          {new Date(year, m - 1, 1).toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
          })}
        </strong>
        <select
          aria-label="Plant filter"
          value={site}
          onChange={(e) => {
            plant(e.target.value);
            select({ key: "", day: "" });
          }}
        >
          <option value="">All plants</option>
          {sites.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Day range"
          value={part}
          onChange={(e) => {
            range(+e.target.value);
            select({ key: "", day: "" });
          }}
        >
          <option value="0">Full month</option>
          <option value="1">1–15</option>
          <option value="2">16–end</option>
        </select>
      </div>
      <div className="amTools" aria-live="polite">
        {current ? (
          <>
            <strong>
              {current.label} · {day} · {record?.status || "Unmarked"}
            </strong>
            {save &&
              !locked &&
              quick.map((s) => (
                <button
                  type="button"
                  key={s}
                  data-mark={marks[s]}
                  disabled={saving || record?.status === s}
                  onClick={() => mark(s)}
                >
                  {marks[s]} · {s}
                </button>
              ))}
            {edit && !locked && (
              <button type="button" onClick={() => edit(current, day)}>
                Edit duty details
              </button>
            )}
            {locked && save && <b>Sheet locked</b>}
            <div className="amDetails">
              {[
                record?.site || current.site,
                record?.driver || current.driver,
                record?.start && "Start " + record.start + " km",
                record?.end && "End " + record.end + " km",
                record?.note,
                record?.actor,
                record?.at && new Date(record.at).toLocaleString("en-IN"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </>
        ) : (
          <span>
            {save
              ? "Select a day, then choose a duty code to save it or edit the details."
              : "Read only · Select a day to inspect readings, remarks and who recorded it."}{" "}
            Duty totals cover the full month.
          </span>
        )}
      </div>
      <div className="amScroll">
        <table aria-label="Monthly attendance and usage">
          <thead>
            <tr>
              <th>Vehicle or service / Site</th>
              {dates.map((d) => (
                <th key={d.day}>
                  {d.n}
                  <small>{"SMTWTFS"[d.weekday]}</small>
                </th>
              ))}
              <th title="On duty and completed days in the full month">Duty</th>
              <th title="Current proforma value for the month">
                Month ₹<small>Proforma</small>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const byDate = new Map<string, Row>(
                r.log.map((d: Row) => [d.day, d]),
              );
              return (
                <tr key={key(r)}>
                  <td>
                    <b>{r.label}</b> {r.site}
                    {r.supplier && <small>{r.supplier}</small>}
                  </td>
                  {dates.map((d) => {
                    const entry = byDate.get(d.day),
                      code = marks[entry?.status] || "",
                      desc = [
                        r.supplier,
                        r.label,
                        d.day,
                        entry?.status || "Unmarked",
                        entry?.site,
                        entry?.driver,
                        entry?.note,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                    return (
                      <td key={d.day}>
                        <button
                          type="button"
                          title={desc}
                          aria-label={desc}
                          aria-pressed={r === current && day === d.day}
                          data-mark={code}
                          onClick={() => {
                            select({ key: key(r), day: d.day });
                            inspect?.(r, d.day);
                          }}
                        >
                          {code || "·"}
                        </button>
                      </td>
                    );
                  })}
                  <td>
                    {r.log.filter((d: Row) => marks[d.status] === "D").length}
                  </td>
                  <td>
                    {typeof r.invoice?.amount === "number"
                      ? rupees(r.invoice.amount)
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!visible.length && <p>No matching assignments for this month.</p>}
      <div className="amLegend">
        {[...quick, "Allocated", "Unavailable"].map((s) => (
          <span key={s}>
            <b data-mark={marks[s]}>{marks[s]}</b> {s}
          </span>
        ))}
        <strong>
          {visible.length} assignments ·{" "}
          {amounts.length ? rupees(amounts.reduce((a, b) => a + b, 0)) : "—"} (
          {amounts.length} priced)
        </strong>
      </div>
    </div>
  );
}
