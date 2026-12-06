import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { appUsers } from "@/db/schema";
import {
  authenticate,
  findUserById,
  toSafeUser,
} from "@/lib/auth-server";
import { hashPassword, passwordValidationMessage } from "@/lib/password";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function countOtherActiveAdmins(excludeId: string) {
  const database = await getDb();
  const admins = await database
    .select({ id: appUsers.id })
    .from(appUsers)
    .where(
      and(
        eq(appUsers.role, "admin"),
        eq(appUsers.active, true),
        ne(appUsers.id, excludeId),
      ),
    );
  return admins.length;
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await authenticate(request, { admin: true });
  if (auth instanceof Response) return auth;
  try {
    const { id } = await context.params;
    const target = await findUserById(id);
    if (!target) {
      return Response.json({ error: "Utente non trovato." }, { status: 404 });
    }
    const body = await request.json();
    const nextRole = body.role === "admin" ? "admin" : "operator";
    const nextActive = body.active !== false;

    if (target.id === auth.id && !nextActive) {
      return Response.json(
        { error: "Non puoi disattivare il tuo stesso account." },
        { status: 400 },
      );
    }
    if (
      target.role === "admin" &&
      target.active &&
      (nextRole !== "admin" || !nextActive) &&
      (await countOtherActiveAdmins(target.id)) === 0
    ) {
      return Response.json(
        {
          error:
            "Deve restare almeno un amministratore attivo. Promuovi prima un altro utente.",
        },
        { status: 400 },
      );
    }

    const displayName = String(body.displayName ?? target.displayName).trim();
    if (displayName.length < 2) {
      return Response.json(
        { error: "Inserisci il nome della persona." },
        { status: 400 },
      );
    }
    const nextPassword = String(body.password ?? "");
    let passwordHash = target.passwordHash;
    if (nextPassword) {
      const passwordError = passwordValidationMessage(nextPassword);
      if (passwordError) {
        return Response.json({ error: passwordError }, { status: 400 });
      }
      passwordHash = hashPassword(nextPassword);
    }

    const database = await getDb();
    const [user] = await database
      .update(appUsers)
      .set({
        displayName: displayName.slice(0, 120),
        role: nextRole,
        active: nextActive,
        passwordHash,
        updatedAt: new Date(),
      })
      .where(eq(appUsers.id, target.id))
      .returning();
    return Response.json(toSafeUser(user));
  } catch (error) {
    console.error("PATCH /api/users/[id]", error);
    return Response.json(
      { error: "Impossibile aggiornare l’utente." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await authenticate(request, { admin: true });
  if (auth instanceof Response) return auth;
  try {
    const { id } = await context.params;
    const target = await findUserById(id);
    if (!target) {
      return Response.json({ error: "Utente non trovato." }, { status: 404 });
    }
    if (target.id === auth.id) {
      return Response.json(
        { error: "Non puoi eliminare il tuo stesso account." },
        { status: 400 },
      );
    }
    if (
      target.role === "admin" &&
      target.active &&
      (await countOtherActiveAdmins(target.id)) === 0
    ) {
      return Response.json(
        {
          error:
            "Non puoi eliminare l’ultimo amministratore attivo della CER.",
        },
        { status: 400 },
      );
    }
    const database = await getDb();
    await database.delete(appUsers).where(eq(appUsers.id, target.id));
    return Response.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/users/[id]", error);
    return Response.json(
      { error: "Impossibile eliminare l’utente." },
      { status: 500 },
    );
  }
}