import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { distributionAllocations, distributions, members } from "@/db/schema";
import { authenticate } from "@/lib/auth-server";
import {
  parseAllocations,
  parseDistributions,
  parseMembers,
} from "@/lib/backup-server";

export const dynamic = "force-dynamic";

// Ripristina un socio o un riparto eliminati, con gli stessi identificativi.
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json();
    const database = await getDb();

    if (body.type === "member") {
      const [row] = parseMembers([body.data]);
      const esistente = await database
        .select({ id: members.id })
        .from(members)
        .where(eq(members.id, row.id))
        .limit(1);
      if (esistente.length > 0) {
        return Response.json({ error: "Il socio esiste già." }, { status: 409 });
      }
      await database.insert(members).values(row);
      return Response.json({ success: true });
    }

    if (body.type === "distribution") {
      const [riparto] = parseDistributions([body.data?.distribution]);
      const quote = parseAllocations(body.data?.allocations ?? []);
      const esistente = await database
        .select({ id: distributions.id })
        .from(distributions)
        .where(eq(distributions.id, riparto.id))
        .limit(1);
      if (esistente.length > 0) {
        return Response.json({ error: "Il riparto esiste già." }, { status: 409 });
      }
      await database.transaction(async (tx) => {
        await tx.insert(distributions).values(riparto);
        const idSoci = [...new Set(quote.map((q) => q.memberId).filter((id): id is string => Boolean(id)))];
        const soci = idSoci.length
          ? await tx.select({ id: members.id }).from(members).where(inArray(members.id, idSoci))
          : [];
        const presenti = new Set(soci.map((socio) => socio.id));
        const righe = quote.map((q) => ({
          ...q,
          distributionId: riparto.id,
          memberId: q.memberId && presenti.has(q.memberId) ? q.memberId : null,
        }));
        if (righe.length > 0) {
          await tx.insert(distributionAllocations).values(righe);
        }
      });
      return Response.json({ success: true });
    }

    return Response.json({ error: "Tipo di ripristino non valido." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/restore", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Ripristino non riuscito." },
      { status: 400 },
    );
  }
}
