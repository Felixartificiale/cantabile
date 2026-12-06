import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { distributionAllocations, distributions } from "@/db/schema";
import { authenticate } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const { id } = await context.params;
    const database = await getDb();
    const [distribution] = await database
      .select()
      .from(distributions)
      .where(eq(distributions.id, id))
      .limit(1);

    if (!distribution) {
      return NextResponse.json(
        { error: "Riparto non trovato." },
        { status: 404 },
      );
    }

    const allocations = await database
      .select()
      .from(distributionAllocations)
      .where(eq(distributionAllocations.distributionId, id))
      .orderBy(asc(distributionAllocations.memberName));

    return NextResponse.json({ ...distribution, allocations });
  } catch (error) {
    console.error("GET /api/distributions/[id]", error);
    return NextResponse.json(
      { error: "Impossibile caricare il dettaglio del riparto." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const { id } = await context.params;
    const database = await getDb();
    const [distribution] = await database
      .delete(distributions)
      .where(eq(distributions.id, id))
      .returning();

    if (!distribution) {
      return NextResponse.json(
        { error: "Riparto non trovato." },
        { status: 404 },
      );
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/distributions/[id]", error);
    return NextResponse.json(
      { error: "Impossibile eliminare il riparto." },
      { status: 500 },
    );
  }
}