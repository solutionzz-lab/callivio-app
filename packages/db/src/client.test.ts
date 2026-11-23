import { describe, expect, it, vi } from "vitest";

import { assertDatabaseRole, roleDatabaseUrl, type DatabaseClient } from "./client";

const DATABASE_URL = "postgresql://postgres:superuser@postgres.internal:5432/Callivio";

describe("effective database role assertion", () => {
  it.each(["Callivio_worker", "Callivio_dispatcher", "Callivio_app"] as const)("checks %s in production", async (role) => {
    const query = vi.fn().mockResolvedValue({ rows: [{ role, privileged: false }] });
    const client = { role, pool: { query } } as unknown as DatabaseClient;
    await expect(assertDatabaseRole(client, { NODE_ENV: "production" })).resolves.toBeUndefined();
    query.mockResolvedValue({ rows: [{ role: "postgres", privileged: true }] });
    await expect(assertDatabaseRole(client, { NODE_ENV: "production" })).rejects.toThrow("Database role assertion failed");
    query.mockResolvedValue({ rows: [{ role, privileged: true }] });
    await expect(assertDatabaseRole(client, { NODE_ENV: "production" })).rejects.toThrow("Database role assertion failed");
    query.mockResolvedValue({ rows: [{ role: "other", privileged: false }] });
    await expect(assertDatabaseRole(client, { NODE_ENV: "production" })).rejects.toThrow("Database role assertion failed");
  });

  it("allows privileged migrator bootstrap", async () => {
    const query = vi.fn();
    await assertDatabaseRole({ role: "Callivio_migrator", pool: { query } } as unknown as DatabaseClient, { NODE_ENV: "production" });
    expect(query).not.toHaveBeenCalled();
  });
});

describe("roleDatabaseUrl", () => {
  it("prefers an explicit role URL", () => {
    expect(
      roleDatabaseUrl("Callivio_app", {
        DATABASE_URL,
        Callivio_APP_DATABASE_URL: "postgresql://Callivio_app:explicit@db:5432/Callivio",
        Callivio_APP_PASSWORD: "ignored",
      }),
    ).toBe("postgresql://Callivio_app:explicit@db:5432/Callivio");
  });

  it("builds the role URL from DATABASE_URL and the role password", () => {
    expect(roleDatabaseUrl("Callivio_worker", { DATABASE_URL, Callivio_WORKER_PASSWORD: "w0rker" })).toBe(
      "postgresql://Callivio_worker:w0rker@postgres.internal:5432/Callivio",
    );
  });

  it("encodes passwords with reserved characters", () => {
    const url = new URL(roleDatabaseUrl("Callivio_auth", { DATABASE_URL, Callivio_AUTH_PASSWORD: "p@ss/word" }));
    expect(decodeURIComponent(url.password)).toBe("p@ss/word");
  });

  it("falls back to DATABASE_URL when the role has no password", () => {
    expect(roleDatabaseUrl("Callivio_dispatcher", { DATABASE_URL })).toBe(DATABASE_URL);
  });

  it("never derives the migrator URL from its password", () => {
    expect(roleDatabaseUrl("Callivio_migrator", { DATABASE_URL, Callivio_MIGRATOR_PASSWORD: "m" })).toBe(DATABASE_URL);
  });

  it("requires DATABASE_URL when no explicit role URL is set", () => {
    expect(() => roleDatabaseUrl("Callivio_app", { Callivio_APP_PASSWORD: "a" })).toThrow("DATABASE_URL is required");
  });
});

