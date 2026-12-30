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
  range,
  calculate,
  empty,
  applyCells,
  check,
  headers,
  exportSheet,
} = require("../src/lib/agreement-sheet.ts");
const people = [{ name: "Demo", employeeCode: "AG1", trade: "Tech" }];
const today = new Date(2026, 11, 24);
const row = [
  "1",
  "Demo",
  "AG1",
  "JMD",
  "Tech",
  "08-Jan-26",
  "02-Jan-26",
  "02-Jan-27",
  "99",
  "Active",
  "Sample",
];
test("paste screenshot layout and recalculate instead of trusting Excel status", () => {
  const grid = range(
    [headers, row, row].map((r) => r.join("\t")).join("\r\n"),
    1,
  );
  assert.equal(grid.rows.length, 2);
  const values = applyCells(empty(), grid.col, grid.rows[0], people, []);
  assert.equal(check(values, people), "");
  assert.deepEqual(calculate(values, today).slice(7), [
    "2027-01-02",
    "9",
    "Expiring Soon",
    "Sample",
  ]);
  assert.ok(check(values, [...people, ...people]));
  assert.equal(applyCells(empty(), 2, ["AG1"], people, [])[4], "Tech");
});
test("expiry boundaries", () => {
  for (const [expiry, status] of [
    ["2026-12-23", "Expired"],
    ["2026-12-24", "Expiring Soon"],
    ["2027-01-23", "Expiring Soon"],
    ["2027-01-24", "Active"],
  ]) {
    const v = empty();
    v[7] = expiry;
    assert.equal(calculate(v, today)[9], status);
  }
});
test("Excel round trip", async () => {
  const book = new Excel.Workbook();
  await book.xlsx.load(
    await exportSheet([applyCells(empty(), 0, row, people, [])], today),
  );
  const sheet = book.worksheets[0];
  assert.deepEqual(sheet.getRow(2).values.slice(1), headers);
  assert.equal(
    sheet.getCell("H3").value.toISOString().slice(0, 10),
    "2027-01-02",
  );
  assert.equal(sheet.getCell("I3").value, 9);
  assert.equal(sheet.getCell("K3").value, "Sample");
});

test("copy all and paste full Excel worksheet with title, headers, blank rows and multiline remarks", () => {
  const { clipboardSheet } = require("../src/lib/agreement-sheet.ts");
  const sample = applyCells(empty(), 0, row, people, []);
  sample[10] = 'Review "A"\nwith\tteam';
  const text = clipboardSheet([sample, sample], today);
  const pasted = range("JMD SITE\r\n" + text + "\r\n\t\t\r\n", 1);
  assert.equal(pasted.col, 0);
  assert.equal(pasted.rows.length, 2);
  assert.equal(pasted.rows[1][0], "2");
  assert.equal(pasted.rows[1][10], sample[10]);
  assert.equal(pasted.rows[1][8], "9");
  assert.equal(range(row.slice(1).join("\t"), 1).col, 1);
});
