import { describe, expect, it } from "vitest";

import { scrubAuditMetadata } from "./audit";

describe("audit metadata scrubbing", () => {
  it("drops secrets and credentials at any depth", () => {
    const result = scrubAuditMetadata({ role: "admin", password: "hunter2", nested: { apiKey: "secret", keep: "yes" }, token: "abc" });
    expect(result).toEqual({ role: "admin", nested: { keep: "yes" } });
  });
  it("caps long strings and array lengths", () => {
    const result = scrubAuditMetadata({ text: "x".repeat(900), items: Array.from({ length: 30 }, (_, index) => index) }) as { text: string; items: number[] };
    expect(result.text).toHaveLength(500);
    expect(result.items).toHaveLength(20);
  });
  it("never returns the original object by reference", () => {
    const input = { safe: "value" };
    expect(scrubAuditMetadata(input)).not.toBe(input);
  });
});
