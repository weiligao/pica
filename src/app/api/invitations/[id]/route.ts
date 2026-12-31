import { z } from "zod";
import { forUser, json } from "@/server/auth/http";
import { withdrawInvitation } from "@/server/auth/users";

/** DELETE /api/invitations/:id: ends an open invitation of the signed-in person's group. */
export const DELETE = forUser<{ params: Promise<{ id: string }> }>(async (user, _request, { params }) => {
  const id = z.uuid().safeParse((await params).id);
  if (id.success) {
    await withdrawInvitation(user.id, id.data);
  }
  return json({});
});
