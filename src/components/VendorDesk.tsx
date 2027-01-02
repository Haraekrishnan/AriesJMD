"use client";
import { useEffect, useState, useRef } from "react";
import {
  LayoutDashboard,
  CalendarDays,
  FileText,
  History,
  Building2,
  Headphones,
  Users,
  Truck,
  LogOut,
  RefreshCw,
} from "lucide-react";
import SupplierWorkspace, { TicketThread } from "./SupplierWorkspace";
import AllocationMonth, { fromSupplier } from "./AllocationMonth";
import styles from "./VendorDesk.module.css";

const endpoint = "/api/agreements/vendors";
class VendorSessionExpired extends Error {}
async function api(payload: any, file?: File) {
  const form = new FormData();
  form.set("payload", JSON.stringify(payload));
  if (file) form.set("file", file);
  const res = await fetch(endpoint, {
    method: "POST",
    headers: file ? {} : { "Content-Type": "application/json" },
    body: file ? form : JSON.stringify(payload),
  });
  if (!res.ok) {
    if (res.status === 401 && !payload.company && payload.action !== "login")
      throw new VendorSessionExpired();
    throw Error((await res.json()).message);
  }
  if (payload.action === "download") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await res.blob());
    a.download = payload.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  return res.json();
}
const values = (f: HTMLFormElement) => Object.fromEntries(new FormData(f));
const when = (at: number) =>
  new Date(at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const today = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
const brand = (
  <div className={styles.brand}>
    <img width="28" height="28" src="/favicon.ico" alt="" />
    Aries Marine JMD <span>Supplier workspace</span>
  </div>
);
function VendorLogin() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className={styles.desk}>
      <header>{brand}</header>
      <form
        className={styles.login}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api({ action: "login", ...values(e.currentTarget) });
            localStorage.removeItem("aries-userId-v1");
            location.replace("/vendor");
          } catch (err: any) {
            setError(err.message);
            setBusy(false);
          }
        }}
      >
        <h1>Vendor sign in</h1>
        <p>Use the account issued by your Aries administrator.</p>
        <label>
          Email
          <input required name="email" type="email" autoComplete="username" />
        </label>
        <label>
          Password
          <input
            required
            name="password"
            type="password"
            autoComplete="current-password"
          />
        </label>
        {error && <strong role="alert">{error}</strong>}
        <button disabled={busy} className={styles.primary}>
          Sign in
        </button>
      </form>
    </main>
  );
}
function Setup({ dir, run }: any) {
  const [id, pick] = useState(""),
    [category, setCategory] = useState(dir.categories[0]);
  const current = dir.orgs.find((o: any) => o.id === id);
  return (
    <>
      <section>
        <h2>Vendor access</h2>
        <p>Share this sign-in link with authorised suppliers only.</p>
        <a target="_blank" rel="noreferrer" href="/">
          {location.origin}/
        </a>
        <form
          className={styles.row}
          key={id}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run("scope", {
              ...Object.fromEntries(f),
              ids: f.getAll("ids"),
              org: id,
            });
          }}
        >
          <label>
            Company
            <select
              required
              value={id}
              onChange={(e) => {
                pick(e.target.value);
                setCategory(
                  dir.orgs.find((o: any) => o.id === e.target.value)
                    ?.category || dir.categories[0],
                );
              }}
            >
              <option value="">Choose vendor</option>
              {dir.vendors.map((v: any) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select
              value={category}
              disabled={!!current}
              onChange={(e) => setCategory(e.target.value)}
            >
              {dir.categories.map((c: string) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <input type="hidden" name="category" value={category} />
          <label>
            Work area
            <input name="area" required defaultValue={current?.area} />
          </label>
          {category === dir.categories[0] ? (
            <label>
              Assigned vehicles · Ctrl for multiple
              <select
                multiple
                name="ids"
                required
                defaultValue={Object.keys(current?.assets || {})}
              >
                {dir.vehicles.map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Services · one per line
              <textarea
                required
                name="services"
                defaultValue={Object.values(current?.assets || {}).join("\n")}
              />
            </label>
          )}
          <button className={styles.primary}>Save assignments</button>
        </form>
      </section>
      <section>
        <h2>Create vendor user</h2>
        <form
          className={styles.row}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = e.currentTarget;
            if (await run("create", values(f))) f.reset();
          }}
        >
          <label>
            Assigned company
            <select required name="org" defaultValue="">
              <option value="">Select company</option>
              {dir.orgs.map((o: any) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Full name
            <input required name="name" />
          </label>
          <label>
            Email
            <input required name="email" type="email" />
          </label>
          <label>
            Password
            <input
              required
              minLength={10}
              name="password"
              type="password"
              autoComplete="new-password"
            />
          </label>
          <button className={styles.primary}>Create account</button>
        </form>
      </section>
      <section>
        <h2>Vendor users · {dir.users.length}</h2>
        {dir.users.map((u: any) => (
          <form
            className={styles.row}
            key={u.email}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              if (await run("reset", { email: u.email, ...values(f) }))
                f.reset();
            }}
          >
            <b>
              {u.name} · {dir.orgs.find((o: any) => o.id === u.org)?.name}
            </b>
            {u.email}
            <button
              type="button"
              onClick={() => run("toggle", { email: u.email })}
            >
              {u.enabled ? "Disable" : "Enable"}
            </button>
            <input
              placeholder="New password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              name="password"
            />
            <button>Reset password</button>
          </form>
        ))}
      </section>
    </>
  );
}
const pages = [
  "Overview",
  "Daily allocation",
  "Usage & proformas",
  "Documents",
  "Activity log",
  "Vendor profile",
  "Support",
  "Vendor users",
];
const icons = [
  LayoutDashboard,
  CalendarDays,
  Truck,
  FileText,
  History,
  Building2,
  Headphones,
  Users,
];
export default function VendorDesk({
  initialOrg = "",
  initialPage = 0,
  initialAsset = "",
  company = false,
  admin = false,
  initialMonth = today().slice(0, 7),
}: {
  initialOrg?: string;
  initialPage?: number;
  initialAsset?: string;
  company?: boolean;
  admin?: boolean;
  initialMonth?: string;
}) {
  const [dir, setDir] = useState<any>(),
    [org, select] = useState(initialOrg),
    [data, setData] = useState<any>(),
    [month, setMonth] = useState(initialMonth),
    [page, go] = useState(admin ? 7 : initialPage),
    [asset, choose] = useState(initialAsset),
    [day, date] = useState(today().startsWith(month) ? today() : month + "-01"),
    [busy, setBusy] = useState(false),
    [notice, tell] = useState(""),
    [kind, setKind] = useState(company ? "Purchase order" : "Duty slip");
  const [signedOut, setSignedOut] = useState(false);
  const seq = useRef(0);
  async function load() {
    const n = ++seq.current;
    setSignedOut(false);
    setBusy(true);
    try {
      let id = org;
      if (company) {
        const d = await api({ action: "directory", company, setup: admin });
        if (n !== seq.current) return;
        setDir(d);
        if (!id && d.orgs.length) {
          select(d.orgs[0].id);
          return;
        }
        if (!id) return;
      }
      const result = await api({ action: "load", org: id, month, company });
      if (n === seq.current) {
        setData({ ...result, loadedMonth: month });
        choose((old) =>
          result.summaries.some((s: any) => s.id === old)
            ? old
            : result.summaries[0]?.id || "",
        );
      }
    } catch (e: any) {
      if (n !== seq.current) return;
      if (e instanceof VendorSessionExpired) {
        setData(undefined);
        setSignedOut(true);
      } else tell(e.message || "Could not load records");
      return false;
    } finally {
      if (n === seq.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (company) setData(undefined);
    tell("");
    void load();
    return () => {
      seq.current++;
    };
  }, [org, month]);
  async function run(action: string, fields: any = {}, file?: File) {
    setBusy(true);
    tell("");
    try {
      await api(
        {
          action,
          company,
          org,
          asset,
          month,
          day,
          version: data?.version,
          ...fields,
        },
        file,
      );
      if (action !== "download") {
        if ((await load()) !== false) tell("Saved successfully");
      }
      return true;
    } catch (e: any) {
      if (e instanceof VendorSessionExpired) location.replace("/vendor");
      else tell(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const s = data?.summaries.find((x: any) => x.id === asset);
  const logs = data?.days.filter((x: any) => x.asset === asset) || [],
    record = logs.find((x: any) => x.day === day);
  const files = data?.files || [],
    invoices = files.filter((f: any) => f.kind === "Proforma");
  const invoice = invoices.find(
    (f: any) => f.asset === asset && f.status !== "Returned",
  );
  const nav = (i: number) => {
    go(i);
    tell("");
  };
  const download = (f: any) => (
    <button
      type="button"
      onClick={() => run("download", { id: f.id, name: f.name })}
    >
      Download
    </button>
  );
  const messages =
    data?.events.filter((e: any) => e.action === "message") || [];
  function events(list: any[]) {
    return list.length ? (
      list.map((e: any) => (
        <article key={e.id}>
          <b>
            {e.label} {e.action === "message" ? "Support" : e.action} {e.day}{" "}
            {e.status} {e.name}
          </b>
          <p>{e.note}</p>
          <small>
            {e.actor} · {when(e.at)}
          </small>
        </article>
      ))
    ) : (
      <p>No entries this month.</p>
    );
  }
  if (!company && data && data.loadedMonth !== month && !busy && notice)
    return (
      <div role="alert">
        {notice} <button onClick={() => load()}>Retry</button>
      </div>
    );
  if (!company && data)
    return (
      <SupplierWorkspace
        {...{
          data,
          run,
          month,
          setMonth,
          day,
          date,
          asset,
          choose,
          busy,
          notice,
        }}
        refresh={load}
        logout={async () => {
          await api({ action: "logout" });
          location.replace("/");
        }}
      />
    );
  if (!company && signedOut) return <VendorLogin />;
  if (!company && !data && !notice)
    return (
      <main className={styles.desk}>
        <header>{brand}</header>
        <p role="status">Opening supplier workspace…</p>
      </main>
    );
  return (
    <div className={styles.desk}>
      {!company && (
        <header>
          {brand}
          <span>{data?.actor}</span>
          <button
            onClick={async () => {
              await api({ action: "logout" });
              location.replace("/vendor");
            }}
          >
            <LogOut size={15} /> Sign out
          </button>
        </header>
      )}
      <fieldset
        disabled={busy}
        className={company ? styles.company : styles.workspace}
      >
        <nav>
          {!company && <h2>{data?.profile.name}</h2>}
          {pages.map((p, i) => {
            const Icon = icons[i];
            return i === 7 && !admin ? null : (
              <button key={p} aria-pressed={page === i} onClick={() => nav(i)}>
                <Icon size={16} />
                {p}
              </button>
            );
          })}
        </nav>
        <div className={styles.content}>
          <div className={styles.row}>
            <div style={{ flex: 1 }}>
              <h1>{page === 0 ? "Supplier overview" : pages[page]}</h1>
              {page !== 7 && data && (
                <p>
                  {data.profile.name} · {data.profile.area} ·{" "}
                  {data.profile.category}
                </p>
              )}
            </div>
            {company && page !== 7 && (
              <select
                aria-label="Vendor"
                value={org}
                onChange={(e) => select(e.target.value)}
              >
                {dir?.orgs.map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            )}
            {page !== 7 && (
              <input
                aria-label="Reporting month"
                type="month"
                value={month}
                onChange={(e) => {
                  if (e.target.value) {
                    setMonth(e.target.value);
                    date(e.target.value + "-01");
                  }
                }}
              />
            )}
            <button
              onClick={() => {
                tell("");
                load();
              }}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
          {notice && <strong role="status">{notice}</strong>}
          {busy && <p>Loading…</p>}
          {page === 7 && dir && <Setup dir={dir} run={run} />}
          {page !== 7 && company && !dir?.orgs.length && !busy && (
            <section>
              No assigned suppliers. Configure access in Account → Vendor users.
            </section>
          )}
          {data && page === 0 && (
            <>
              <div className={styles.cards}>
                {[
                  [
                    data.fleet ? "Assigned vehicles" : "Services",
                    data.summaries.length,
                    1,
                  ],
                  ["Daily entries", data.days.length, 1],
                  [
                    "Completed sheets",
                    data.summaries.filter((x: any) => x.complete).length,
                    2,
                  ],
                  [
                    "Under review",
                    invoices.filter((f: any) => f.status === "Under review")
                      .length,
                    2,
                  ],
                  [
                    "Approved",
                    invoices.filter((f: any) => f.status === "Approved").length,
                    2,
                  ],
                ].map(([title, count, i]) => (
                  <button key={title} onClick={() => nav(i)}>
                    {title}
                    <b>{count}</b>
                  </button>
                ))}
              </div>
              <div className={styles.grid}>
                <section>
                  <h2>Action centre</h2>
                  {data.summaries.map((x: any) => {
                    const pi = invoices.find((f: any) => f.asset === x.id);
                    return (
                      <article key={x.id}>
                        <button
                          onClick={() => {
                            choose(x.id);
                            nav(x.complete ? 2 : 1);
                          }}
                        >
                          {x.label} →
                        </button>
                        <p>
                          {x.driver}{" "}
                          {pi?.status ||
                            (x.complete
                              ? "Ready for proforma"
                              : "Allocation open")}
                        </p>
                      </article>
                    );
                  })}
                </section>
                <section>
                  <h2>Recent activity</h2>
                  {events(data.events.slice(0, 4))}
                  <button onClick={() => nav(4)}>View activity</button>
                </section>
                <div>
                  <section>
                    <h2>Vendor profile</h2>
                    <p>{data.contact.name || "Contact details pending"}</p>
                    <button onClick={() => nav(5)}>View profile</button>
                  </section>
                  <section>
                    <h2>Support</h2>
                    {events(messages.slice(0, 1))}
                    <button onClick={() => nav(6)}>Open conversation</button>
                  </section>
                </div>
              </div>
            </>
          )}

          {data && s && [1, 2, 3].includes(page) && (
            <>
              <section className={styles.row}>
                <label>
                  {data.fleet ? "Vehicle" : "Service"}
                  <select
                    value={asset}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {data.summaries.map((x: any) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
                {data.fleet && <b>{s.driver || "No assigned driver"}</b>}
                <b>{s.complete ? "Sheet completed" : "Sheet open"}</b>
                {page !== 2 && (
                  <label>
                    Allocation date
                    <input
                      type="date"
                      value={day}
                      min={month + "-01"}
                      max={
                        month +
                        "-" +
                        new Date(
                          +month.slice(0, 4),
                          +month.slice(5),
                          0,
                        ).getDate()
                      }
                      onChange={(e) => date(e.target.value)}
                    />
                  </label>
                )}
                {company && !data.fleet && !invoice && (
                  <button onClick={() => run("close")}>
                    {s.complete ? "Reopen sheet" : "Mark complete"}
                  </button>
                )}
              </section>
              {page === 1 && (
                <>
                  {company && (
                    <AllocationMonth
                      key={org + month}
                      month={month}
                      rows={fromSupplier(data)}
                      inspect={(r, d) => {
                        choose(r.id);
                        date(d);
                      }}
                    />
                  )}
                  {!company && !s.complete && !invoice && (
                    <section>
                      <h2>Mark daily allocation</h2>
                      <form
                        className={styles.row}
                        key={asset + day + record?.at}
                        onSubmit={(e) => {
                          e.preventDefault();
                          run("mark", values(e.currentTarget));
                        }}
                      >
                        <label>
                          Duty status
                          <select name="status" defaultValue={record?.status}>
                            {[
                              "Allocated",
                              "On duty",
                              "Completed",
                              "Off duty",
                              "Unavailable",
                            ].map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Site / assignment
                          <input
                            required
                            name="site"
                            defaultValue={record?.site ?? data.profile.area}
                          />
                        </label>
                        {data.fleet && (
                          <>
                            <label>
                              Driver
                              <input
                                name="driver"
                                defaultValue={record?.driver ?? s.driver}
                              />
                            </label>
                            <label>
                              Start km
                              <input
                                type="number"
                                step=".01"
                                min="0"
                                name="start"
                                defaultValue={record?.start}
                              />
                            </label>
                            <label>
                              End km
                              <input
                                type="number"
                                step=".01"
                                min="0"
                                name="end"
                                defaultValue={record?.end}
                              />
                            </label>
                          </>
                        )}
                        <label>
                          Remarks
                          <input name="note" defaultValue={record?.note} />
                        </label>
                        <button className={styles.primary}>
                          {record ? "Update allocation" : "Save allocation"}
                        </button>
                      </form>
                    </section>
                  )}
                  <section>
                    <h2>Daily log · {logs.length}</h2>
                    {logs
                      .sort((a: any, b: any) => b.day.localeCompare(a.day))
                      .map((x: any) => (
                        <article key={x.id}>
                          <button onClick={() => date(x.day)}>{x.day}</button>{" "}
                          <b>
                            {x.status} · {x.site}
                          </b>{" "}
                          {x.driver}{" "}
                          {x.start && x.start + " – " + (x.end || "…") + " km"}
                          <p>{x.note}</p>
                          <small>
                            {x.actor} · {when(x.at)}
                          </small>
                        </article>
                      ))}
                  </section>
                </>
              )}
              {page === 2 && (
                <section>
                  <h2>Monthly summary · {s.label}</h2>
                  <p>
                    {logs.length} daily entries{" "}
                    {s.km !== undefined &&
                      " · " + s.km + " km · Overtime " + s.ot}
                  </p>
                  {!s.complete && (
                    <p>
                      Proforma submission opens when Aries completes the monthly
                      sheet.
                    </p>
                  )}
                  {(s.days || logs.length > 0) && (
                    <table>
                      <thead>
                        <tr>
                          <th>Day</th>
                          <th>Vendor allocation</th>
                          <th>Vendor readings</th>
                          <th>Aries readings</th>
                          <th>Overtime</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from({ length: 31 }, (_, i) => {
                          const x = logs.find(
                              (l: any) => +l.day.slice(-2) === i + 1,
                            ),
                            y = s.days?.find((l: any) => +l.day === i + 1);
                          return !x && !y ? null : (
                            <tr key={i}>
                              <td>{i + 1}</td>
                              <td>
                                {x?.status} {x?.site} {x?.driver} {x?.note}
                              </td>
                              <td>
                                {x?.start} – {x?.end}
                              </td>
                              <td>
                                {y?.start} – {y?.end}
                              </td>
                              <td>{y?.ot}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </section>
              )}
              {(company
                ? page === 3
                : page !== 2 || (s.complete && !invoice)) && (
                <section>
                  <h2>{page === 2 ? "Submit proforma" : "Add attachment"}</h2>
                  <form
                    key={asset + day + page}
                    className={styles.row}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const f = e.currentTarget,
                        fields = values(f),
                        file = fields.file as File;
                      delete fields.file;
                      if (await run("attach", fields, file)) f.reset();
                    }}
                  >
                    {page === 2 ? (
                      <input type="hidden" name="kind" value="Proforma" />
                    ) : (
                      <label>
                        Document type
                        <select
                          name="kind"
                          value={kind}
                          onChange={(e) => setKind(e.target.value)}
                        >
                          {(company
                            ? ["Purchase order", "Contract", "Payment advice"]
                            : ["Duty slip", "Other"]
                          ).map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label>
                      {page === 2 ? "Proforma number" : "Reference"}
                      <input
                        name="reference"
                        required={page === 2 || company}
                      />
                    </label>
                    {company && (
                      <>
                        <label>
                          {kind === "Payment advice"
                            ? "Paid amount"
                            : "Document value"}{" "}
                          (INR)
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            name="amount"
                          />
                        </label>
                        {kind !== "Payment advice" && (
                          <label>
                            {kind === "Contract"
                              ? "Valid through"
                              : "Delivery due"}
                            <input type="date" min={day} name="until" />
                          </label>
                        )}
                        <label>
                          {kind === "Payment advice"
                            ? "Invoice reference"
                            : "Scope / items"}
                          <input name="note" />
                        </label>
                      </>
                    )}
                    <label>
                      PDF, JPG or PNG · up to 4 MB
                      <input
                        type="file"
                        name="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        required
                      />
                    </label>
                    <button className={styles.primary}>
                      Upload to Dropbox
                    </button>
                  </form>
                </section>
              )}
              <section>
                <h2>
                  {page === 2 ? "Proformas" : "Attachments"} · {s.label}
                </h2>
                {!files.some(
                  (f: any) =>
                    f.asset === asset && (page !== 2 || f.kind === "Proforma"),
                ) && <p>No documents yet.</p>}
                {files
                  .filter(
                    (f: any) =>
                      f.asset === asset &&
                      (page !== 2 || f.kind === "Proforma"),
                  )
                  .map((f: any) => (
                    <article key={f.id}>
                      <b>
                        {f.day} · {f.kind} {f.reference}{" "}
                        {f.amount ? "₹" + f.amount.toLocaleString("en-IN") : ""}{" "}
                        · {f.status}
                      </b>{" "}
                      {download(f)}
                      <p>
                        {f.name} {f.note} {f.until} · {f.actor} · {when(f.at)}
                      </p>
                      {f.review && (
                        <small>
                          {f.review.actor} · {when(f.review.at)} ·{" "}
                          {f.review.note}
                        </small>
                      )}
                      {company && page === 2 && f.status === "Under review" && (
                        <form
                          className={styles.row}
                          onSubmit={(e) => {
                            e.preventDefault();
                            run("review", {
                              ...values(e.currentTarget),
                              id: f.id,
                            });
                          }}
                        >
                          <select aria-label="Decision" name="status">
                            <option>Returned</option>
                            <option disabled={!s.complete}>Approved</option>
                          </select>
                          <input placeholder="Reviewer comments" name="note" />
                          <button>Save decision</button>
                        </form>
                      )}
                    </article>
                  ))}
              </section>
            </>
          )}
          {data && page === 4 && <section>{events(data.events)}</section>}
          {data && page === 5 && (
            <section>
              <h2>Supplier contact</h2>
              <form
                className={styles.row}
                key={org}
                onSubmit={(e) => {
                  e.preventDefault();
                  run("contact", values(e.currentTarget));
                }}
              >
                {Object.entries({
                  name: "Contact person",
                  email: "Contact email",
                  phone: "Phone",
                  address: "Address",
                  gst: "GST number",
                }).map(([k, label]) => (
                  <label key={k}>
                    {label}
                    <input
                      name={k}
                      readOnly={company}
                      defaultValue={data.contact[k]}
                      type={k === "email" ? "email" : "text"}
                      required
                    />
                  </label>
                ))}
                {!company && <button>Save profile</button>}
              </form>
            </section>
          )}
          {data && page === 6 && (
            <section>
              <h2>Support tickets</h2>
              {data.tickets.map((t: any) => (
                <TicketThread key={t.id} ticket={t} data={data} run={run} />
              ))}
              <h2>Monthly support conversation</h2>
              <form
                className={styles.row}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  if (await run("message", values(f))) f.reset();
                }}
              >
                <textarea
                  required
                  name="note"
                  maxLength={600}
                  placeholder="Write a message"
                  style={{ flex: 1 }}
                />
                <button className={styles.primary}>Send message</button>
              </form>
              {events(messages)}
            </section>
          )}
        </div>
      </fieldset>
    </div>
  );
}
