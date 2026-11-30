import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { businessMemberships, users, withBusinessTransaction } from "@Callivio/db";
import { requireBusinessMembership } from "@Callivio/domain";
import { operatorRoute } from "@/lib/operator-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Active team members an inbox item can be assigned to. */
export const GET = operatorRoute(async ({ userId, businessId, domain }) => {
  const members = await withBusinessTransaction(domain.db, { userId, businessId, actorType: "operator" }, async (tx) => {
    await requireBusinessMembership(tx, { userId, businessId });
    return await tx.select({ id: users.id, name: users.name, email: users.email, role: businessMemberships.role }).from(businessMemberships)
      .innerJoin(users, eq(businessMemberships.userId, users.id))
      .where(and(eq(businessMemberships.businessId, businessId), eq(businessMemberships.status, "active")))
      .orderBy(users.name)
      .limit(200);
  });
  return NextResponse.json({ members });
});
