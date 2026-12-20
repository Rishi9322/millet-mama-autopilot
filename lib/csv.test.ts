import { test } from "node:test";
import assert from "node:assert/strict";
import { toCsv } from "./csv.ts";

test("quotes commas, quotes and newlines; ends lines with CRLF", () => {
  const csv = toCsv([["a", "b,c"], ['say "hi"', "two\nlines"], [1, null]]);
  assert.equal(csv, 'a,"b,c"\r\n"say ""hi""","two\nlines"\r\n1,\r\n');
});

test("text that a spreadsheet would run as a formula is made plain", () => {
  assert.equal(toCsv([["=HYPERLINK(1)", "+1", "-2", "@x", "ok"]]), "'=HYPERLINK(1),'+1,'-2,'@x,ok\r\n");
  assert.equal(toCsv([[-2]]), "-2\r\n"); // real numbers stay numbers
});
