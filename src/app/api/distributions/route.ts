import { desc, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  distributionAllocations,
  distributions,
  members,
} from "@/db/schema";
import { authenticate } from "@/lib/auth-server";
import { calculatePreview, type DistributionMethod } from "@/lib/cer";

export const dynamic = "force-dynamic";

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function parseNumber(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  if (typeof value !== "string") return NaN;
  return Number(value.trim().replace(",", "."));
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const database = await getDb();
    const rows = await database
      .select()
      .from(distributions)
      .orderBy(desc(distributions.createdAt));
    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/distributions", error);
    return NextResponse.json(
      { error: "Impossibile caricare lo storico dei riparti." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json();
    const title = cleanText(body.title);
    const referencePeriod = cleanText(body.referencePeriod);
    const grossAmount = parseNumber(body.grossAmount);
    const reservePercent = parseNumber(body.reservePercent ?? 0);
    const method = body.method as DistributionMethod;
    const paymentDate = cleanText(body.paymentDate);
    const recipientInput = Array.isArray(body.recipients)
      ? body.recipients
      : [];

    if (title.length < 2 || referencePeriod.length < 2) {
      return NextResponse.json(
        { error: "Inserisci titolo e periodo di competenza." },
        { status: 400 },
      );
    }
    if (!Number.isFinite(grossAmount) || grossAmount <= 0) {
      return NextResponse.json(
        { error: "Inserisci un importo GSE maggiore di zero." },
        { status: 400 },
      );
    }
    if (
      !Number.isFinite(reservePercent) ||
      reservePercent < 0 ||
      reservePercent > 100
    ) {
      return NextResponse.json(
        { error: "L’accantonamento deve essere compreso tra 0 e 100%." },
        { status: 400 },
      );
    }
    if (!["equal", "energy", "custom", "split_60_40"].includes(method)) {
      return NextResponse.json(
        { error: "Seleziona un criterio di riparto valido." },
        { status: 400 },
      );
    }
    if (paymentDate && !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)) {
      return NextResponse.json(
        { error: "La data di erogazione non è valida." },
        { status: 400 },
      );
    }
    if (recipientInput.length === 0) {
      return NextResponse.json(
        { error: "Seleziona almeno un socio beneficiario." },
        { status: 400 },
      );
    }

    const normalizedRecipients = recipientInput.map(
      (recipient: Record<string, unknown>) => ({
        memberId: cleanText(recipient.memberId),
        energyKwh: parseNumber(recipient.energyKwh ?? 0),
        customWeight: parseNumber(recipient.customWeight ?? 0),
      }),
    );

    if (
      normalizedRecipients.some(
        (recipient: { memberId: string; energyKwh: number; customWeight: number }) =>
          !recipient.memberId ||
          !Number.isFinite(recipient.energyKwh) ||
          recipient.energyKwh < 0 ||
          !Number.isFinite(recipient.customWeight) ||
          recipient.customWeight < 0,
      )
    ) {
      return NextResponse.json(
        { error: "Controlla i dati dei soci beneficiari." },
        { status: 400 },
      );
    }

    const memberIds = normalizedRecipients.map(
      (recipient: { memberId: string }) => recipient.memberId,
    );
    if (new Set(memberIds).size !== memberIds.length) {
      return NextResponse.json(
        { error: "Un socio è stato selezionato più di una volta." },
        { status: 400 },
      );
    }

    const database = await getDb();
    const result = await database.transaction(async (tx) => {
      const memberRows = await tx
        .select()
        .from(members)
        .where(inArray(members.id, memberIds));
      if (memberRows.length !== memberIds.length) {
        throw new Error("MEMBER_NOT_FOUND");
      }
      const memberMap = new Map(memberRows.map((member) => [member.id, member]));
      const recipients = normalizedRecipients.map(
        (recipient: {
          memberId: string;
          energyKwh: number;
          customWeight: number;
        }) => {
          const member = memberMap.get(recipient.memberId);
          if (!member) throw new Error("MEMBER_NOT_FOUND");
          return {
            ...recipient,
            name: member.name,
            role: member.role,
            email: member.email,
            pod: member.pod,
          };
        },
      );

      const preview = calculatePreview(
        grossAmount,
        reservePercent,
        method,
        recipients,
      );

      if (
        (method === "energy" || method === "custom") &&
        preview.totalWeight <= 0
      ) {
        throw new Error("INVALID_WEIGHTS");
      }
      if (
        method === "split_60_40" &&
        (!preview.hasProducer || !preview.hasConsumer)
      ) {
        throw new Error("INVALID_GROUPS");
      }

      const [distribution] = await tx
        .insert(distributions)
        .values({
          title,
          referencePeriod,
          paymentDate: paymentDate || null,
          grossAmount: (preview.grossCents / 100).toFixed(2),
          reservePercent: reservePercent.toFixed(2),
          reserveAmount: (preview.reserveCents / 100).toFixed(2),
          netAmount: (preview.netCents / 100).toFixed(2),
          method,
          recipientCount: recipients.length,
          notes: cleanText(body.notes) || null,
        })
        .returning();

      await tx.insert(distributionAllocations).values(
        preview.allocations.map((allocation) => ({
          distributionId: distribution.id,
          memberId: allocation.memberId,
          memberName: allocation.name,
          memberEmail: allocation.email,
          memberPod: allocation.pod,
          energyKwh: allocation.energyKwh.toFixed(3),
          weight: allocation.weight.toFixed(6),
          percentage: allocation.percentage.toFixed(6),
          amount: allocation.amount.toFixed(2),
        })),
      );

      return distribution;
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "MEMBER_NOT_FOUND") {
      return NextResponse.json(
        { error: "Uno dei soci selezionati non esiste più. Ricarica la pagina." },
        { status: 400 },
      );
    }
    if (error instanceof Error && error.message === "INVALID_WEIGHTS") {
      return NextResponse.json(
        {
          error:
            "Inserisci almeno un valore maggiore di zero per il criterio scelto.",
        },
        { status: 400 },
      );
    }
    if (error instanceof Error && error.message === "INVALID_GROUPS") {
      return NextResponse.json(
        {
          error:
            "Per il criterio 60 e 40 servono almeno un produttore e un consumatore tra i soci selezionati.",
        },
        { status: 400 },
      );
    }
    console.error("POST /api/distributions", error);
    return NextResponse.json(
      { error: "Impossibile salvare il riparto." },
      { status: 500 },
    );
  }
}