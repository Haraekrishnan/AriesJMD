import type { EhsObservation } from "./types";

export function caseLabel(o: Pick<EhsObservation, "parentId" | "id">) {
  return (
    "CAPA-" +
    (o.parentId || o.id).slice(-6).toUpperCase() +
    (o.parentId ? " / " + o.id.slice(-6).toUpperCase() : "")
  );
}
export type Finding = Pick<
  EhsObservation,
  "category" | "severity" | "description"
> & { assigneeId: string; targetDate: string };
export function validateFindings(rows: Finding[]) {
  if (rows.length < 2) throw Error("Enter at least two sub-observations.");
  const seen = new Set<string>();
  for (const row of rows) {
    const text = row.description.trim().toLowerCase();
    if (!text || text.length > 3000 || seen.has(text) || /[<>]/.test(text))
      throw Error(
        "Give each finding a distinct plain-text description without angle brackets.",
      );
    seen.add(text);
  }
}
export function libraryEntry(name: string, category: string, link: string) {
  name = name.trim();
  category = category.trim();
  if (!name || !category || name.length > 150 || category.length > 80)
    throw Error("Enter a document name and category.");
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    throw Error("Enter a valid HTTPS link.");
  }
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Use an HTTPS link without embedded credentials.");
  return { name, category, url: url.href };
}

export function canDeleteLibraryEntry(
  actor: { id: string; role: string } | null | undefined,
  by: string,
) {
  return !!actor?.id && (actor.role === "Admin" || actor.id === by);
}

export function matchesLibraryEntry(
  current: unknown,
  entry: ReturnType<typeof libraryEntry> & { by: string; createdAt: string },
) {
  if (!current || typeof current !== "object") return false;
  const row = current as typeof entry;
  try {
    const normalized = libraryEntry(row.name, row.category, row.url);
    return (
      row.by === entry.by &&
      new Date(row.createdAt).toISOString() === entry.createdAt &&
      normalized.name === entry.name &&
      normalized.category === entry.category &&
      normalized.url === entry.url
    );
  } catch {
    return false;
  }
}
