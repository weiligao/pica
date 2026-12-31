import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { withdrawInvitation } from "@/server/auth/users";

/** DELETE /api/invitations/:id: ends an open invitation. */
export const DELETE = forUser<{ params: Promise<{ id: string }> }>(async (_user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  if (id.success) {
    await withdrawInvitation(id.data);
  }
  return json({});
});
