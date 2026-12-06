import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { appUsers } from "@/db/schema";
import {
  authenticate,
  findUserByUsername,
  toSafeUser,
} from "@/lib/auth-server";
import {
  hashPassword,
  normalizeUsername,
  passwordValidationMessage,
  usernameValidationMessage,
} from "@/lib/password";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticate(request, { admin: true });
  if (auth instanceof Response) return auth;
  try {
    const database = await getDb();
    const users = await database
      .select()
      .from(appUsers)
      .orderBy(asc(appUsers.username));
    return Response.json(users.map(toSafeUser));
  } catch (error) {
    console.error("GET /api/users", error);
    return Response.json(
      { error: "Impossibile caricare gli utenti." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request, { admin: true });
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json();
    const username = normalizeUsername(String(body.username ?? ""));
    const displayName = String(body.displayName ?? "").trim();
    const password = String(body.password ?? "");
    const role = body.role === "admin" ? "admin" : "operator";
    const usernameError = usernameValidationMessage(username);
    const passwordError = passwordValidationMessage(password);
    if (usernameError || passwordError || displayName.length < 2) {
      return Response.json(
        {
          error:
            usernameError ||
            passwordError ||
            "Inserisci il nome della persona.",
        },
        { status: 400 },
      );
    }
    if (await findUserByUsername(username)) {
      return Response.json(
        { error: "Esiste già un utente con questo nome utente." },
        { status: 409 },
      );
    }
    const database = await getDb();
    const [user] = await database
      .insert(appUsers)
      .values({
        username,
        displayName: displayName.slice(0, 120),
        passwordHash: hashPassword(password),
        role,
        active: body.active !== false,
      })
      .returning();
    return Response.json(toSafeUser(user), { status: 201 });
  } catch (error) {
    console.error("POST /api/users", error);
    return Response.json(
      { error: "Impossibile creare l’utente." },
      { status: 500 },
    );
  }
}