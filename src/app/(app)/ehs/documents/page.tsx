"use client";
import { useEffect, useState } from "react";
import { onValue, push, ref, set } from "firebase/database";
import { rtdb } from "@/lib/rtdb";
import { useAuth } from "@/contexts/auth-provider";
import { useEhs } from "@/contexts/ehs-provider";
import { canReopen } from "@/lib/case-decision";
import { caseDocuments, displayDate } from "@/lib/ehs-records";
import { libraryEntry } from "@/lib/safety-library";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from "@/components/ui/dialog";
import { ExternalLink, Download, Plus, FolderOpen } from "lucide-react";
import Link from "next/link";

type Entry = ReturnType<typeof libraryEntry> & {
  createdAt: string;
  by: string;
  id: string;
};
const path = "ehs/safetyLibrary";
const input = "w-full rounded-lg border bg-white px-3 py-2 text-sm";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60";
const secondary =
  "inline-flex items-center justify-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50";

export default function SafetyLibrary() {
  const { user } = useAuth(),
    { observations } = useEhs();
  const allowed = !!user && canReopen(user.role);
  const [docs, setDocs] = useState<Entry[]>([]),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState(""),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    if (!user) return;
    return onValue(
      ref(rtdb, path),
      (snap) => {
        const rows: Entry[] = [];
        snap.forEach((child) => {
          const raw = child.val();
          try {
            rows.push({
              ...libraryEntry(raw.name, raw.category, raw.url),
              by: raw.by,
              id: child.key!,
              createdAt: new Date(raw.createdAt).toISOString(),
            });
          } catch {
            /* Skip malformed records and unsafe links. */
          }
        });
        setDocs(rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        setLoading(false);
        setLoadError(false);
      },
      () => {
        setLoadError(true);
        setLoading(false);
      },
    );
  }, [user?.id]);
  const categories = Array.from(new Set(docs.map((d) => d.category))).sort();
  const visible = docs.filter(
    (d) =>
      (!filter || filter === d.category) &&
      (d.name + " " + d.category)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user || !canReopen(user.role) || busy) return;
    const form = new FormData(e.currentTarget);
    setError("");
    setBusy(true);
    try {
      const data = libraryEntry(
        String(form.get("name")),
        String(form.get("category")),
        String(form.get("url")),
      );
      const category =
        categories.find(
          (c) => c.toLowerCase() === data.category.toLowerCase(),
        ) || data.category;
      if (docs.some((d) => d.url === data.url && d.category === category))
        throw Error("This link is already listed in this category.");
      await set(push(ref(rtdb, path)), {
        ...data,
        category,
        by: user.id,
        createdAt: new Date().toISOString(),
      });
      setFilter("");
      setQuery("");
      setOpen(false);
      setNotice("Document added to the library.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add document.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ehs-page text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Safety library</h1>
          <p className="mt-1 text-sm text-slate-600">
            Find reusable safety documents by name or category.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/downloads" className={secondary}>
            Company forms & documents ↗
          </Link>
          {allowed && (
            <button
              type="button"
              className={primary}
              onClick={() => {
                setError("");
                setOpen(true);
              }}
            >
              <Plus size={17} />
              Add document
            </button>
          )}
        </div>
      </header>
      <Link
        href="/ehs/documents/register"
        target="_blank"
        rel="noopener noreferrer"
        className="flex flex-wrap items-center gap-4 rounded-xl border border-blue-200 bg-blue-50 p-5 text-blue-900"
      >
        <FolderOpen size={26} />
        <div className="flex-1">
          <strong>Case document register</strong>
          <p className="text-sm">
            {caseDocuments(observations).length} attachments from observation
            stages
          </p>
        </div>
        <span className={secondary}>
          Open register <ExternalLink size={16} />
        </span>
      </Link>
      <section className="rounded-xl border bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b p-4">
          <h2 className="font-semibold">
            Library documents ({visible.length})
          </h2>
          <input
            type="search"
            aria-label="Search documents"
            placeholder="Search name or category"
            className={input + " min-w-40 flex-1"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Filter category"
            className="max-w-full rounded-lg border p-2 text-sm"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button
            className="text-sm text-blue-700"
            onClick={() => {
              setQuery("");
              setFilter("");
            }}
          >
            Reset
          </button>
        </div>
        {notice && (
          <p role="status" className="px-4 pt-3 text-sm text-green-800">
            {notice}
          </p>
        )}
        {loadError || loading || !visible.length ? (
          <p className="p-8 text-center text-slate-600">
            {loadError
              ? "Library unavailable. Check your access and refresh."
              : loading
                ? "Loading documents…"
                : docs.length
                  ? "No matching documents."
                  : "No reusable documents have been added yet."}
          </p>
        ) : (
          <ul className="divide-y">
            {visible.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center gap-3 p-4 text-sm"
              >
                <div className="min-w-0 flex-1 basis-48 break-words">
                  <strong>{d.name}</strong>
                  <p className="mt-1 text-xs text-slate-500">
                    Added {displayDate(d.createdAt)}
                  </p>
                </div>
                <span className="max-w-full break-words rounded bg-blue-50 px-3 py-1 text-blue-800">
                  {d.category}
                </span>
                <a
                  className={secondary}
                  href={d.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open <ExternalLink size={14} />
                </a>
                <a
                  className={secondary}
                  href={d.url}
                  download
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Download size={14} />
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t p-4 text-xs text-slate-600">
          If the file opens in a viewer, use its download button. Access depends
          on the file owner’s sharing settings.
        </p>
      </section>
      {allowed && (
        <Dialog
          open={open}
          onOpenChange={(v) => {
            if (!busy) setOpen(v);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add safety document</DialogTitle>
              <DialogDescription>
                Use a link that library readers have permission to open.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={save} className="space-y-4 text-sm">
              <label className="block">
                Document name
                <input className={input} name="name" maxLength={150} required />
              </label>
              <label className="block">
                Category
                <input
                  className={input}
                  name="category"
                  list="safety-categories"
                  placeholder="Choose or type a category"
                  maxLength={80}
                  required
                />
              </label>
              <datalist id="safety-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <label className="block">
                Document link
                <input
                  className={input}
                  name="url"
                  type="url"
                  required
                  placeholder="https://"
                />
              </label>
              {error && (
                <p role="alert" className="text-red-700">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </button>
                <button disabled={busy} className={primary}>
                  {busy ? "Saving…" : "Save document"}
                </button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
