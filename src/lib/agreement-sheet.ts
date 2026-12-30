import { differenceInCalendarDays, parseISO } from "date-fns";
import { cells, excelDate, profileValues } from "./leave-sheet";
import type { ManpowerProfile } from "./types";
export const headers = [
  "Sl. No.",
  "Employee Name",
  "Employee ID",
  "Site Name",
  "Designation",
  "Joining Date",
  "Agreement Start Date",
  "Agreement Expiry Date",
  "Remaining Days",
  "Agreement Status",
  "Remarks",
];
export type Entry = {
  values: string[];
  version: number;
  by: string;
  at: number;
};
export type Person = ManpowerProfile & { agreements?: Record<string, Entry> };
export const empty = () => Array<string>(11).fill("");
export function calculate(values: string[], today: Date) {
  const v = values.slice();
  const left = differenceInCalendarDays(parseISO(v[7]), today);
  v[8] = Number.isFinite(left) ? String(left) : "";
  v[9] =
    v[8] === ""
      ? ""
      : left < 0
        ? "Expired"
        : left <= 30
          ? "Expiring Soon"
          : "Active";
  return v;
}
export function dateValue(value: string) {
  const match = value
    .trim()
    .match(/^(\d{1,2})[- /]([a-z]{3})[- /](\d{2}|\d{4})$/i);
  if (!match) return excelDate(value);
  const month =
    "jan feb mar apr may jun jul aug sep oct nov dec"
      .split(" ")
      .indexOf(match[2].toLowerCase()) + 1;
  return excelDate([match[1], month, match[3]].join("/"));
}
export function matchPerson(v: string[], people: Person[]) {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const matches = people.filter(
    (p) =>
      (!v[1] || norm(p.name) === norm(v[1])) &&
      (!v[2] || norm(p.employeeCode || "") === norm(v[2])),
  );
  return (v[1] || v[2]) && matches.length === 1 ? matches[0] : undefined;
}
export function applyCells(
  base: string[],
  col: number,
  data: string[],
  people: Person[],
  projects: { id: string; name: string }[],
) {
  if (col + data.length > 11) throw Error("Paste only columns A to K.");
  const v = base.slice();
  if (col === 1 && data.length === 1) v[2] = "";
  if (col === 2) v[1] = "";
  data.forEach((value, i) => {
    const k = col + i;
    if (k === 0 || k === 8 || k === 9) return;
    v[k] = k >= 5 && k <= 7 ? dateValue(value) || value : value;
  });
  if (col <= 2) {
    const person = matchPerson(v, people);
    if (person) {
      const p = profileValues(person, projects);
      v[1] = person.name;
      v[2] = person.employeeCode || "";
      const defaults = [p.area || "JMD", p.designation, p.joined];
      defaults.forEach((x, i) => {
        if (col + data.length <= 3 + i || !v[i + 3]) v[i + 3] = x;
      });
    }
  }
  return v;
}

export function range(text: string, col: number) {
  const grid = cells(text).filter((r) => r.some(Boolean));
  const normalize = (value: string) =>
    value.toLowerCase().replace(/[^a-z]/g, "");
  const header = grid.findIndex(
    (row) =>
      row.some((c) => normalize(c) === "employeename") &&
      row.some((c) => normalize(c) === "employeeid"),
  );
  const rows = grid.slice(header + 1);
  if (!rows.length) throw Error("Copy at least one data row.");
  const nameIndex =
    header < 0
      ? -1
      : grid[header].findIndex((c) => normalize(c) === "employeename");
  if (nameIndex === 1 || rows[0].length === 11) col = 0;
  else if (nameIndex === 0 || (rows[0].length === 10 && col === 0)) col = 1;
  if (
    header >= 0 &&
    rows.some((r) => r.length + col > 11 && r.slice(11 - col).every((c) => !c))
  ) {
    for (const row of rows)
      if (row.slice(11 - col).every((c) => !c))
        row.length = Math.min(row.length, 11 - col);
  }
  return { rows, col };
}
export function clipboardSheet(rows: string[][], today: Date) {
  const quote = (s: string) => {
    // Keep user-entered formulas as literal text in spreadsheet applications.
    const text = /^\s*[=+@-]/.test(s) && !/^-[0-9]+$/.test(s) ? "'" + s : s;
    return /["\r\n\t]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  };
  return [
    headers,
    ...rows.map((row, i) => {
      const v = calculate(row, today);
      v[0] = String(i + 1);
      return v;
    }),
  ]
    .map((r) => r.map(quote).join("\t"))
    .join("\r\n");
}
export function check(v: string[], people: Person[]) {
  if (!matchPerson(v, people)) return "Check employee name and ID";
  if (!v[3].trim()) return "Enter site";
  for (const i of [5, 6, 7])
    if ((i !== 5 || v[i]) && (!v[i] || dateValue(v[i]) !== v[i]))
      return "Check " + headers[i];
  return v[7] < v[6] ? "Expiry precedes start" : "";
}
export async function exportSheet(rows: string[][], today: Date) {
  const Excel = await import("exceljs");
  const book = new Excel.Workbook(),
    sheet = book.addWorksheet("Agreements", {
      views: [{ state: "frozen", xSplit: 2, ySplit: 2 }],
    });
  sheet.columns = [9, 29, 17, 16, 28, 17, 22, 22, 19, 22, 35].map((width) => ({
    width,
  }));
  sheet.mergeCells("A1:K1");
  sheet.getCell("A1").value = "JMD SITE";
  sheet.addRow(headers);
  rows.forEach((row, i) => {
    const values = calculate(row, today);
    const r = sheet.addRow(
      values.map((v, j) =>
        j === 0
          ? i + 1
          : j >= 5 && j <= 7 && v && dateValue(v) === v
            ? new Date(v + "T00:00:00Z")
            : j === 8 && v !== ""
              ? Number(v)
              : v,
      ),
    );
    for (const c of [6, 7, 8]) r.getCell(c).numFmt = "dd-mmm-yy";
  });
  sheet.autoFilter = "A2:K2";
  sheet.eachRow((r, i) => {
    r.height = i <= 2 ? 26 : 20;
    r.eachCell((c, j) => {
      const color =
        i === 1
          ? "C5D9F1"
          : i === 2
            ? "1F4E78"
            : j === 1
              ? "00B5E2"
              : i % 2
                ? "FFFFFF"
                : "F2F7FB";
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF" + color },
      };
      c.font = {
        bold: i <= 2,
        color: {
          argb:
            "FF" +
            (i === 2
              ? "FFFFFF"
              : i > 2 && [9, 10].includes(j)
                ? {
                    Expired: "C62828",
                    "Expiring Soon": "0075BA",
                    Active: "008050",
                  }[String(r.getCell(10).value)] || "142D47"
                : "142D47"),
        },
      };
      c.alignment = { vertical: "middle", horizontal: "center" };
    });
  });
  return book.xlsx.writeBuffer();
}
