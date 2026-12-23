const test = require("node:test"),
  assert = require("node:assert/strict"),
  ts = require("typescript"),
  Excel = require("exceljs");
require.extensions[".ts"] = (mod, file) =>
  mod._compile(
    ts.transpileModule(require("fs").readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText,
    file,
  );
const {
  headings,
  pasteRows,
  excelDate,
  workbook,
} = require("../src/lib/leave-sheet.ts");
const { saveLeave, fields } = require("../src/lib/leave-register.ts");
const employee = {
  id: "p",
  name: "Demo",
  trade: "L1",
  employeeCode: "ABC",
  status: "Working",
};
const people = new Map([["Demo · ABC", employee]]);
const line = [
  "1",
  "Demo",
  "SEZ",
  "L1",
  "29.05.2026",
  "32",
  "01234 56789",
  "05_01_2027TO 05_02_2027",
  "Annual Leave",
  "Approved",
  "",
  "Agreement",
];
const parse = (s) => pasteRows(s, people, []);
test("Excel mixed dates, header and quoted bulk fields", () => {
  const rows = parse(
    [
      headings.slice(0, 12).join("\t"),
      line.join("\t"),
      line.slice(0, -1).join("\t") + '\t"two\nlines"',
    ].join("\r\n"),
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].employee, "Demo · ABC");
  assert.equal(rows[1].remarks, "two\nlines");
  assert.equal(rows[0].start, "2027-01-05");
  assert.equal(rows[0].end, "2027-02-05");
  assert.equal(rows[0].joined, "2026-05-29");
  assert.equal(rows[0].mobile, "01234 56789");
  assert.deepEqual(rows[0].issues, {});
  assert.equal(rows[0].sourceDays, "");
});
test("missing serial, leave day mismatch, incomplete dates, serial date and ambiguous staff", () => {
  const copy = line.slice(1);
  copy[4] = "18";
  copy[6] = "01/01/2027 14/02/2027";
  assert.equal(parse(copy.join("\t"))[0].sourceDays, "18");
  copy[6] = "14-12-2026 to";
  copy[4] = "";
  assert.ok(parse(copy.join("\t"))[0].issues.period);
  assert.equal(excelDate("45292"), "2024-01-01");
  const other = new Map([
    ...people,
    ["Demo · XYZ", { ...employee, employeeCode: "XYZ" }],
  ]);
  assert.ok(pasteRows(line.join("\t"), other, [])[0].issues.employee);
});
test("Excel workbook opens with styled headers and unchanged mobile and text", async () => {
  const b = await workbook([[...line.slice(0, -1), "=2+3"]]);
  const out = new Excel.Workbook();
  await out.xlsx.load(b);
  const ws = out.worksheets[0];
  assert.deepEqual(ws.getRow(2).values.slice(1), headings);
  assert.equal(ws.getCell("G3").value, "01234 56789");
  assert.equal(ws.getCell("L3").value, "=2+3");
});
test("rejoin is validated and details persist without overwriting employee contact", () => {
  const row = parse(line.join("\t"))[0];
  const store = (rejoin) =>
    saveLeave(
      employee,
      "r",
      { id: "u", name: "User", role: "Admin" },
      { ...row, rejoin },
      undefined,
      "e",
      123,
      new Date(2027, 1, 11),
    );
  assert.throws(() => store("2027-02-13"));
  assert.throws(() => store("2027-01-03"));
  const p = store("2027-02-06");
  assert.equal(p.status, "Working");
  assert.equal(p.mobileNumber, undefined);
  const data = fields(p.leaveHistory.r);
  for (const key of [
    "mobile",
    "joined",
    "area",
    "designation",
    "leaveStatus",
    "reason",
    "remarks",
  ])
    assert.equal(data[key], row[key]);
  assert.equal(data.rejoin, "2027-02-06");
});

test("paste ranges preserve adjacent cells and match employee names", () => {
  const { pasteGrid } = require("../src/lib/leave-sheet.ts");
  const options = new Map([
    ["Demo · A1", { name: "Demo", employeeCode: "A1", trade: "L1" }],
  ]);
  const blank = {
    employee: "",
    remarks: "Keep",
    start: "",
    end: "",
    leaveType: "Annual",
  };
  const row = pasteGrid("Demo", 1, options, [])[0](blank);
  assert.equal(row.employee, "Demo · A1");
  assert.equal(row.designation, "L1");
  const [first, second] = pasteGrid("SEZ\tL2\r\nDTA\tL3\r\n", 2, options, []);
  assert.equal(first(row).remarks, "Keep");
  assert.equal(second(row).designation, "L3");
  assert.equal(
    pasteGrid("03/01/2027", 7, options, [], "end date")[0](row).end,
    "2027-01-03",
  );
  assert.equal(
    pasteGrid("3\t01234\t01/01/2027 to 05/01/2027", 5, options, [])[0](row)
      .sourceDays,
    "3",
  );
  assert.throws(() => pasteGrid("one\ttwo", 11, options, [])[0](row), /beyond/);
});
