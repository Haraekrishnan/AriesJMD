import { day, days, endFor, type Fields } from "./leave-register";
import type { ManpowerProfile } from "./types";
export const headings = [
  "SR No.",
  "Name",
  "Area of Work",
  "Designation",
  "Joining Date",
  "Leave Days",
  "Mob no",
  "Leave Period",
  "Reason",
  "Status",
  "Re Join",
  "Remark",
  "Leave Type",
  "Employee Code",
  "Entered by",
  "Entered at",
  "Last updated by",
  "Last updated at",
  "Row state",
];
export type SheetFields = Fields & {
  employee: string;
  sourceDays?: string;
  issues?: Record<string, string>;
};
export function profileValues(
  p: ManpowerProfile & {
    projectId?: string;
    otherTrade?: string;
    joiningDate?: string;
    mobileNumber?: string;
  },
  projects: { id: string; name: string }[],
) {
  return {
    area: projects.find((x) => x.id === p.projectId)?.name || p.plantName || "",
    designation: p.trade === "Others" ? p.otherTrade || p.trade : p.trade || "",
    joined: day(p.joiningDate),
    mobile: p.mobileNumber || "",
  };
}
export function display(v: string = "") {
  return v.split("-").reverse().join("/");
}
export function excelDate(value: string) {
  const s = value.trim();
  if (/^\d{5}$/.test(s))
    return new Date((Number(s) - 25569) * 86400000).toISOString().slice(0, 10);
  const match = s.match(/^(\d{1,4})[./_-](\d{1,2})[./_-](\d{1,4})$/);
  if (!match) return "";
  let [, d, m, y] = match;
  if (d.length === 4) [d, y] = [y, d];
  if (y.length === 2) y = "20" + y;
  if (y.length !== 4 || d.length > 2) return "";
  return day(y + "-" + m.padStart(2, "0") + "-" + d.padStart(2, "0"));
}
export function cells(text: string) {
  const out: string[][] = [];
  let line: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && (!cell || quoted)) {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && ["\t", "\r", "\n"].includes(ch)) {
      line.push(cell.trim());
      cell = "";
      if (ch !== "\t") {
        out.push(line);
        line = [];
        if (ch === "\r" && text[i + 1] === "\n") i++;
      }
    } else cell += ch;
  }
  if (quoted)
    throw Error("An Excel cell has an unfinished quote. Copy the rows again.");
  line.push(cell.trim());
  out.push(line);
  if (out.at(-1)?.length === 1 && !out.at(-1)?.[0]) out.pop();
  return out;
}
const tidy = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
function resolveEmployee(
  name: string,
  code: string | undefined,
  options: Map<string, ManpowerProfile>,
  projects: { id: string; name: string }[],
) {
  const matches = Array.from(options).filter(
    ([label, p]) =>
      (!code || tidy(code) === tidy(p.employeeCode || "")) &&
      (tidy(label) === tidy(name) ||
        tidy(p.name) === tidy(name) ||
        (!!p.employeeCode && tidy(p.employeeCode) === tidy(name)) ||
        (!name && !!code)),
  );
  const issues: Record<string, string> = {};
  const defaults =
    matches.length === 1 ? profileValues(matches[0][1], projects) : undefined;
  const employee = matches.length === 1 ? matches[0][0] : name;
  if (matches.length !== 1)
    issues.employee = "Select employee · " + (code || name || "missing name");

  return { employee, defaults, issues };
}
function parsePeriod(period: string, duration: string) {
  const issues: Record<string, string> = {};
  const dates =
    period.match(
      /\d{4}[./_-]\d{1,2}[./_-]\d{1,2}|\d{1,2}[./_-]\d{1,2}[./_-](?:\d{4}|\d{2})|\b\d{5}\b/g,
    ) || [];
  const start = excelDate(dates[0] || "");
  const end = dates[1] ? excelDate(dates[1]) : endFor(start, Number(duration));

  if (!start || !end || dates.length > 2 || !days(start, end))
    issues.period = period || "Enter both dates";

  return { start, end, invalid: issues.period };
}
export function pasteRows(
  text: string,
  options: Map<string, ManpowerProfile>,
  projects: { id: string; name: string }[],
) {
  const rows: SheetFields[] = [];
  const input = cells(text);
  const header = input.findIndex(
    (r) =>
      r.some((c) => tidy(c) === "name") &&
      r.some((c) => tidy(c) === "leave period"),
  );
  for (const row of input.slice(header + 1)) {
    if (!row[0] && !row.slice(1).some(Boolean)) continue;
    const hasSerial =
      header >= 0
        ? input[header].findIndex((c) => tidy(c) === "name") === 1
        : /^\d+\.?$/.test(row[0]) || (!row[0] && row.length >= 12);
    if (!hasSerial) row.unshift("");
    if (row.length < 8)
      throw Error(
        "Copy the range from Name or SR No. through Leave Period or Remark.",
      );
    const [
      ,
      name,
      area,
      designation,
      joined,
      duration,
      mobile,
      period,
      reason = "",
      status = "",
      returnDate = "",
      remarks = "",
      kind = "",
      code = "",
    ] = row;
    if (!row.slice(1).some(Boolean)) continue;
    const { employee, defaults, issues } = resolveEmployee(
      name,
      code,
      options,
      projects,
    );
    const { start, end, invalid } = parsePeriod(period, duration);
    const sourceDays =
      duration && Number(duration) !== days(start, end) ? duration : "";
    if (invalid) issues.period = invalid;
    if (joined && !excelDate(joined)) issues.joined = joined;
    if (returnDate && !excelDate(returnDate)) issues.rejoin = returnDate;
    if (kind && !/^(annual|emergency)( leave)?$/i.test(kind))
      issues.leaveType = kind;
    rows.push({
      employee,
      area: area || defaults?.area || "",
      designation: designation || defaults?.designation || "",
      joined: joined ? excelDate(joined) : defaults?.joined || "",
      mobile: mobile || defaults?.mobile || "",
      start,
      end,
      sourceDays,
      reason,
      leaveStatus: status,
      rejoin: excelDate(returnDate),
      remarks,
      leaveType: /emergency/i.test(kind || reason) ? "Emergency" : "Annual",
      issues,
    });
  }
  if (!rows.length) throw Error("No leave rows found.");
  return rows;
}
export async function workbook(values: (string | number)[][]) {
  const Excel = await import("exceljs");
  const book = new Excel.Workbook();
  const sheet = book.addWorksheet("Leave status", {
    views: [{ state: "frozen", xSplit: 2, ySplit: 2 }],
  });
  sheet.columns = [
    9, 32, 18, 21, 16, 14, 19, 31, 34, 20, 16, 35, 16, 18, 24, 22, 24, 22, 16,
  ].map((width) => ({ width }));
  sheet.mergeCells("A1:L1");
  sheet.getCell("A1").value = "ARIES     •     LEAVE STATUS – JMD";
  sheet.addRow(headings);
  sheet.addRows(values);
  sheet.autoFilter = "A2:S" + (values.length + 2);
  sheet.eachRow((row, i) => {
    row.height = i === 1 ? 34 : i === 2 ? 26 : 36;
    row.eachCell((cell, j) => {
      cell.font = {
        name: "Calibri",
        size: i === 1 ? 16 : 11,
        bold: i <= 2,
        color: { argb: i === 2 ? "FFFFFFFF" : "FF102D41" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb:
            i === 1
              ? "FF93D678"
              : i === 2
                ? "FF103647"
                : i % 2
                  ? "FFFFFFFF"
                  : "FFF1F6FB",
        },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: i <= 2 || [1, 5, 6, 8, 11].includes(j) ? "center" : "left",
        wrapText: true,
      };
      if (i > 2 && [7, 14].includes(j)) cell.numFmt = "@";
    });
  });
  return book.xlsx.writeBuffer();
}

// Excel A–L uses one leave-period column. Apply only cells inside the copied range.
export function pasteGrid(
  text: string,
  column: number,
  options: Map<string, ManpowerProfile>,
  projects: { id: string; name: string }[],
  control = "",
) {
  const grid = cells(text);
  if (!grid.length || column < 1 || column > 11)
    throw Error("Select an editable cell first.");
  const header = grid.some(
    (r) =>
      r.some((c) => tidy(c) === "name") &&
      r.some((c) => tidy(c) === "leave period"),
  );
  if (column === 1 && (header || grid[0].length >= 11)) {
    return pasteRows(text, options, projects).map(
      (value) => (_current: SheetFields) => value,
    );
  }
  return grid.map((values) => (current: SheetFields): SheetFields => {
    const next = { ...current, issues: { ...current.issues } };
    if (column + values.length > 12)
      throw Error("Pasted cells extend beyond Remarks.");
    values.forEach((value, index) => {
      const col = column + index;
      if (col === 1) {
        const parsed = resolveEmployee(value, undefined, options, projects);
        next.employee = parsed.employee;
        delete next.issues.employee;
        if (parsed.issues?.employee)
          next.issues.employee = parsed.issues.employee;
        else Object.assign(next, parsed.defaults);
      } else if (col === 2) next.area = value;
      else if (col === 3) next.designation = value;
      else if (col === 4 || col === 10) {
        const key = col === 4 ? "joined" : "rejoin";
        next[key] = excelDate(value);
        delete next.issues[key];
        if (value && !next[key]) next.issues[key] = value;
      } else if (col === 5) {
        next.sourceDays = value;
        if (
          column + values.length <= 7 &&
          next.start &&
          endFor(next.start, Number(value))
        ) {
          next.end = endFor(next.start, Number(value));
          next.sourceDays = "";
          delete next.issues.period;
        }
      } else if (col === 6) next.mobile = value;
      else if (col === 7) {
        delete next.issues.period;
        const single = excelDate(value);
        if (single) {
          if (control === "end date") next.end = single;
          else {
            next.start = single;
            if (next.sourceDays)
              next.end = endFor(single, Number(next.sourceDays));
          }
        } else {
          const parsed = parsePeriod(value, next.sourceDays || "");
          next.start = parsed.start;
          next.end = parsed.end;
          if (parsed.invalid) next.issues.period = parsed.invalid;
        }
        if (Number(next.sourceDays) === days(next.start, next.end))
          next.sourceDays = "";
      } else if (col === 8) {
        if (control === "Leave type" && values.length === 1) {
          if (!/^(annual|emergency)( leave)?$/i.test(value))
            throw Error("Choose Annual or Emergency.");
          delete next.issues.leaveType;
        } else next.reason = value;
        if (/^(annual|emergency)( leave)?$/i.test(value))
          next.leaveType = /emergency/i.test(value) ? "Emergency" : "Annual";
      } else if (col === 9) next.leaveStatus = value;
      else if (col === 11) next.remarks = value;
    });
    return next;
  });
}
