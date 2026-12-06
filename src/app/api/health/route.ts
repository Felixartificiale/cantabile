import { checkDatabase, getStorageMode } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await checkDatabase();
    return Response.json({ ok: true, storageMode: getStorageMode() });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}