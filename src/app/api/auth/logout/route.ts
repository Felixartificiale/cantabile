import { clearSessionCookie } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

export async function POST() {
  return Response.json(
    { success: true },
    { headers: { "Set-Cookie": clearSessionCookie() } },
  );
}