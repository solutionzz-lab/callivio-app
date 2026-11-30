import { NextResponse } from "next/server";

import { updateContactNote } from "@Callivio/domain";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const PATCH = operatorRoute<{ contactId: string; noteId: string }>(async ({ userId, businessId, body, domain }, { contactId, noteId }) => {
  if (typeof body.body !== "string") return jsonError("Note content is required.", 400, "invalid_request");
  const updated = await updateContactNote(domain, { userId, businessId, contactId, noteId, body: body.body });
  if (!updated) return jsonError("Note not found.", 404, "not_found");
  return NextResponse.json({ ok: true });
});
