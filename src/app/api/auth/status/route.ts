import {
  ensureInitialAdmin,
  getSessionUser,
  isWebSetupAllowed,
  needsSetup,
  storageInfo,
} from "@/lib/auth-server";
import type { AuthStatus } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await ensureInitialAdmin();
    const setupNeeded = await needsSetup();
    const user = await getSessionUser(request);
    const response: AuthStatus = {
      authenticated: Boolean(user),
      needsSetup: setupNeeded,
      setupAllowed: isWebSetupAllowed(),
      user,
      ...storageInfo(),
    };
    return Response.json(response);
  } catch (error) {
    console.error("GET /api/auth/status", error);
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Impossibile verificare l’accesso.",
      },
      { status: 500 },
    );
  }
}