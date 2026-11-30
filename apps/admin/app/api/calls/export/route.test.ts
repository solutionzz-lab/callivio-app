import { describe, expect, it } from "vitest";

import { cell } from "./route";

describe("call CSV cell", () => {
  it("quotes and escapes values", () => {
    expect(cell("Caller")).toBe('"Caller"');
    expect(cell('a "b"')).toBe('"a ""b"""');
    expect(cell(null)).toBe("");
  });
  it("neutralizes spreadsheet formulas", () => {
    expect(cell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(cell("+1")).toBe("\"'+1\"");
    expect(cell("-1")).toBe("\"'-1\"");
    expect(cell("@SUM")).toBe("\"'@SUM\"");
  });
  it("removes line breaks", () => {
    expect(cell("first\nsecond")).toBe('"first second"');
  });
});
