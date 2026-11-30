import { describe, expect, it } from "vitest";

import { cell } from "./route";

describe("contact CSV cell", () => {
  it("quotes ordinary values and escapes quotes", () => {
    expect(cell("Marie")).toBe('"Marie"');
    expect(cell('A "quoted" name')).toBe('"A ""quoted"" name"');
    expect(cell(null)).toBe("");
  });
  it("neutralizes spreadsheet formulas", () => {
    expect(cell("=SUM(A1:A9)")).toBe("\"'=SUM(A1:A9)\"");
    expect(cell("@cmd")).toBe("\"'@cmd\"");
    expect(cell("-2+3")).toBe("\"'-2+3\"");
    expect(cell("+cmd")).toBe("\"'+cmd\"");
  });
  it("removes line breaks from cells", () => {
    expect(cell("first\nsecond")).toBe('"first second"');
  });
});
