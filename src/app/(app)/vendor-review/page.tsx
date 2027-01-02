"use client";
import { useState, useEffect } from "react";
import {
  ClipboardList,
  Inbox,
  CheckCircle2,
  RotateCcw,
  Headphones,
  RefreshCw,
  Search,
  Download,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";
import VendorDesk from "@/components/VendorDesk";
import "./review.css";
import AllocationMonth, { fromQueue } from "@/components/AllocationMonth";
type Row = Record<string, any>;
const money = (v: any) =>
  typeof v === "number"
    ? v.toLocaleString("en-IN", { style: "currency", currency: "INR" })
    : "—";
const when = (v: number) =>
  new Date(v).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
async function api(action: string, fields: Row = {}) {
  const res = await fetch("/api/agreements/vendors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, company: true, action }),
  });
  if (!res.ok) throw Error((await res.json()).message || "Request failed");
  return action === "download" ? res.blob() : res.json();
}
const tabs = [
  "Review inbox",
  "Suppliers",
  "Daily allocations",
  "Purchase orders",
  "Contracts",
  "Payments",
  "Documents",
  "Compliance",
  "Support",
  "Audit trail",
];
function Badge({ value }: { value: string }) {
  return (
    <span className="vrBadge" data-state={value}>
      {value}
    </span>
  );
}
function Access({ orgs }: { orgs: Row[] }) {
  const [staff, set] = useState<Row[]>([]),
    [id, pick] = useState(""),
    [ids, check] = useState<string[]>([]),
    [limited, limit] = useState(true),
    [note, say] = useState(""),
    [saving, busy] = useState(false);
  useEffect(() => {
    api("reviewers")
      .then((x) => set(x.staff))
      .catch((e) => say(e.message));
  }, []);
  return (
    <section>
      <h2>Reviewer assignments</h2>
      <p>
        Grant Review vendors in Account → Roles & permissions first. Fleet
        managers have vehicle access by default. Other reviewers need an
        explicit supplier list.
      </p>
      <fieldset disabled={saving}>
        <select
          aria-label="Employee"
          value={id}
          onChange={(e) => {
            const uid = e.target.value,
              g = staff.find((x) => x.id === uid)?.grant;
            pick(uid);
            check(g?.ids || []);
            limit(g?.limited ?? true);
            say("");
          }}
        >
          <option value="">Select an employee</option>
          {staff.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} · {u.role} ·{" "}
              {u.grant?.limited
                ? (u.grant.ids?.length || 0) + " assigned"
                : "Role default"}
            </option>
          ))}
        </select>
        {id && (
          <>
            <label>
              <input
                type="checkbox"
                checked={limited}
                onChange={(e) => limit(e.target.checked)}
              />{" "}
              Restrict to selected suppliers (none selected blocks access)
            </label>
            {limited &&
              orgs.map((o) => (
                <label key={o.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(o.id)}
                    onChange={(e) =>
                      check(
                        e.target.checked
                          ? [...ids, o.id]
                          : ids.filter((x) => x !== o.id),
                      )
                    }
                  />{" "}
                  {o.name} · {o.category} · {o.area}
                </label>
              ))}
            <button
              className="vrPrimary"
              onClick={async () => {
                busy(true);
                try {
                  await api("assignReviewer", {
                    employee: id,
                    ids: limited ? ids : [],
                    limited,
                  });
                  set(
                    staff.map((u) =>
                      u.id === id ? { ...u, grant: { limited, ids } } : u,
                    ),
                  );
                  say("Access saved");
                } catch (e: any) {
                  say(e.message);
                } finally {
                  busy(false);
                }
              }}
            >
              Save access
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{note}</p>
    </section>
  );
}
function Decision({
  item,
  month,
  back,
}: {
  item: Row;
  month: string;
  back: (msg: string) => void;
}) {
  const [data, set] = useState<Row>(),
    [url, preview] = useState(""),
    [err, error] = useState(""),
    [fileError, warn] = useState(""),
    [saving, busy] = useState(false);
  const { org, id, asset } = item,
    pdf = /\.pdf$/i.test(item.name);
  useEffect(() => {
    let alive = true,
      src = "";
    api("load", { month, org })
      .then((x) => {
        if (alive) set(x);
      })
      .catch((e) => alive && error(e.message));
    api("download", { org, month, id })
      .then(async (blob) => {
        const sig = Array.from(
          new Uint8Array(await blob.slice(0, 4).arrayBuffer()),
        ).join(",");
        const mime =
          sig === "37,80,68,70"
            ? "application/pdf"
            : sig.startsWith("255,216,255")
              ? "image/jpeg"
              : sig === "137,80,78,71"
                ? "image/png"
                : "";
        if (!mime || pdf !== (mime === "application/pdf"))
          throw Error("Unsupported attachment");
        if (alive) {
          src = URL.createObjectURL(new Blob([blob], { type: mime }));
          preview(src);
        }
      })
      .catch((e) => alive && warn(e.message));
    return () => {
      alive = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, []);
  const sheet = data?.summaries.find((x: Row) => x.id === asset),
    file = data?.files.find((x: Row) => x.id === id);
  const days = Array.from({ length: 31 }, (_, i) => {
    const d = data?.days.find(
        (x: Row) => x.asset === asset && Number(x.day.slice(-2)) === i + 1,
      ),
      a = sheet?.days?.find((x: Row) => +x.day === i + 1);
    return {
      n: i + 1,
      d,
      a,
      diff:
        !!data?.fleet &&
        !!(a || d) &&
        (!a ||
          !d ||
          ["start", "end"].some(
            (k) =>
              String(a[k] ?? "").trim() !== String(d[k] ?? "").trim() &&
              (!a[k] || !d[k] || Number(a[k]) !== Number(d[k])),
          )),
    };
  }).filter((x) => x.a || x.d);
  return (
    <>
      <div className="vrBar">
        <button disabled={saving} onClick={() => back("")}>
          <ArrowLeft />
          Inbox
        </button>
        <h2>
          {item.supplier} / {item.reference}
        </h2>
        <b>{money(item.amount)}</b>
        <Badge value={file?.status || item.status} />
      </div>
      <div className="vrSplit">
        <section>
          <h2>
            {item.label} · {month}
          </h2>
          {sheet && (
            <>
              <p>
                {sheet.complete ? "Sheet completed" : "Awaiting completion"} ·{" "}
                {days.length} entries{" "}
                {data?.fleet &&
                  " · " +
                    (sheet.km ?? 0) +
                    " km · OT " +
                    (sheet.ot ?? 0) +
                    " · " +
                    days.filter((x) => x.diff).length +
                    " differences"}
              </p>
              <div className="vrScroll">
                <table>
                  <thead>
                    <tr>
                      {["Day", "Duty / site", "Vendor", "Aries", "OT"].map(
                        (x) => (
                          <th key={x}>{x}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {days.map(({ n, d, a, diff }) => (
                      <tr key={n} className={diff ? "vrDiff" : ""}>
                        <td>{n}</td>
                        <td>
                          {d?.status} {d?.site}
                          <small>
                            {d?.driver} {d?.note}
                          </small>
                        </td>
                        <td>{d ? [d.start, d.end].join(" – ") : "—"}</td>
                        <td>{a ? [a.start, a.end].join(" – ") : "—"}</td>
                        <td>{a?.ot || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {file?.review && (
                <p>
                  {file.review.actor} · {when(file.review.at)} ·{" "}
                  {file.review.note}
                </p>
              )}
              {file?.status === "Under review" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget),
                      status = f.get("status");
                    if (!confirm(String(status) + " · " + item.reference + "?"))
                      return;
                    busy(true);
                    try {
                      await api("review", {
                        month,
                        org,
                        asset,
                        id,
                        version: data?.version,
                        status,
                        note: f.get("note"),
                      });
                      back("Decision saved · " + item.reference);
                    } catch (e: any) {
                      error(e.message);
                      busy(false);
                    }
                  }}
                >
                  <h2>Review decision</h2>
                  <textarea
                    name="note"
                    maxLength={600}
                    required
                    placeholder="Review notes or reason for correction"
                  />
                  <div className="vrBar">
                    <select name="status" required defaultValue="">
                      <option value="">Choose decision</option>
                      <option>Returned</option>
                      <option disabled={!sheet.complete || !url}>
                        Approved
                      </option>
                    </select>
                    <button className="vrPrimary" disabled={saving}>
                      Save decision
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
          {err && <p role="alert">{err}</p>}
        </section>
        <section>
          <div className="vrBar">
            <h2>{item.name}</h2>
            {url && (
              <a download={item.name} href={url}>
                <Download />
                Download
              </a>
            )}
          </div>
          {url ? (
            pdf ? (
              <iframe title="Proforma" src={url} />
            ) : (
              <img alt="Invoice" src={url} />
            )
          ) : (
            <p>{fileError || "Opening Dropbox attachment…"}</p>
          )}
        </section>
      </div>
    </>
  );
}
export default function VendorReview() {
  const [month, date] = useState(() =>
      new Date()
        .toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" })
        .slice(0, 7),
    ),
    [data, set] = useState<Row>(),
    [page, go] = useState(0),
    [org, pick] = useState(""),
    [q, search] = useState(""),
    [status, filter] = useState("Under review"),
    [notice, say] = useState(""),
    [rev, reload] = useState(0),
    [item, open] = useState<Row>(),
    [num, jump] = useState(0),
    [loading, busy] = useState(true);
  useEffect(() => {
    let active = true;
    set(undefined);
    busy(true);
    api("queue", { month })
      .then((x) => {
        if (active) set(x);
      })
      .catch((e) => active && say(e.message))
      .finally(() => active && busy(false));
    return () => {
      active = false;
    };
  }, [month, rev]);
  function refresh(msg = "") {
    say(msg);
    open(undefined);
    reload((x) => x + 1);
  }
  function change(i: number, state = "") {
    go(i);
    filter(state);
    search("");
    jump(0);
  }
  const all: Row[] = data?.records || [],
    os = all.filter((o) => !org || org === o.id),
    collect = (key: string) =>
      os
        .flatMap((o) =>
          (o[key] || []).map((x: Row) => ({
            ...x,
            org: o.id,
            supplier: o.name,
          })),
        )
        .sort((a, b) => b.at - a.at),
    files: Row[] = collect("files"),
    pi = files.filter((f) => f.kind === "Proforma"),
    tickets: Row[] = collect("tickets"),
    events: Row[] = collect("events");
  const cards = [
    ["Suppliers", os.length, ClipboardList, 1, ""],
    [
      "Awaiting review",
      pi.filter((f) => f.status === "Under review").length,
      Inbox,
      0,
      "Under review",
    ],
    [
      "Returned",
      pi.filter((f) => f.status === "Returned").length,
      RotateCcw,
      0,
      "Returned",
    ],
    [
      "Approved",
      pi.filter((f) => f.status === "Approved").length,
      CheckCircle2,
      0,
      "Approved",
    ],
    [
      "Open tickets",
      tickets.filter((t) => t.status !== "Resolved").length,
      Headphones,
      8,
      "Open",
    ],
  ] as const;
  const detail = (org: string, index: number, asset = "") =>
    open({ org, index, asset });
  const kind = [
    "",
    "",
    "",
    "Purchase order",
    "Contract",
    "Payment advice",
    "",
    "Compliance",
  ][page];
  const source: Row[] =
    page === 0
      ? pi
      : page === 2
        ? collect("days")
        : page === 1
          ? os
          : page === 8
            ? tickets
            : page === 9
              ? events
              : files.filter((f) => !kind || f.kind === kind);
  const headers =
    page === 2
      ? [
          "Supplier",
          "Duty date",
          "Assignment",
          "Driver / site",
          "Readings",
          "Status",
          "Action",
        ]
      : page === 1
        ? [
            "Supplier",
            "Category",
            "Area",
            "Assignments",
            "Daily entries",
            "Actions",
          ]
        : page === 8
          ? ["Supplier", "Subject", "Priority", "Updated", "Status", "Action"]
          : page === 9
            ? ["Supplier", "Activity", "Record", "Time", "User", "Action"]
            : [
                "Supplier",
                "Reference",
                "Assignment",
                "Received",
                "Amount",
                "Status",
                "Action",
              ];
  const matches = source.filter(
    (x) =>
      (!status ||
        (status === "Open" ? x.status !== "Resolved" : x.status === status)) &&
      [
        x.name,
        x.supplier,
        x.reference,
        x.label,
        x.kind,
        x.subject,
        x.area,
        x.category,
        x.site,
        x.driver,
        x.day,
        x.actor,
        x.action,
        x.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );

  function handoff() {
    const rows = [
      [
        "Month",
        "Supplier",
        "Reference",
        "Assignment",
        "INR",
        "Approved by",
        "Decision date",
        "Payment advice reference",
      ],
      ...matches.map((x) => [
        month,
        x.supplier,
        x.reference,
        x.label,
        x.amount,
        x.review?.actor,
        when(x.review?.at || x.at),
        files
          .filter(
            (f) =>
              f.kind === "Payment advice" &&
              f.org === x.org &&
              f.asset === x.asset &&
              f.note === x.reference,
          )
          .map((f) => f.reference)
          .join(", "),
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/^([\s=+@-])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "Approved-invoices-" + month + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const n = Math.min(num, Math.max(0, Math.ceil(matches.length / 20) - 1));
  return (
    <div className="vrDesk">
      {item ? (
        item.index === undefined ? (
          <Decision item={item} month={month} back={refresh} />
        ) : (
          <>
            <button onClick={() => refresh()}>
              <ArrowLeft /> Back to Vendor Review
            </button>
            <VendorDesk
              company
              initialMonth={month}
              initialOrg={item.org}
              initialPage={item.index}
              initialAsset={item.asset}
            />
          </>
        )
      ) : (
        <>
          <div className="vrBar">
            <div style={{ flex: 1 }}>
              <small>PROCUREMENT / SUPPLIER OPERATIONS</small>
              <h1>Vendor Review</h1>
            </div>
            <input
              aria-label="Reporting month"
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) {
                  date(e.target.value);
                  jump(0);
                  say("");
                }
              }}
            />
            <button onClick={() => refresh()}>
              <RefreshCw />
              Refresh
            </button>
            {data?.admin && (
              <button className="vrPrimary" onClick={() => change(10)}>
                <ShieldCheck />
                Reviewer access
              </button>
            )}
          </div>
          {notice && <p role="status">{notice}</p>}
          {loading && <p>Loading supplier records…</p>}
          {data && (
            <>
              <div className="vrCards">
                {cards.map(([title, count, I, i, val]) => (
                  <button key={title} onClick={() => change(i, val)}>
                    <I />
                    <span>
                      {title}
                      <strong>{count}</strong>
                    </span>
                  </button>
                ))}
              </div>
              <nav>
                {tabs.map((t, i) => (
                  <button
                    aria-pressed={page === i}
                    onClick={() => change(i)}
                    key={t}
                  >
                    {t}
                  </button>
                ))}
              </nav>
              {page === 10 && data.admin ? (
                <Access orgs={all} />
              ) : (
                <section>
                  <div className="vrBar">
                    <h2>
                      {tabs[page]} · {matches.length}
                    </h2>
                    {page === 0 && status === "Approved" && (
                      <button disabled={!matches.length} onClick={handoff}>
                        <Download />
                        Export for accounts
                      </button>
                    )}
                    <Search />
                    <input
                      type="search"
                      placeholder="Supplier, record or reference"
                      value={q}
                      onChange={(e) => {
                        search(e.target.value);
                        jump(0);
                      }}
                    />
                    <select
                      aria-label="Supplier"
                      value={org}
                      onChange={(e) => {
                        pick(e.target.value);
                        jump(0);
                      }}
                    >
                      <option value="">All suppliers</option>
                      {all.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                    {(page === 0 || page === 8) && (
                      <select
                        aria-label="Status"
                        value={status}
                        onChange={(e) => {
                          filter(e.target.value);
                          jump(0);
                        }}
                      >
                        <option value="">All statuses</option>
                        {(page === 0
                          ? ["Under review", "Approved", "Returned"]
                          : ["Open", "Resolved"]
                        ).map((v) => (
                          <option key={v} value={v}>
                            {v === "Open" ? "Unresolved" : v}
                          </option>
                        ))}
                      </select>
                    )}
                    {page >= 3 && page <= 7 && org && (
                      <button onClick={() => detail(org, 3)}>
                        Share document
                      </button>
                    )}
                  </div>
                  {page === 2 && (
                    <AllocationMonth
                      key={month + org}
                      month={month}
                      rows={fromQueue(os)}
                      query={q}
                    />
                  )}
                  <div className="vrScroll">
                    <table>
                      <thead>
                        <tr>
                          {headers.map((h) => (
                            <th key={h}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {matches.slice(n * 20, n * 20 + 20).map((x) => (
                          <tr key={(x.org || "") + x.id}>
                            {(page === 2
                              ? [
                                  x.supplier,
                                  x.day,
                                  x.label,
                                  [x.driver, x.site]
                                    .filter(Boolean)
                                    .join(" / "),
                                  [x.start, x.end]
                                    .filter(Boolean)
                                    .join(" - ") || "—",
                                  <Badge value={x.status} />,
                                  <button
                                    onClick={() => detail(x.org, 1, x.asset)}
                                  >
                                    Daily log
                                  </button>,
                                ]
                              : page === 1
                                ? [
                                    x.name,
                                    x.category,
                                    x.area,
                                    x.assignments,
                                    x.entries,
                                    <div className="vrBar">
                                      <button onClick={() => detail(x.id, 0)}>
                                        Workspace
                                      </button>
                                      <button onClick={() => detail(x.id, 2)}>
                                        Usage
                                      </button>
                                      <button onClick={() => detail(x.id, 3)}>
                                        Files
                                      </button>
                                      <button onClick={() => detail(x.id, 6)}>
                                        Support
                                      </button>
                                    </div>,
                                  ]
                                : page === 8
                                  ? [
                                      x.supplier,
                                      x.subject,
                                      x.priority,
                                      when(x.at),
                                      <Badge value={x.status} />,
                                      <button onClick={() => detail(x.org, 6)}>
                                        Respond
                                      </button>,
                                    ]
                                  : page === 9
                                    ? [
                                        x.supplier,
                                        x.action,
                                        x.label || x.name || "—",
                                        when(x.at),
                                        x.actor,
                                        <button
                                          onClick={() => detail(x.org, 4)}
                                        >
                                          History
                                        </button>,
                                      ]
                                    : [
                                        x.supplier,
                                        <b>
                                          {x.reference || x.name}
                                          <small>{x.kind}</small>
                                        </b>,
                                        x.label,
                                        when(x.at),
                                        money(x.amount),
                                        <Badge value={x.status} />,
                                        x.kind === "Proforma" ? (
                                          <button
                                            className="vrPrimary"
                                            onClick={() => open(x)}
                                          >
                                            {x.status === "Under review"
                                              ? "Review"
                                              : "View"}
                                          </button>
                                        ) : (
                                          <button
                                            onClick={() =>
                                              detail(x.org, 3, x.asset)
                                            }
                                          >
                                            Open files
                                          </button>
                                        ),
                                      ]
                            ).map((cell, i) => (
                              <td key={i}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!matches.length && (
                    <p>
                      {all.length
                        ? "No matching records for this month. Check filters or open Suppliers to review individual records."
                        : "No suppliers available. Check vendor setup and reviewer assignments."}
                    </p>
                  )}
                  <div className="vrBar">
                    <button disabled={!n} onClick={() => jump(n - 1)}>
                      Previous
                    </button>
                    Page {n + 1} of{" "}
                    {Math.max(1, Math.ceil(matches.length / 20))}
                    <button
                      disabled={(n + 1) * 20 >= matches.length}
                      onClick={() => jump(n + 1)}
                    >
                      Next
                    </button>
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
