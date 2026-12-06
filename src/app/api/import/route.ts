import { authenticate } from "@/lib/auth-server";
import { importEncryptedData } from "@/lib/data-package-server";
import { decryptPackage } from "@/lib/package-crypto";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const password = String(formData.get("password") ?? "");
    if (!(file instanceof File) || file.size === 0) {
      return Response.json(
        { error: "Seleziona il file .cerdati ricevuto." },
        { status: 400 },
      );
    }
    if (file.size > 10 * 1024 * 1024) {
      return Response.json(
        { error: "Il file supera il limite di 10 MB." },
        { status: 400 },
      );
    }
    if (!password) {
      return Response.json(
        { error: "Inserisci la password ricevuta dal mittente." },
        { status: 400 },
      );
    }

    const payload = decryptPackage(await file.text(), password);
    const result = await importEncryptedData(payload);
    return Response.json({ success: true, ...result });
  } catch (error) {
    console.error("POST /api/import", error);
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Impossibile importare il file.",
      },
      { status: 400 },
    );
  }
}
