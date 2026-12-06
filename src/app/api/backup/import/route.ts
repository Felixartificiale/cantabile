import {
  authenticate,
  clearSessionCookie,
  findUserById,
} from "@/lib/auth-server";
import { restoreBackup, validateBackup } from "@/lib/backup-server";
import { verifyPassword } from "@/lib/password";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await authenticate(request, { admin: true });
  if (auth instanceof Response) return auth;
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const currentPassword = String(formData.get("currentPassword") ?? "");
    if (!(file instanceof File)) {
      return Response.json(
        { error: "Seleziona un file di backup JSON." },
        { status: 400 },
      );
    }
    if (file.size === 0 || file.size > 25 * 1024 * 1024) {
      return Response.json(
        { error: "Il file è vuoto o supera il limite di 25 MB." },
        { status: 400 },
      );
    }
    const currentUser = await findUserById(auth.id);
    if (
      !currentUser ||
      !verifyPassword(currentPassword, currentUser.passwordHash)
    ) {
      return Response.json(
        { error: "Password amministratore non corretta." },
        { status: 400 },
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      return Response.json(
        { error: "Il file selezionato non contiene JSON valido." },
        { status: 400 },
      );
    }
    const backup = validateBackup(parsed);
    await restoreBackup(backup);

    return Response.json(
      {
        success: true,
        requiresLogin: true,
        counts: {
          users: backup.data.users.length,
          members: backup.data.members.length,
          distributions: backup.data.distributions.length,
          allocations: backup.data.allocations.length,
        },
      },
      { headers: { "Set-Cookie": clearSessionCookie() } },
    );
  } catch (error) {
    console.error("POST /api/backup/import", error);
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Impossibile ripristinare il backup.",
      },
      { status: 400 },
    );
  }
}