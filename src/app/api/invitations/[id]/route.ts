import { z } from "zod";
import { forOwner, json } from "@/server/auth/http";
import { withdrawInvitation } from "@/server/auth/users";

/** DELETE /api/invitations/:id: ends an open invitation, for the owner only. */
export const DELETE = forOwner<{ params: Promise<{ id: string }> }>(async (_user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  if (id.success) {
    await withdrawInvitation(id.data);
  }
  return json({});
});
