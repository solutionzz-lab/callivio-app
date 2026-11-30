import { NextResponse } from "next/server";

import { createContactNote, listContactNotes } from "@Callivio/domain";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const GET = operatorRoute<{ contactId: string }>(async ({ userId, businessId, domain }, { contactId }) => {
  return NextResponse.json({ notes: await listContactNotes(domain, { userId, businessId, contactId }) });
});

export const POST = operatorRoute<{ contactId: string }>(async ({ userId, businessId, body, domain }, { contactId }) => {
  if (typeof body.body !== "string") return jsonError("Note content is required.", 400, "invalid_request");
  const note = await createContactNote(domain, { userId, businessId, contactId, body: body.body });
  if (!note) return jsonError("Contact not found.", 404, "not_found");
  return NextResponse.json({ note }, { status: 201 });
});
