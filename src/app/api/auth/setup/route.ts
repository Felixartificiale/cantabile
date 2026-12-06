import { getDb } from "@/db";
import { appUsers } from "@/db/schema";
import {
  ensureInitialAdmin,
  isWebSetupAllowed,
  needsSetup,
  sessionCookie,
  toSessionUser,
} from "@/lib/auth-server";
import {
  hashPassword,
  normalizeUsername,
  passwordValidationMessage,
  usernameValidationMessage,
} from "@/lib/password";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await ensureInitialAdmin();
    if (!(await needsSetup())) {
      return Response.json(
        { error: "L’amministratore iniziale è già stato configurato." },
        { status: 409 },
      );
    }
    if (!isWebSetupAllowed()) {
      return Response.json(
        {
          error:
            "Configurazione web disattivata. Imposta CER_ADMIN_USERNAME e CER_ADMIN_PASSWORD su Vercel.",
        },
        { status: 403 },
      );
    }

    const body = await request.json();
    const username = normalizeUsername(String(body.username ?? ""));
    const displayName = String(body.displayName ?? "").trim();
    const password = String(body.password ?? "");
    const usernameError = usernameValidationMessage(username);
    const passwordError = passwordValidationMessage(password);
    if (usernameError || passwordError || displayName.length < 2) {
      return Response.json(
        {
          error:
            usernameError ||
            passwordError ||
            "Inserisci il nome della persona che userà l’account.",
        },
        { status: 400 },
      );
    }

    const database = await getDb();
    const [user] = await database
      .insert(appUsers)
      .values({
        username,
        displayName: displayName.slice(0, 120),
        passwordHash: hashPassword(password),
        role: "admin",
        active: true,
      })
      .returning();

    return Response.json(
      { success: true, user: toSessionUser(user) },
      {
        status: 201,
        headers: { "Set-Cookie": sessionCookie(user.id) },
      },
    );
  } catch (error) {
    console.error("POST /api/auth/setup", error);
    return Response.json(
      { error: "Impossibile creare l’amministratore iniziale." },
      { status: 500 },
    );
  }
}