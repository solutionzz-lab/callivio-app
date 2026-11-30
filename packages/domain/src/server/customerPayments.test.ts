import { describe, expect, it } from "vitest";

import {
  CUSTOMER_PAYMENT_PERMISSIONS,
  PAYMENT_MODES,
  PAYMENT_STATUSES,
  REFUND_STATUSES,
  requireCustomerPaymentPermission,
} from "./customerPayments";

describe("customer payment permissions", () => {
  it("lets viewers read payments but not manage settings or refunds", () => {
    expect(() => requireCustomerPaymentPermission("viewer", "customer_payments.view")).not.toThrow();
    expect(() => requireCustomerPaymentPermission("viewer", "customer_payments.transactions.view")).not.toThrow();
    expect(() => requireCustomerPaymentPermission("viewer", "customer_payments.settings.manage")).toThrow();
    expect(() => requireCustomerPaymentPermission("viewer", "customer_payments.refunds.manage")).toThrow();
  });

  it("lets schedulers view but reserves settings and refunds for admins", () => {
    expect(() => requireCustomerPaymentPermission("scheduler", "customer_payments.view")).not.toThrow();
    expect(() => requireCustomerPaymentPermission("scheduler", "customer_payments.settings.manage")).toThrow();
    expect(() => requireCustomerPaymentPermission("business_admin", "customer_payments.settings.manage")).not.toThrow();
    expect(() => requireCustomerPaymentPermission("business_admin", "customer_payments.refunds.manage")).not.toThrow();
    expect(() => requireCustomerPaymentPermission("business_admin", "customer_payments.reports.view")).not.toThrow();
  });

  it("names all seven permissions", () => {
    expect(CUSTOMER_PAYMENT_PERMISSIONS).toHaveLength(7);
  });
});

describe("customer payment constants", () => {
  it("defines all payment statuses", () => {
    expect(PAYMENT_STATUSES).toHaveLength(13);
    expect(PAYMENT_STATUSES).toContain("paid");
    expect(PAYMENT_STATUSES).toContain("refunded");
    expect(PAYMENT_STATUSES).toContain("disputed");
  });

  it("defines all payment modes", () => {
    expect(PAYMENT_MODES).toHaveLength(4);
  });

  it("defines all refund statuses", () => {
    expect(REFUND_STATUSES).toHaveLength(6);
  });
});
