import { describe, expect, it } from "vitest";
import { BOOKING_PERMISSIONS, hashBookingToken, requireBookingPermission } from "./publicBooking";

describe("public booking permissions", () => {
  it("lets viewers read the page", () => {
    expect(() => requireBookingPermission("viewer", "booking_page.view")).not.toThrow();
    expect(() => requireBookingPermission("viewer", "booking_page.configure")).toThrow();
    expect(() => requireBookingPermission("viewer", "booking_page.publish")).toThrow();
  });
  it("lets admins configure but owners publish", () => {
    expect(() => requireBookingPermission("business_admin", "booking_page.configure")).not.toThrow();
    expect(() => requireBookingPermission("business_admin", "booking_page.publish")).toThrow();
    expect(() => requireBookingPermission("business_owner", "booking_page.publish")).not.toThrow();
  });
  it("names all nine permissions", () => {
    expect(BOOKING_PERMISSIONS).toHaveLength(9);
  });
});

describe("booking tokens", () => {
  it("hashes tokens to a stable 64-character digest", () => {
    const first = hashBookingToken("a-random-token");
    expect(first).toMatch(/^[0-9a-f]{64}$/u);
    expect(first).toBe(hashBookingToken("a-random-token"));
    expect(first).not.toBe(hashBookingToken("another-token"));
  });
});
