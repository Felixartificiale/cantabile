import {
  ensureInitialAdmin,
  findUserByUsername,
  needsSetup,
  sessionCookie,
  toSessionUser,
} from "@/lib/auth-server";
import { verifyPassword } from "@/lib/password";
import { chiaveAccesso, registraErrore, registraSuccesso, secondiDiBlocco } from "@/lib/login-limiter";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await ensureInitialAdmin();
    if (await needsSetup()) {
      return Response.json(
        { error: "Prima di accedere crea l’amministratore iniziale." },
        { status: 409 },
      );
    }

    const body = await request.json();
    const username = String(body.username ?? "");
    const password = String(body.password ?? "");
    const chiave = chiaveAccesso(request, username);
    const bloccato = secondiDiBlocco(chiave);
    if (bloccato > 0) {
      return Response.json(
        { error: "Troppi tentativi. Riprova tra " + Math.ceil(bloccato / 60) + " minuti." },
        { status: 429 },
      );
    }
    const user = await findUserByUsername(username);

    if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
      registraErrore(chiave);
      await new Promise((resolve) => setTimeout(resolve, 350));
      return Response.json(
        { error: "Nome utente o password non corretti." },
        { status: 401 },
      );
    }

    registraSuccesso(chiave);
    return Response.json(
      { success: true, user: toSessionUser(user) },
      { headers: { "Set-Cookie": sessionCookie(user.id) } },
    );
  } catch (error) {
    console.error("POST /api/auth/login", error);
    return Response.json(
      { error: "Impossibile effettuare l’accesso." },
      { status: 500 },
    );
  }
}