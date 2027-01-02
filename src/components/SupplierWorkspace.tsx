"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Bell,
  Search,
  Menu,
  Headphones,
  LayoutDashboard,
  Inbox,
  MessagesSquare,
  ClipboardList,
  Files,
  ShoppingCart,
  FileSignature,
  Landmark,
  Car,
  Users,
  CalendarDays,
  Wrench,
  FolderOpen,
  ShieldCheck,
  ChartColumn,
  History,
  Building2,
  Ticket,
  BookOpen,
  ChevronRight,
  Clock,
  FileClock,
  CircleCheck,
  SquarePen,
  Plus,
  ArrowUpRight,
  RefreshCw,
  LogOut,
  X,
  Download,
  Paperclip,
  Truck,
  AlertCircle,
} from "lucide-react";
import "./supplier-a2.css";
import AllocationMonth, { fromSupplier } from "./AllocationMonth";
type Row = Record<string, any>;
const money = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const format = (at: number) =>
  new Date(at).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const stateColors = ["#e7a432", "#2671cb", "#0a977e", "#d85b50", "#c2cfdf"];
const states = ["To invoice", "Under review", "Approved", "Returned", "Open"];
const tones = ["amber", "blue", "green", "red", ""];
const kinds = ["Purchase order", "Contract", "Payment advice"];
const labels: Record<string, string[]> = {
  "Equipment rental": ["Hire sheets", "Equipment list"],
  "Materials & PPE": ["Delivery notes", "Supply orders"],
  "Manpower supply": ["Timesheets", "Assigned crews"],
  Accommodation: ["Occupancy sheets", "Room allocation"],
  "Testing & certification": ["Test registers", "Inspection lots"],
  "General contracting": ["Work completion", "Work orders"],
};
const activity: Record<string, string> = {
  service: "Service logged",
  mark: "Allocation saved",
  attach: "Document added",
  review: "Proforma reviewed",
  message: "Message",
  contact: "Profile updated",
  ticket: "Ticket raised",
  reply: "Ticket reply",
  resolve: "Ticket status changed",
  close: "Sheet status changed",
};
const pill = (label: string, c = "blue") => (
  <span className={"pill " + c}>{label}</span>
);
const ico = (I: any, c = "blue") => (
  <span className={"ico " + c}>
    <I />
  </span>
);
const line = (key: string, value: ReactNode) => (
  <div key={key} className="bar line">
    <span>{key}</span>
    <b>{value === "" ? "—" : (value ?? "—")}</b>
  </div>
);
const task = (
  I: any,
  c: string,
  title: string,
  detail: string,
  fn: () => void,
) => (
  <button className="task" key={title} onClick={fn}>
    {ico(I, c)}
    <span className="grow">
      {title}
      <small>{detail}</small>
    </span>
    <ChevronRight />
  </button>
);
function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel pad">
      <div className="bar">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
function Table({
  heads,
  rows,
  empty = "No records for this month.",
}: {
  heads: string[];
  rows: ReactNode[][];
  empty?: string;
}) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="pad">{empty}</p>}
    </div>
  );
}
function Trend({ trend }: { trend: Row[] }) {
  const [n, set] = useState(6),
    rows = trend.slice(-n),
    max = Math.max(1, ...rows.map((x) => x.total)),
    step = Math.ceil(max / 4),
    x = (i: number) => 55 + (i * 315) / (n - 1),
    y = (v: number) => 148 - (v * 31) / step;
  return (
    <Panel
      title="Billing trend"
      action={
        <select
          className="mini"
          value={n}
          onChange={(e) => set(+e.target.value)}
        >
          <option value={6}>6 months</option>
          <option value={3}>3 months</option>
        </select>
      }
    >
      <div className="legend">
        <span>
          <i className="dot" style={{ background: stateColors[1] }} />
          Submitted
        </span>
        <span>
          <i className="dot" style={{ background: stateColors[2] }} />
          Approved
        </span>
      </div>
      <svg
        className="graph"
        viewBox="0 0 400 180"
        role="img"
        aria-label="Submitted and approved amounts in rupees"
      >
        <defs>
          <linearGradient id="billingFill" x2="0" y2="1">
            <stop stopColor="#217ae3" stopOpacity=".18" />
            <stop offset="1" stopColor="#217ae3" stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <path
              d={"M48 " + y(i * step) + "H384"}
              stroke="#d9e3ef"
              strokeDasharray="3 3"
            />
            <text x="42" textAnchor="end" y={y(i * step) + 4}>
              {money(
                (i * step) /
                  (step >= 100000 ? 100000 : step >= 1000 ? 1000 : 1),
              )}
              {step >= 100000 ? "L" : step >= 1000 ? "k" : ""}
            </text>
          </g>
        ))}
        {rows.map((r, i) => (
          <text key={r.period} x={x(i)} y="170" textAnchor="middle">
            {new Date(r.period + "-01T12:00").toLocaleDateString("en", {
              month: "short",
            })}
          </text>
        ))}
        {["total", "approved"].map((k, j) => {
          const points = rows.map((r, i) => x(i) + "," + y(r[k])).join(" ");
          return (
            <g key={k} stroke={stateColors[j + 1]} strokeWidth="2">
              {!j && (
                <polygon
                  stroke="none"
                  fill="url(#billingFill)"
                  points={"55,148 " + points + " 370,148"}
                />
              )}
              <polyline fill="none" points={points} />
              {rows.map((r, i) => (
                <circle
                  key={r.period}
                  cx={x(i)}
                  cy={y(r[k])}
                  r="3.5"
                  fill="white"
                >
                  <title>
                    {r.period} · {k} · {money(r[k])}
                  </title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      {max === 1 && (
        <small>Amounts appear when a priced proforma is submitted.</small>
      )}
    </Panel>
  );
}
export function TicketThread({ ticket, data, run }: any) {
  return (
    <div className="space">
      <div className="bar">
        <b>
          {ticket.subject} · {ticket.topic} · {ticket.priority}
        </b>
        <button onClick={() => run("resolve", { id: ticket.id })}>
          {ticket.status === "Resolved" ? "Reopen" : "Resolve"}
        </button>
      </div>
      {data.events
        .filter((e: Row) => e.ticket === ticket.id)
        .reverse()
        .map((e: Row) => (
          <div className="line" key={e.id}>
            <small>
              {e.actor} · {format(e.at)}
            </small>
            {e.note || e.status}
          </div>
        ))}
      {ticket.status !== "Resolved" && (
        <form
          className="row space"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = e.currentTarget;
            if (
              await run("reply", {
                id: ticket.id,
                note: new FormData(f).get("note"),
              })
            )
              f.reset();
          }}
        >
          <input
            className="grow"
            name="note"
            required
            maxLength={600}
            placeholder="Write a reply"
          />
          <button className="primary">Reply</button>
        </form>
      )}
    </div>
  );
}
export default function SupplierWorkspace({
  data,
  run,
  month,
  setMonth,
  day,
  date,
  asset,
  choose,
  refresh,
  logout,
  busy,
  notice,
}: any) {
  const [evidence, setEvidence] = useState("");
  const [page, setPage] = useState("Overview"),
    [query, filter] = useState(""),
    [modal, show] = useState(""),
    [drawer, open] = useState(false),
    [status, setStatus] = useState(-1),
    [search, find] = useState(""),
    [ticketId, selectTicket] = useState(""),
    dialog = useRef<HTMLDialogElement>(null);
  const { profile: p, contact: c, fleet, actor } = data,
    sheets: Row[] = data.summaries,
    files: Row[] = data.files,
    days: Row[] = data.days,
    events: Row[] = data.events,
    tickets: Row[] = data.tickets;
  const [usage, master] = labels[p.category] || [
      "Usage sheets",
      "Vehicle master",
    ],
    unit = fleet ? "Vehicle" : "Service",
    drivers = "Driver directory",
    allocation = "Daily allocation",
    claims = "Proforma invoices",
    docs = "Document centre",
    support = "Support centre",
    profile = "Vendor profile",
    inbox = "Work inbox",
    messages = "Messages",
    audit = "Activity log",
    faq = "Help articles",
    my = "My tickets",
    compliance = "Compliance";
  const pi = files.filter((f) => f.kind === "Proforma"),
    active = pi.filter((f) => f.status !== "Returned"),
    total = (list: Row[]) => list.reduce((sum, f) => sum + (f.amount || 0), 0);
  const rows = sheets.map((s) => {
    const f =
        active.find((f) => f.asset === s.id) ||
        pi.find((f) => f.asset === s.id),
      log = days.filter((x) => x.asset === s.id);
    return {
      ...(s as any),
      f,
      log,
      state: f ? states.indexOf(f.status) : s.complete ? 0 : 4,
    };
  });
  const current = rows.find((s) => s.id === asset) || rows[0],
    record = current?.log.find((x: Row) => x.day === day);
  const count = (i: number) => rows.filter((r) => r.state === i).length,
    required = count(0) + count(3),
    pending = tickets.filter((t) => t.status !== "Resolved"),
    chats = events.filter((e) => e.action === "message"),
    ticket = tickets.find((t) => t.id === ticketId);
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  });
  const exp = rows
    .flatMap((s) =>
      Object.entries<string>(s.validity || {})
        .filter(([, v]) => v)
        .map(([name, v]) => ({
          s,
          name,
          v,
          left: Math.ceil((Date.parse(v) - Date.parse(today)) / 86400000),
        })),
    )
    .sort((a, b) => a.left - b.left);
  const due = exp.filter((e) => e.left <= 30).length;
  const initials = p.name
    .split(/\s+/)
    .map((w: string) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const groups: [string, [string, any, number?][]][] = [
    [
      "Workspace",
      [
        ["Overview", LayoutDashboard],
        [inbox, Inbox, required],
        [messages, MessagesSquare, chats.length],
      ],
    ],
    [
      "Commercial",
      [
        [usage, ClipboardList],
        [claims, Files],
        ["Purchase orders", ShoppingCart],
        ["Contracts", FileSignature],
        ["Payments", Landmark],
      ],
    ],
    [
      "Operations",
      [
        [master, fleet ? Car : Truck],
        ...(fleet ? [[drivers, Users] as [string, any]] : []),
        [allocation, CalendarDays],
        [fleet ? "Maintenance" : "Service records", Wrench],
      ],
    ],
    [
      "Records",
      [
        [docs, FolderOpen],
        [compliance, ShieldCheck, due],
        ["Reports", ChartColumn],
        [audit, History],
      ],
    ],
    [
      "Account & support",
      [
        [profile, Building2],
        ["Company users", Users],
        [support, Headphones],
        [my, Ticket, pending.length],
        [faq, BookOpen],
      ],
    ],
  ];
  const go = (name: string, i = -1) => {
    setPage(name);
    filter("");
    setStatus(i);
    show("");
    open(false);
    window.scrollTo(0, 0);
  };
  const link = (name: string, title: string, icon?: ReactNode) => (
    <button className="link" onClick={() => go(name)}>
      {icon}
      {title}
    </button>
  );
  const heading = page === "Overview" ? "Supplier overview" : page;
  const work = (s: Row, view: string) => {
    choose(s.id);
    show(view);
  };
  const valid = (...items: any[]) =>
    items.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const download = (f: Row) => (
    <button
      className="link"
      onClick={() => run("download", { id: f.id, name: f.name })}
    >
      <Download />
      Download
    </button>
  );
  const onSave =
    (action: string) => async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget,
        fields = Object.fromEntries(new FormData(form)),
        file = fields.file;
      delete fields.file;
      if (await run(action, fields, file)) {
        form.reset();
        show("");
      }
    };
  useEffect(() => {
    if (modal !== "Add attachment") setEvidence("");
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !modal &&
        !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      ) {
        e.preventDefault();
        find("");
        show("Search");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [modal]);
  const priced = (list: Row[]) =>
    list.some((f) => f.amount == null) ? "Amount missing" : money(total(list));
  const stats: [string, string, string, any, string, string, number?][] = [
    [
      fleet ? "Active fleet" : "Assigned services",
      rows.length + (fleet ? " vehicles" : " services"),
      (fleet
        ? new Set(rows.map((r) => r.driver).filter(Boolean)).size +
          " drivers · "
        : "") +
        days.length +
        " daily entries",
      fleet ? Car : Truck,
      "blue",
      master,
    ],
    [
      "Submitted value",
      priced(active),
      active.length + " current proformas",
      ChartColumn,
      "purple",
      claims,
    ],
    [
      "Action required",
      required + " sheets",
      count(0) + " pending · " + count(3) + " returned",
      FileClock,
      "amber",
      inbox,
    ],
    [
      "Under review",
      priced(active.filter((f) => f.status === "Under review")),
      count(1) + " sheets",
      Clock,
      "blue",
      claims,
      1,
    ],
    [
      "Approved value",
      priced(active.filter((f) => f.status === "Approved")),
      count(2) + " approved sheets",
      CircleCheck,
      "green",
      claims,
      2,
    ],
  ];
  let offset = 0;
  const ring = states
    .map((_, i) => {
      const start = offset;
      offset += (100 * count(i)) / Math.max(1, rows.length);
      return stateColors[i] + " " + start + "% " + offset + "%";
    })
    .join(",");
  const newTicket = (
    <button className="primary" onClick={() => show("New ticket")}>
      <Plus /> New ticket
    </button>
  );
  const eventRow = (e: Row) => (
    <div className="row log" key={e.id}>
      {ico(
        e.action === "attach"
          ? Files
          : e.action === "message"
            ? MessagesSquare
            : ClipboardList,
        "blue",
      )}
      <div className="grow">
        <b>
          {activity[e.action]} {e.status}
        </b>
        <small>
          {[e.label, e.name, e.note].filter(Boolean).join(" · ") || e.actor}
        </small>
      </div>
      <small>{format(e.at)}</small>
    </div>
  );
  const matches = rows.filter(
    (s) =>
      valid(
        s.label,
        s.driver,
        ...(page === allocation
          ? s.log.flatMap((d: Row) => [d.driver, d.site, d.note])
          : []),
        s.f?.reference,
        s.state >= 0 ? states[s.state] : "",
      ) &&
      (status < 0 || status === s.state),
  );
  const docPage = [docs, "Maintenance", "Service records", compliance].includes(
    page,
  );
  const fileKind: Record<string, string> = {
    "Purchase orders": kinds[0],
    Contracts: kinds[1],
    Payments: kinds[2],
    Maintenance: "Maintenance",
    "Service records": "Service evidence",
    Compliance: "Compliance",
  };
  const directory = new Map<
    string,
    { name: string; vehicles: Set<string>; logs: Row[] }
  >();
  for (const r of rows) {
    for (const entry of [null, ...r.log]) {
      const name = (entry?.driver || r.driver || "").trim();
      if (!name) continue;
      const key = name.toUpperCase().replace(/\s+/g, " ");
      const d = directory.get(key) || {
        name,
        vehicles: new Set<string>(),
        logs: [] as Row[],
      };
      d.vehicles.add(r.label);
      if (entry) d.logs.push({ ...entry, label: r.label });
      directory.set(key, d);
    }
  }
  const fileRows = files.filter(
    (f) =>
      (!fileKind[page] || f.kind === fileKind[page]) &&
      valid(f.name, f.reference, f.label, f.kind, f.note, f.actor, f.day),
  );
  const commercial = kinds.includes(fileKind[page]),
    servicePage = page === "Maintenance" || page === "Service records";
  const searchBox = (
    <input
      type="search"
      placeholder="Filter records…"
      value={query}
      onChange={(e) => filter(e.target.value)}
    />
  );
  const choice = (
    <label>
      {unit}
      <select value={asset} onChange={(e) => choose(e.target.value)}>
        {rows.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
  const chooseDay = (
    <label>
      Allocation date
      <input
        type="date"
        required
        min={month + "-01"}
        max={
          month +
          "-" +
          new Date(+month.slice(0, 4), +month.slice(5), 0).getDate()
        }
        value={day}
        onChange={(e) => date(e.target.value)}
      />
    </label>
  );
  const org = (
    <div className="row org">
      {ico(Building2)}
      <div>
        <b>{p.name}</b>
        <small>
          {p.code} · {p.category}
        </small>
      </div>
    </div>
  );
  const showTicket = (t: Row) => {
    selectTicket(t.id);
    show("Ticket details");
  };
  return (
    <div className="supplierA2">
      <header className="top">
        <button
          className="bare onlyMobile"
          aria-label="Menu"
          onClick={() => open(!drawer)}
        >
          <Menu />
        </button>
        <div className="brand row">
          <img width="34" src="/favicon.ico" alt="" />
          <span>Aries Marine JMD</span>
        </div>
        <span className="sep">Vendor portal</span>
        <button
          className="find push"
          onClick={() => {
            find("");
            show("Search");
          }}
        >
          <Search />
          Find a page or record<kbd>/</kbd>
        </button>
        <button
          className="bare bell"
          aria-label="Work inbox"
          onClick={() => go(inbox)}
        >
          <Bell />
        </button>
        <button className="bare help" onClick={() => go(support)}>
          <Headphones />
          Support
        </button>
        <button
          className="avatar"
          aria-label="Account and sign out"
          onClick={() => show("Account")}
        >
          {initials}
        </button>
      </header>
      <div className="layout">
        <aside className={"nav " + (drawer ? "expanded" : "")}>
          <button className="vendorCard" onClick={() => go(profile)}>
            <span className="avatar">{initials}</span>
            <span className="grow">
              {p.name}
              <small>Supplier · {p.code}</small>
            </span>
            <ChevronRight />
          </button>
          <div className="menu">
            {groups.map(([group, list]) => (
              <div key={group}>
                <div className="cap">{group}</div>
                {list.map(([name, I, n]) => (
                  <button
                    className={name === page ? "active" : ""}
                    key={name}
                    onClick={() => go(name)}
                  >
                    <I />
                    {name}
                    {!!n && <span className="cnt push">{n}</span>}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </aside>
        <main>
          <div className="bar">
            <div>
              <h1>{heading}</h1>
              <p>
                {p.name}　/　{p.area}　/　{p.category}
              </p>
            </div>
            <div className="group">
              <button
                className="bare"
                aria-label="Refresh"
                disabled={busy}
                onClick={refresh}
              >
                <RefreshCw />
              </button>
              <input
                aria-label="Month"
                disabled={busy}
                min="2000-01"
                max="2099-12"
                type="month"
                value={month}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v) {
                    setMonth(v);
                    date(today.startsWith(v) ? today : v + "-01");
                  }
                }}
              />
              {page === "Overview" ? (
                <button className="primary" onClick={() => go(inbox)}>
                  <Inbox />
                  Open work inbox
                </button>
              ) : [support, my, faq].includes(page) ? (
                newTicket
              ) : page === profile ? (
                <button
                  className="primary"
                  onClick={() => show("Edit profile")}
                >
                  <SquarePen /> Edit profile
                </button>
              ) : null}
            </div>
          </div>
          {busy && !modal && (
            <div role="status" className="note blue">
              Updating records…
            </div>
          )}
          {notice && !modal && (
            <div role="status" className="note blue">
              {notice}
            </div>
          )}
          <fieldset disabled={busy}>
            {page === "Overview" && (
              <>
                <div className="stats">
                  {stats.map(([title, value, caption, I, color, target, i]) => (
                    <button
                      key={title}
                      className="stat"
                      onClick={() => go(target, i)}
                    >
                      <span className="row">
                        {ico(I, color)}
                        {title}
                      </span>
                      <strong>{value}</strong>
                      <small>{caption}</small>
                    </button>
                  ))}
                </div>
                <div className="trio">
                  <Panel title="Action centre" action={link(inbox, "View all")}>
                    {count(3) > 0
                      ? task(
                          AlertCircle,
                          "red",
                          "Correct " + count(3) + " proformas",
                          "Returned by Aries",
                          () => go(inbox, 3),
                        )
                      : task(
                          CalendarDays,
                          "blue",
                          "Daily allocation",
                          days.length + " entries this month",
                          () => go(allocation),
                        )}
                    {task(
                      Files,
                      "amber",
                      count(0)
                        ? "Submit " + count(0) + " proformas"
                        : "Review usage sheets",
                      count(0) + " ready · " + count(4) + " open",
                      () => go(usage),
                    )}
                    {task(
                      ShieldCheck,
                      "blue",
                      due ? "Renew " + due + " documents" : "Check compliance",
                      "Expiry within 30 days",
                      () => go(compliance),
                    )}
                    {task(
                      MessagesSquare,
                      "purple",
                      "Coordinator messages",
                      "View linked conversations",
                      () => go(messages),
                    )}
                  </Panel>
                  <Trend trend={data.trend} />
                  <Panel
                    title="Invoice status"
                    action={link(usage, "", <ArrowUpRight />)}
                  >
                    <div
                      className="ring"
                      style={{
                        background: rows.length
                          ? "conic-gradient(" + ring + ")"
                          : "#eaf0f6",
                      }}
                    >
                      <div className="hole">
                        <b>{rows.length}</b>
                        <small>Sheets</small>
                      </div>
                    </div>
                    <div className="keys">
                      {states.map(
                        (label, i) =>
                          (i !== 4 || count(i) > 0) && (
                            <button key={label} onClick={() => go(usage, i)}>
                              <i
                                className="dot"
                                style={{ background: stateColors[i] }}
                              />
                              {label}
                              <b>{count(i)}</b>
                            </button>
                          ),
                      )}
                    </div>
                  </Panel>
                </div>
                <div className="trio space extras">
                  <Panel
                    title={profile}
                    action={link(profile, "Manage", <SquarePen />)}
                  >
                    {org}
                    {line("Contact", c.name || "Add contact")}
                    {line("Area of work", p.area)}
                    {line("Account", pill("Active", "green"))}
                  </Panel>
                  <Panel
                    title="Recent activity"
                    action={link(audit, "View log")}
                  >
                    {events.slice(0, 3).map(eventRow)}
                    {!events.length && (
                      <>
                        {task(
                          ClipboardList,
                          "blue",
                          "No entries this month",
                          "Open daily allocation to log the first entry",
                          () => go(allocation),
                        )}
                        {task(
                          FolderOpen,
                          "amber",
                          "Document centre",
                          "Upload a duty slip or supporting record",
                          () => go(docs),
                        )}
                      </>
                    )}
                  </Panel>
                  <Panel
                    title={support}
                    action={link(support, "", <ArrowUpRight />)}
                  >
                    <div className="supportTile">
                      <div className="bar">
                        <h3>{pending.length} open tickets</h3>
                        {link(my, my)}
                      </div>
                      <p>
                        {pending[0]?.subject ||
                          "Need help with an allocation or invoice?"}
                      </p>
                      <small>
                        {pending[0]?.status || "Contact your Aries coordinator"}
                      </small>
                    </div>
                    <div className="group space">
                      {newTicket}
                      {link(faq, faq, <BookOpen />)}
                    </div>
                  </Panel>
                </div>
              </>
            )}
            {page === drivers && fleet && (
              <section className="panel space">
                <div className="bar tools">
                  <h2>Drivers by name · {directory.size}</h2>
                  {searchBox}
                </div>
                <Table
                  heads={[
                    "Driver",
                    "Assigned or logged vehicles",
                    "Duty entries",
                    "Latest duty",
                    "Site",
                    "Status",
                    "Action",
                  ]}
                  rows={Array.from(directory.values())
                    .filter((d) =>
                      valid(
                        d.name,
                        ...d.vehicles,
                        ...d.logs.map((l) => l.site),
                      ),
                    )
                    .map((d) => {
                      const last = d.logs.sort((a, b) =>
                        b.day.localeCompare(a.day),
                      )[0];
                      return [
                        <b>{d.name}</b>,
                        Array.from(d.vehicles).join(", "),
                        d.logs.length,
                        last?.day || "—",
                        last?.site || "—",
                        last?.status || "No entry",
                        <button
                          className="link"
                          onClick={() => {
                            go(allocation);
                            filter(d.name);
                            if (last) {
                              date(last.day);
                              choose(last.asset);
                            }
                          }}
                        >
                          View duties
                        </button>,
                      ];
                    })}
                  empty="No matching assigned drivers or duty entries."
                />
              </section>
            )}
            {page === inbox && (
              <div className="two space">
                <Panel title="Invoice actions" action={link(usage, usage)}>
                  {!required && (
                    <p>
                      No invoices need attention. Completed sheets appear here
                      when ready for submission.
                    </p>
                  )}
                  {rows
                    .filter((s) => [0, 3].includes(s.state))
                    .sort((a, b) => b.state - a.state)
                    .map((s) =>
                      task(
                        Files,
                        s.state === 3 ? "red" : "amber",
                        s.label +
                          " · " +
                          (s.state === 3 ? "Revise PI" : "Submit PI"),
                        s.f?.review?.note || "Monthly sheet completed",
                        () => work(s, "Sheet details"),
                      ),
                    )}
                </Panel>
                <Panel title="Operations and follow-up">
                  {task(
                    CalendarDays,
                    "blue",
                    "Daily allocation",
                    rows.filter(
                      (s) =>
                        !s.complete && !s.log.some((d: Row) => d.day === day),
                    ).length +
                      " unmarked · " +
                      day,
                    () => go(allocation),
                  )}
                  {task(
                    ShieldCheck,
                    due ? "amber" : "green",
                    compliance,
                    due + " due or overdue",
                    () => go(compliance),
                  )}
                  {task(
                    Ticket,
                    "purple",
                    my,
                    pending.length + " unresolved requests",
                    () => go(my),
                  )}
                  {!c.name &&
                    task(
                      Building2,
                      "blue",
                      "Complete contact details",
                      p.name,
                      () => show("Edit profile"),
                    )}
                </Panel>
              </div>
            )}
            {page === claims && (
              <section className="panel space">
                <div className="bar tools">
                  <h2>Invoice history · {month}</h2>
                  <div className="group">
                    {searchBox}
                    <select
                      aria-label="Invoice status"
                      value={status}
                      onChange={(e) => setStatus(+e.target.value)}
                    >
                      <option value={-1}>All revisions</option>
                      {[1, 2, 3].map((i) => (
                        <option key={i} value={i}>
                          {states[i]}
                        </option>
                      ))}
                    </select>
                    {link(usage, "Submit from a sheet")}
                  </div>
                </div>
                <Table
                  heads={[
                    "Invoice no.",
                    unit,
                    "Submitted",
                    "Amount",
                    "Decision",
                    "Reviewer note",
                    "Original file",
                    "Sheet",
                  ]}
                  rows={pi
                    .filter(
                      (f) =>
                        (status < 0 || states[status] === f.status) &&
                        valid(
                          f.reference,
                          f.label,
                          f.name,
                          f.status,
                          f.review?.note,
                        ),
                    )
                    .map((f) => {
                      const r = rows.find((s) => s.id === f.asset);
                      return [
                        <b>{f.reference}</b>,
                        f.label,
                        format(f.at),
                        f.amount ? money(f.amount) : "Unpriced",
                        pill(f.status, tones[states.indexOf(f.status)]),
                        f.review?.note || "—",
                        download(f),
                        r && (
                          <button
                            className="link"
                            onClick={() => work(r, "Sheet details")}
                          >
                            {r.state === 3 && r.f.id === f.id
                              ? "Revise PI"
                              : "View sheet"}
                          </button>
                        ),
                      ];
                    })}
                  empty="No matching submissions. Open a completed sheet to submit a proforma."
                />
              </section>
            )}
            {[usage, master, "Reports"].includes(page) && (
              <section className="panel space">
                <div className="bar tools">
                  <h2>
                    {page} · {month}
                  </h2>
                  <div className="group">
                    {searchBox}
                    {page !== master && (
                      <select
                        aria-label="Sheet status"
                        value={status}
                        onChange={(e) => setStatus(+e.target.value)}
                      >
                        <option value={-1}>All statuses</option>
                        {states.map((name, i) => (
                          <option key={name} value={i}>
                            {name}
                          </option>
                        ))}
                      </select>
                    )}
                    {page === "Reports" && (
                      <button
                        onClick={() => {
                          const csv = [
                            [
                              "Assignment",
                              "Driver",
                              "Entries",
                              "km",
                              "OT",
                              "Status",
                              "Proforma",
                              "Amount",
                            ],
                            ...matches.map((s) => [
                              s.label,
                              s.driver,
                              s.log.length,
                              s.km,
                              s.ot,
                              states[s.state],
                              s.f?.reference,
                              s.f?.amount,
                            ]),
                          ]
                            .map((r) =>
                              r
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
                            new Blob(["\ufeff" + csv]),
                          );
                          a.download = "Records-" + month + ".csv";
                          a.click();
                          setTimeout(() => URL.revokeObjectURL(a.href), 5000);
                        }}
                      >
                        <Download />
                        Export CSV
                      </button>
                    )}
                  </div>
                </div>
                {page === "Reports" ? (
                  <div className="two pad">
                    <Panel title="Monthly operations">
                      {line("Assignments", matches.length)}
                      {line(
                        "Completed sheets",
                        matches.filter((r) => r.complete).length,
                      )}
                      {line(
                        "Duty entries",
                        matches.reduce((n, r) => n + r.log.length, 0),
                      )}
                      {fleet &&
                        line(
                          "Released kilometres",
                          matches.reduce((n, r) => n + Number(r.km || 0), 0),
                        )}
                      {fleet &&
                        line(
                          "Released overtime",
                          matches.reduce((n, r) => n + Number(r.ot || 0), 0),
                        )}
                    </Panel>
                    <Panel title="Billing by status">
                      {states.map((label, i) => {
                        const selected = matches.filter((r) => r.state === i);
                        return (
                          <div key={label}>
                            {line(
                              label + " (" + selected.length + ")",
                              i === 0 || i === 4
                                ? "—"
                                : priced(selected.map((r) => r.f)),
                            )}
                          </div>
                        );
                      })}
                    </Panel>
                  </div>
                ) : page === master ? (
                  <Table
                    heads={[
                      unit,
                      ...(fleet ? ["Driver", "Seats", "Fleet status"] : []),
                      "Work area",
                      "Entries",
                      "Actions",
                    ]}
                    rows={matches.map((s) => [
                      <b>{s.label}</b>,
                      ...(fleet
                        ? [
                            s.driver || "Unassigned",
                            s.seats || "—",
                            s.vehicleStatus || "—",
                          ]
                        : []),
                      p.area,
                      s.log.length,
                      <button
                        onClick={() => {
                          choose(s.id);
                          go(allocation);
                        }}
                      >
                        Daily allocation <ChevronRight />
                      </button>,
                    ])}
                  />
                ) : (
                  <Table
                    heads={[
                      unit,
                      ...(fleet ? ["Driver", "Km", "Overtime"] : []),
                      "Duty entries",
                      "Proforma",
                      "Amount",
                      "Status",
                      "Action",
                    ]}
                    rows={matches.map((s) => [
                      <b>{s.label}</b>,
                      ...(fleet
                        ? [s.driver || "—", s.km ?? "—", s.ot || "—"]
                        : []),
                      s.log.length,
                      s.f?.reference || "—",
                      s.f?.amount ? money(s.f.amount) : "—",
                      pill(states[s.state], tones[s.state]),
                      <button
                        className="link"
                        onClick={() => work(s, "Sheet details")}
                      >
                        {s.state === 0
                          ? "Submit PI"
                          : s.state === 3
                            ? "Revise PI"
                            : "View sheet"}{" "}
                        <ChevronRight />
                      </button>,
                    ])}
                    empty="No matching sheets."
                  />
                )}
              </section>
            )}
            {page === allocation && !current && (
              <Panel title="No assignments">
                <p>
                  Ask your Aries coordinator to assign a {unit.toLowerCase()}{" "}
                  before logging duty.
                </p>
                {link(messages, "Contact coordinator")}
              </Panel>
            )}
            {page === allocation && current && (
              <>
                <AllocationMonth
                  key={month}
                  month={month}
                  rows={fromSupplier(data)}
                  query={query}
                  inspect={(r, d) => {
                    choose(r.id);
                    date(d);
                  }}
                  edit={(r, d) => {
                    date(d);
                    work(r, "Mark allocation");
                  }}
                  save={(fields) => run("mark", fields)}
                />
                <details className="panel pad space">
                  <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                    Daily duty log, attachments and monthly details
                  </summary>
                  <section className="panel space">
                    <div className="bar tools">
                      <h2>Daily duty log</h2>
                      <div className="group">
                        {chooseDay}
                        {searchBox}
                        <button
                          className="primary"
                          onClick={() => show("Add attachment")}
                        >
                          <Paperclip /> Add attachment
                        </button>
                      </div>
                    </div>
                    <Table
                      heads={[
                        unit,
                        ...(fleet ? ["Driver", "Start km", "End km"] : []),
                        "Site",
                        "Duty status",
                        "Remarks",
                        "Action",
                      ]}
                      rows={matches.map((s) => {
                        const d = s.log.find((e: Row) => e.day === day);
                        return [
                          <b>{s.label}</b>,
                          ...(fleet
                            ? [
                                d?.driver || s.driver || "—",
                                d?.start || "—",
                                d?.end || "—",
                              ]
                            : []),
                          d?.site || p.area,
                          pill(d?.status || "Unmarked", d ? "green" : ""),
                          d?.note || "—",
                          <button
                            className="link"
                            onClick={() =>
                              work(
                                s,
                                s.complete || (s.f && s.state !== 3)
                                  ? "Sheet details"
                                  : "Mark allocation",
                              )
                            }
                          >
                            {s.complete || (s.f && s.state !== 3)
                              ? "View"
                              : d
                                ? "Edit"
                                : "Mark allocation"}
                            <ChevronRight />
                          </button>,
                        ];
                      })}
                    />
                  </section>
                  <section className="panel space">
                    <div className="bar tools">
                      <h2>Monthly log · {current.label}</h2>
                      {choice}
                    </div>
                    <Table
                      heads={[
                        "Date",
                        "Status",
                        "Assignment",
                        "Remarks",
                        ...(fleet ? ["Driver", "Start km", "End km"] : []),
                        "Recorded by",
                        "Updated",
                        "Action",
                      ]}
                      rows={current.log.map((d: Row) => [
                        d.day,
                        d.status,
                        d.site,
                        d.note,
                        ...(fleet ? [d.driver, d.start, d.end] : []),
                        d.actor,
                        format(d.at),
                        <button
                          className="link"
                          onClick={() => {
                            date(d.day);
                            show(
                              current.complete || [1, 2].includes(current.state)
                                ? "Sheet details"
                                : "Mark allocation",
                            );
                          }}
                        >
                          {current.complete || [1, 2].includes(current.state)
                            ? "View sheet"
                            : "Edit duty"}
                        </button>,
                      ])}
                    />
                  </section>
                </details>
              </>
            )}
            {commercial && (
              <section className="panel space">
                <div className="bar tools">
                  <h2>
                    {page === "Payments"
                      ? "Remittance advice"
                      : page === "Contracts"
                        ? "Contract validity"
                        : "Delivery schedule"}{" "}
                    · {month}
                  </h2>
                  <div className="group">
                    {searchBox}
                    {link(messages, "Contact Aries")}
                  </div>
                </div>
                <Table
                  heads={
                    page === "Payments"
                      ? [
                          "Payment ref.",
                          "Payment date",
                          "Invoice reference",
                          unit,
                          "Paid amount",
                          "Advice",
                        ]
                      : page === "Contracts"
                        ? [
                            "Contract no.",
                            "Scope",
                            unit,
                            "Start date",
                            "Valid through",
                            "Validity",
                            "Contract value",
                            "Agreement",
                          ]
                        : [
                            "Order no.",
                            "Items",
                            unit,
                            "Order date",
                            "Delivery due",
                            "Order value",
                            "Order file",
                          ]
                  }
                  rows={fileRows.map((f) => {
                    const value = f.amount ? money(f.amount) : "—",
                      ref = <b>{f.reference || f.name}</b>;
                    if (page === "Payments")
                      return [
                        ref,
                        f.day,
                        f.note || "—",
                        f.label,
                        value,
                        download(f),
                      ];
                    return [
                      ref,
                      f.note || f.name,
                      f.label,
                      f.day,
                      f.until || "—",
                      ...(page === "Contracts"
                        ? [
                            !f.until
                              ? "Unknown"
                              : f.until < today
                                ? pill("Expired", "red")
                                : f.day > today
                                  ? pill("Upcoming")
                                  : pill("Active", "green"),
                          ]
                        : []),
                      value,
                      download(f),
                    ];
                  })}
                  empty={
                    query
                      ? "No matching references."
                      : "Aries has not shared " +
                        page.toLowerCase() +
                        " for " +
                        month +
                        ". Select another month or contact your coordinator."
                  }
                />
                <div className="bar tools">
                  <span>{fileRows.length} shared records</span>
                  <b>
                    {page === "Payments" ? "Paid" : "Document value"} ·{" "}
                    {priced(fileRows)}
                  </b>
                </div>
              </section>
            )}
            {servicePage && (
              <section className="panel space">
                <div className="bar tools">
                  <h2>{fleet ? "Maintenance history" : "Service history"}</h2>
                  <button
                    disabled={!current}
                    className="primary"
                    onClick={() => show("Log service")}
                  >
                    <Plus />
                    Log service
                  </button>
                </div>
                <Table
                  heads={[
                    "Date",
                    unit,
                    "Work",
                    "Progress",
                    "Notes",
                    "Logged by",
                    "Evidence",
                  ]}
                  rows={events
                    .filter(
                      (e) =>
                        e.action === "service" &&
                        valid(e.label, e.note, e.reference, e.status, e.day),
                    )
                    .map((e) => [
                      e.day,
                      e.label,
                      e.reference,
                      pill(
                        e.status,
                        e.status === "Completed" ? "green" : "amber",
                      ),
                      e.note,
                      e.actor,
                      <button
                        className="link"
                        onClick={() => {
                          choose(e.asset);
                          date(e.day);
                          setEvidence(e.reference);
                          show("Add attachment");
                        }}
                      >
                        Attach file
                      </button>,
                    ])}
                  empty="No matching service entries. Log scheduled work or a completed service."
                />
              </section>
            )}
            {docPage && (
              <>
                {page === compliance && fleet && (
                  <section className="panel space">
                    <div className="bar tools">
                      <h2>Validity register</h2>
                      {pill(due + " due or overdue", "amber")}
                    </div>
                    <Table
                      heads={["Vehicle", "Document", "Expiry date", "Status"]}
                      rows={exp
                        .filter((e) => valid(e.s.label, e.name))
                        .map((e) => [
                          e.s.label,
                          e.name,
                          e.v,
                          pill(
                            !Number.isFinite(e.left)
                              ? "Check date"
                              : e.left < 0
                                ? "Expired"
                                : e.left <= 30
                                  ? "Due in " + e.left + " days"
                                  : "Valid",
                            !Number.isFinite(e.left)
                              ? "amber"
                              : e.left < 0
                                ? "red"
                                : e.left <= 30
                                  ? "amber"
                                  : "green",
                          ),
                        ])}
                    />
                  </section>
                )}
                <section className="panel space">
                  <div className="bar tools">
                    <h2>
                      {fileKind[page] || "All documents"} · {month}
                    </h2>
                    <div className="group">
                      {searchBox}
                      {current && (
                        <button
                          className="primary"
                          onClick={() => show("Add attachment")}
                        >
                          <Plus /> Add attachment
                        </button>
                      )}
                    </div>
                  </div>
                  <Table
                    heads={[
                      "Document",
                      "Category",
                      unit,
                      "Reference",
                      "Date",
                      "Status",
                      "File",
                    ]}
                    rows={fileRows.map((f) => [
                      f.name,
                      f.kind,
                      f.label,
                      f.reference || "—",
                      f.day,
                      pill(f.status),
                      download(f),
                    ])}
                    empty={
                      query
                        ? "No matching documents."
                        : "No files for this month. Use Add attachment to upload supporting evidence."
                    }
                  />
                </section>
              </>
            )}
            {page === audit && (
              <section className="panel space">
                <div className="bar tools">
                  <h2>Activity history</h2>
                  {searchBox}
                </div>
                <Table
                  heads={[
                    "Date & time",
                    "Activity",
                    "Record",
                    "Details",
                    "User",
                  ]}
                  rows={events
                    .filter((e) =>
                      valid(
                        e.name,
                        e.actor,
                        e.note,
                        e.label,
                        activity[e.action],
                      ),
                    )
                    .map((e) => [
                      format(e.at),
                      activity[e.action],
                      e.name || e.label || "—",
                      <span className="wrap">
                        {[e.status, e.day, e.note].filter(Boolean).join(" · ")}
                      </span>,
                      e.actor,
                    ])}
                />
              </section>
            )}
            {page === profile && (
              <>
                <div className="panel bar pad space">
                  <div className="row">
                    <span className="avatar large">{initials}</span>
                    <div>
                      <h2>{p.name}</h2>
                      <p>
                        {p.category} · {p.area}
                      </p>
                    </div>
                  </div>
                  {pill("Active supplier", "green")}
                </div>
                <div className="two space">
                  <Panel title="Company information">
                    {line("Vendor name", p.name)}
                    {line("GST number", c.gst)}
                    {line("Registered address", c.address)}
                    {line("Supplier ID", p.code)}
                    {line("Account status", "Active")}
                  </Panel>
                  <Panel title="Primary contact">
                    {line("Contact person", c.name)}
                    {line("Business email", c.email)}
                    {line("Mobile number", c.phone)}
                    {link("Company users", "Company users", <Users />)}
                  </Panel>
                  <Panel title="Service scope">
                    {line("Supplier category", p.category)}
                    {line("Area of work", p.area)}
                    {line(master, sheets.length)}
                    <p>
                      Aries assigns categories and work areas. Request
                      corrections through support.
                    </p>
                  </Panel>
                  <Panel title="Profile completion">
                    {line(
                      "Contact details",
                      Object.keys(c).length ? format(c.at) : "Pending",
                    )}
                    <div className="track">
                      <div
                        style={{
                          width:
                            ["name", "email", "address", "phone", "gst"].filter(
                              (k) => c[k],
                            ).length *
                              20 +
                            "%",
                        }}
                      />
                    </div>
                    <div className="space">
                      {link(support, support, <Headphones />)}
                    </div>
                  </Panel>
                </div>
              </>
            )}
            {page === "Company users" && (
              <section className="panel space">
                <div className="bar tools">
                  <h2>{p.name}</h2>
                  {newTicket}
                </div>
                <Table
                  heads={["Name", "Access", "Status"]}
                  rows={data.members.map((m: string) => [
                    m,
                    "Supplier",
                    pill("Active", "green"),
                  ])}
                />
                <p className="pad">
                  Aries administrators manage sign-in and access. Open a ticket
                  to request a change.
                </p>
              </section>
            )}
            {page === messages && (
              <div className="two space">
                <Panel title="Coordinator messages">
                  <form className="form space" onSubmit={onSave("message")}>
                    <textarea
                      className="full"
                      name="note"
                      required
                      maxLength={600}
                      placeholder="Write a message"
                    />
                    <button className="primary">Send message</button>
                  </form>
                  {chats.length ? (
                    chats.map(eventRow)
                  ) : (
                    <p>No messages this month.</p>
                  )}
                </Panel>
                <Panel title="Need a tracked response?">
                  <p>Open a ticket for a specific assignment or invoice.</p>
                  <div className="space">{newTicket}</div>
                </Panel>
              </div>
            )}
            {page === support && (
              <div className="two space">
                <Panel title="How can we help?">
                  {task(
                    MessagesSquare,
                    "blue",
                    "Message your coordinator",
                    p.area + " · " + p.category,
                    () => go(messages),
                  )}
                  {task(
                    Ticket,
                    "amber",
                    "Track a request",
                    pending.length + " open · " + tickets.length + " total",
                    () => go(my),
                  )}
                  {task(
                    BookOpen,
                    "green",
                    "Browse guides",
                    "Allocation, documents and billing",
                    () => go(faq),
                  )}
                </Panel>
                <Panel title="Recent support activity">
                  {tickets.length ? (
                    tickets
                      .slice(0, 4)
                      .map((t) =>
                        task(
                          Ticket,
                          "blue",
                          t.subject + " · " + t.id.slice(0, 6),
                          t.status + " · " + format(t.at),
                          () => showTicket(t),
                        ),
                      )
                  ) : (
                    <p>
                      No tickets this month. Create a ticket for a tracked
                      response from Aries.
                    </p>
                  )}
                  {newTicket}
                </Panel>
              </div>
            )}
            {page === my && (
              <section className="panel space">
                <div className="bar tools">
                  <h2>Support requests</h2>
                  {searchBox}
                  {pill(pending.length + " open")}
                </div>
                <Table
                  heads={[
                    "Ticket",
                    "Subject",
                    "Category",
                    "Related record",
                    "Priority",
                    "Status",
                    "Action",
                  ]}
                  rows={tickets
                    .filter((t) =>
                      valid(t.id, t.subject, t.topic, t.reference, t.status),
                    )
                    .map((t) => [
                      "SUP-" + t.id.slice(0, 6),
                      t.subject,
                      t.topic,
                      t.reference || "—",
                      t.priority,
                      pill(
                        t.status,
                        t.status === "Resolved" ? "green" : "amber",
                      ),
                      <button className="link" onClick={() => showTicket(t)}>
                        Open <ChevronRight />
                      </button>,
                    ])}
                />
              </section>
            )}
            {page === faq && (
              <div className="two space">
                <Panel title="Frequently asked questions">
                  {[
                    [
                      "How do I submit a proforma?",
                      "Choose " +
                        usage +
                        " and open a completed sheet. Add your reference, invoice value and file.",
                    ],
                    [
                      "How do I correct a returned invoice?",
                      "Open Work inbox, select Revise PI, review the comments and upload the corrected file.",
                    ],
                    [
                      "Where are my documents?",
                      "Select the reporting month, then open Document centre. You can search by reference or file name.",
                    ],
                    [
                      "How do I log an allocation?",
                      "Select a monthly cell and choose a duty code, or use Edit duty details for readings and notes. Completed sheets are locked.",
                    ],
                  ].map(([q, a]) => (
                    <details key={q} className="line">
                      <summary>{q}</summary>
                      <p>{a}</p>
                    </details>
                  ))}
                </Panel>
                <Panel title="Contact Aries">
                  {task(
                    ClipboardList,
                    "blue",
                    "Operations coordinator",
                    p.category + " · " + p.area,
                    () => go(messages),
                  )}
                  {task(
                    Files,
                    "green",
                    "Invoice support",
                    "References, returns and corrections",
                    () => show("New ticket"),
                  )}
                  {task(
                    Users,
                    "purple",
                    "Account support",
                    "Access and profile changes",
                    () => show("New ticket"),
                  )}
                </Panel>
              </div>
            )}
          </fieldset>
        </main>
      </div>
      <dialog ref={dialog} onCancel={() => show("")} aria-label={modal}>
        <header className="bar">
          <h2>{modal}</h2>
          <button className="bare" aria-label="Close" onClick={() => show("")}>
            <X />
          </button>
        </header>
        <fieldset disabled={busy} className="pad">
          {modal === "Account" && (
            <>
              {org}
              <p>{actor}</p>
              <div className="group space">
                {link(profile, profile)}
                <button onClick={logout}>
                  <LogOut />
                  Sign out
                </button>
              </div>
            </>
          )}
          {modal === "Search" && (
            <>
              <input
                autoFocus
                type="search"
                placeholder="Find a page, vehicle, driver or document"
                style={{ width: "100%" }}
                value={search}
                onChange={(e) => find(e.target.value)}
              />
              {groups
                .flatMap(([, list]) => list)
                .filter(([name]) =>
                  name.toLowerCase().includes(search.toLowerCase()),
                )
                .map(([name, I]) =>
                  task(I, "blue", name, "Open page", () => go(name)),
                )}
              {search &&
                rows
                  .filter((s) =>
                    [s.label, s.driver, s.f?.reference]
                      .join(" ")
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((s) =>
                    task(Car, "green", s.label, s.driver, () =>
                      work(s, "Sheet details"),
                    ),
                  )}
              {search &&
                files
                  .filter((f) =>
                    [f.name, f.reference]
                      .join(" ")
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((f) => (
                    <div key={f.id} className="bar line">
                      {f.name}
                      {download(f)}
                    </div>
                  ))}
            </>
          )}
          {modal === "Edit profile" && (
            <form className="form" onSubmit={onSave("contact")}>
              {Object.entries({
                name: "Contact person",
                email: "Business email",
                phone: "Mobile number",
                gst: "GST number",
                address: "Registered address",
              }).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    required={key === "name" || key === "phone"}
                    name={key}
                    type={key === "email" ? "email" : "text"}
                    defaultValue={c[key]}
                  />
                </label>
              ))}
              <button className="primary full">Save profile</button>
            </form>
          )}
          {modal === "New ticket" && (
            <form className="form" onSubmit={onSave("ticket")}>
              <label className="full">
                Subject
                <input name="subject" required />
              </label>
              <label>
                Category
                <select name="topic">
                  <option>Operations</option>
                  <option>Billing</option>
                  <option>Account</option>
                  <option>Compliance</option>
                </select>
              </label>
              <label>
                Priority
                <select name="priority">
                  <option>Normal</option>
                  <option>High</option>
                </select>
              </label>
              <label className="full">
                Related record
                <input name="reference" />
              </label>
              <label className="full">
                Description
                <textarea name="note" required maxLength={600} />
              </label>
              <button className="primary">Submit ticket</button>
            </form>
          )}
          {modal === "Ticket details" && ticket && (
            <TicketThread {...{ ticket, data, run }} />
          )}
          {modal === "Log service" && (
            <form className="form" onSubmit={onSave("service")}>
              {choice}
              {chooseDay}
              <label>
                Work description
                <input required name="reference" />
              </label>
              <label>
                Progress
                <select name="status">
                  <option>Scheduled</option>
                  <option>In progress</option>
                  <option>Completed</option>
                </select>
              </label>
              <label className="full">
                Service notes
                <textarea name="note" required />
              </label>
              <button className="primary">Save service</button>
            </form>
          )}
          {modal === "Mark allocation" && current && (
            <form className="form" key={asset + day} onSubmit={onSave("mark")}>
              <h3 className="full">
                {current.label} · {day}
              </h3>
              <label>
                Duty status
                <select name="status" defaultValue={record?.status}>
                  {[
                    "Allocated",
                    "On duty",
                    "Completed",
                    "Off duty",
                    "Weekly off",
                    "Maintenance",
                    "Standby",
                    "Unavailable",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Site / assignment
                <input
                  name="site"
                  required
                  defaultValue={record?.site ?? p.area}
                />
              </label>
              {fleet && (
                <>
                  <label className="full">
                    Driver
                    <input
                      name="driver"
                      defaultValue={record?.driver ?? current.driver}
                    />
                  </label>
                  <label>
                    Start km
                    <input
                      type="number"
                      min="0"
                      step=".01"
                      name="start"
                      defaultValue={record?.start}
                    />
                  </label>
                  <label>
                    End km
                    <input
                      type="number"
                      min="0"
                      step=".01"
                      name="end"
                      defaultValue={record?.end}
                    />
                  </label>
                </>
              )}
              <label className="full">
                Remarks
                <textarea
                  name="note"
                  maxLength={600}
                  defaultValue={record?.note}
                />
              </label>
              <button className="primary">Save allocation</button>
            </form>
          )}
          {modal === "Sheet details" && current && (
            <>
              <div className="bar">
                <h2>
                  {current.label} · {month}
                </h2>
                {pill(states[current.state], tones[current.state])}
              </div>
              {current.complete ? (
                <p>
                  Completed · {current.log.length} entries{" "}
                  {fleet &&
                    " · " + current.km + " km · " + current.ot + " overtime"}
                </p>
              ) : (
                <p>
                  Aries must complete the sheet before you can submit a
                  proforma.
                </p>
              )}
              <div className="panel space">
                <Table
                  heads={[
                    "Day",
                    "Allocation",
                    ...(fleet
                      ? ["Vendor readings", "Aries readings", "OT"]
                      : ["Site", "Remarks", "Recorded by"]),
                  ]}
                  rows={Array.from({ length: 31 }, (_, i) => {
                    const d = current.log.find(
                        (l: Row) => +l.day.slice(-2) === i + 1,
                      ),
                      v = current.days?.find((l: Row) => +l.day === i + 1);
                    return d || v
                      ? [
                          i + 1,
                          d?.status || "—",
                          ...(fleet
                            ? [
                                d
                                  ? [d.start, d.end]
                                      .filter(Boolean)
                                      .join(" – ") || "—"
                                  : "—",
                                v ? v.start + " – " + v.end : "—",
                                v?.ot ?? "—",
                              ]
                            : [d?.site, d?.note, d?.actor]),
                        ]
                      : [];
                  }).filter((a) => a.length)}
                />
              </div>
              {pi
                .filter((f) => f.asset === asset)
                .map((f) => (
                  <div key={f.id} className="line">
                    <div className="bar">
                      <b>
                        {f.reference} · {f.status} {f.amount && money(f.amount)}
                      </b>
                      {download(f)}
                    </div>
                    <p>{f.review?.note}</p>
                  </div>
                ))}
            </>
          )}
          {(modal === "Add attachment" ||
            (modal === "Sheet details" &&
              current?.complete &&
              [0, 3].includes(current.state))) && (
            <form
              key={modal}
              className="form panel pad space"
              onSubmit={onSave("attach")}
            >
              {modal === "Add attachment" ? (
                <>
                  {choice}
                  {chooseDay}
                  <label>
                    Document type
                    <select
                      name="kind"
                      defaultValue={fileKind[page] || "Duty slip"}
                    >
                      {(fileKind[page]
                        ? [fileKind[page]]
                        : [
                            "Duty slip",
                            "Compliance",
                            ...(fleet ? ["Maintenance"] : ["Service evidence"]),
                            "Other",
                          ]
                      ).map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <input type="hidden" name="kind" value="Proforma" />
                  <label>
                    Invoice value (₹)
                    <input
                      required
                      name="amount"
                      type="number"
                      min=".01"
                      step=".01"
                    />
                  </label>
                </>
              )}
              <label>
                Reference
                <input
                  name="reference"
                  defaultValue={modal === "Add attachment" ? evidence : ""}
                  required={modal === "Sheet details"}
                />
              </label>
              <label className="full">
                PDF, JPG or PNG · up to 4 MB
                <input
                  name="file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  required
                />
              </label>
              <button className="primary full">
                {modal === "Sheet details"
                  ? "Submit proforma"
                  : "Upload attachment"}
              </button>
            </form>
          )}
          {modal && notice && notice !== "Saved successfully" && (
            <p role="alert">{notice}</p>
          )}
        </fieldset>
      </dialog>
    </div>
  );
}
