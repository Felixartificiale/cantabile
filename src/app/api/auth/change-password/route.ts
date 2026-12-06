import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appUsers } from "@/db/schema";
import { authenticate, findUserById } from "@/lib/auth-server";
import {
  hashPassword,
  passwordValidationMessage,
  verifyPassword,
} from "@/lib/password";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json();
    const currentPassword = String(body.currentPassword ?? "");
    const newPassword = String(body.newPassword ?? "");
    const user = await findUserById(auth.id);
    if (!user) {
      return Response.json({ error: "Utente non trovato." }, { status: 404 });
    }
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      return Response.json(
        { error: "La password attuale non è corretta." },
        { status: 400 },
      );
    }
    const validationError = passwordValidationMessage(newPassword);
    if (validationError) {
      return Response.json({ error: validationError }, { status: 400 });
    }
    if (verifyPassword(newPassword, user.passwordHash)) {
      return Response.json(
        { error: "La nuova password deve essere diversa da quella attuale." },
        { status: 400 },
      );
    }
    const database = await getDb();
    await database
      .update(appUsers)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
      .where(eq(appUsers.id, user.id));
    return Response.json({ success: true });
  } catch (error) {
    console.error("POST /api/auth/change-password", error);
    return Response.json(
      { error: "Impossibile aggiornare la password." },
      { status: 500 },
    );
  }
}