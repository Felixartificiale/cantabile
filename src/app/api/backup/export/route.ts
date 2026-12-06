import { authenticate } from "@/lib/auth-server";
import { createBackup } from "@/lib/backup-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authenticate(request, { admin: true });
  if (auth instanceof Response) return auth;
  try {
    const backup = await createBackup();
    const timestamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    return new Response(JSON.stringify(backup, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="backup-cer-${timestamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/backup/export", error);
    return Response.json(
      { error: "Impossibile creare il backup." },
      { status: 500 },
    );
  }
}