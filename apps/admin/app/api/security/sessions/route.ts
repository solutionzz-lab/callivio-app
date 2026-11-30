import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { getAuth, getSession } from "@/lib/auth";
import { requireApiSession } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

type SessionLike = { id?: string; createdAt?: Date | string; expiresAt?: Date | string; userAgent?: string | null; ipAddress?: string | null };

/**
 * Server-side session inventory. Better Auth's list-sessions response contains
 * no token; the browser sees only opaque ids and minimized metadata.
 */
export const GET = async (request: Request) => {
  await requireApiSession(request);
  const authHeaders = await headers();
  const all = await getAuth().api.listSessions({ headers: authHeaders });
  const current = await getSession(authHeaders);
  const sessions = (Array.isArray(all) ? all : []) as SessionLike[];
  return NextResponse.json({
    sessions: sessions.map((session, index) => ({
      id: session.id ?? `session-${index}`,
      createdAt: session.createdAt ? new Date(session.createdAt).toISOString() : null,
      expiresAt: session.expiresAt ? new Date(session.expiresAt).toISOString() : null,
      userAgent: session.userAgent ? String(session.userAgent).slice(0, 120) : null,
      ipAddress: session.ipAddress ? String(session.ipAddress).slice(0, 64) : null,
      current: Boolean(current?.session?.id === session.id),
    })),
  });
};

/** Revokes all other sessions for the signed-in user; the current session stays valid. */
export const DELETE = async (request: Request) => {
  await requireApiSession(request);
  const authHeaders = await headers();
  await getAuth().api.revokeOtherSessions({ headers: authHeaders });
  return NextResponse.json({ ok: true });
};
