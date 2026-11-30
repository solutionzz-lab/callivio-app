import { describe, expect, it } from "vitest";

import { cell } from "./route";

describe("analytics report CSV cell", () => {
  it("quotes and escapes values", () => {
    expect(cell("Caller")).toBe('"Caller"');
    expect(cell('a "b"')).toBe('"a ""b"""');
    expect(cell(null)).toBe("");
  });
  it("neutralizes spreadsheet formulas", () => {
    expect(cell("=SUM(A1)")).toBe("\"'=SUM(A1)\"");
    expect(cell("+1")).toBe("\"'+1\"");
    expect(cell("-1")).toBe("\"'-1\"");
    expect(cell("@CMD")).toBe("\"'@CMD\"");
  });
  it("removes line breaks", () => {
    expect(cell("a\nb")).toBe('"a b"');
  });
});
