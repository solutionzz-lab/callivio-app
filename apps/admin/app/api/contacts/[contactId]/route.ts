import { NextResponse } from "next/server";

import { archiveContact, getContactDetail, restoreContact, setContactSmsManualBlock, updateContactDetails } from "@Callivio/domain";
import { apiContactUpdateSchema } from "@Callivio/shared";
import { jsonError } from "@/lib/api-helpers";
import { operatorRoute } from "@/lib/operator-request";

export const dynamic = "force-dynamic";

export const GET = operatorRoute<{ contactId: string }>(async ({ userId, businessId, domain }, { contactId }) => NextResponse.json(await getContactDetail(domain, { userId, businessId, contactId })));

export const PATCH = operatorRoute<{ contactId: string }>(async ({ userId, businessId, body, domain }, { contactId }) => {
  if ("archived" in body) {
    if (typeof body.archived !== "boolean") return jsonError("archived must be a boolean.", 400);
    const changed = body.archived ? await archiveContact(domain, { userId, businessId, contactId }) : await restoreContact(domain, { userId, businessId, contactId });
    return changed ? NextResponse.json({ ok: true, archived: body.archived }) : jsonError("Contact not found.", 404);
  }
  if ("name" in body || "email" in body) {
    const details = apiContactUpdateSchema.pick({ name: true, email: true }).safeParse({ ...("name" in body ? { name: body.name } : {}), ...("email" in body ? { email: body.email } : {}) });
    if (!details.success) return jsonError(details.error.issues[0]?.message ?? "The contact details are not valid.", 400);
    const saved = await updateContactDetails(domain, { userId, businessId, contactId, ...details.data });
    return saved ? NextResponse.json(saved) : jsonError("Contact not found.", 404);
  }
  const blocked = body.smsBlocked;
  if (typeof blocked !== "boolean") return jsonError("smsBlocked must be a boolean.", 400);
  const updated = await setContactSmsManualBlock(domain, { userId, businessId, contactId, blocked });
  return updated ? NextResponse.json({ contactId, smsBlocked: blocked }) : jsonError("Contact not found.", 404);
});

export const DELETE = operatorRoute<{ contactId: string }>(async ({ userId, businessId, domain }, { contactId }) => {
  // Never destroy a contact with linked calls, chats or appointments: archive it.
  const archived = await archiveContact(domain, { userId, businessId, contactId });
  return archived ? NextResponse.json({ ok: true, behavior: "archived" }) : jsonError("Contact not found.", 404);
});
