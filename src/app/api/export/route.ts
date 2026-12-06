import { authenticate } from "@/lib/auth-server";
import {
  buildEncryptedFile,
  buildTextReport,
  loadExportData,
  type ExportScope,
} from "@/lib/data-package-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json();
    const scope: ExportScope =
      body.scope === "members" || body.scope === "distributions"
        ? body.scope
        : "all";
    const format = body.format === "encrypted" ? "encrypted" : "txt";
    const label =
      scope === "members"
        ? "soci"
        : scope === "distributions"
          ? "riparti"
          : "dati";
    const stamp = new Date().toISOString().slice(0, 10);
    const data = await loadExportData(scope);

    if (format === "txt") {
      return new Response(buildTextReport(scope, data), {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="CER-${label}-${stamp}.txt"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const password = String(body.password ?? "");
    if (password.length < 8) {
      return Response.json(
        { error: "La password del file deve avere almeno 8 caratteri." },
        { status: 400 },
      );
    }
    return new Response(buildEncryptedFile(scope, data, password), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="CER-${label}-${stamp}.cerdati"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("POST /api/export", error);
    return Response.json(
      { error: "Impossibile creare il file di esportazione." },
      { status: 500 },
    );
  }
}
