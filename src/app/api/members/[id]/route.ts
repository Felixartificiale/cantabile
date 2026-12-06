import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { authenticate } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function parseNumber(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  if (typeof value !== "string") return NaN;
  return Number(value.trim().replace(",", "."));
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
    const { id } = await context.params;
    const database = await getDb();
    const body = await request.json();
    const name = cleanText(body.name);
    const email = cleanText(body.email);
    const energy = parseNumber(body.sharedEnergyKwh ?? 0);
    const role = body.role;

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Inserisci il nome completo del socio." },
        { status: 400 },
      );
    }
    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
      return NextResponse.json(
        { error: "L’indirizzo email non sembra valido." },
        { status: 400 },
      );
    }
    if (!Number.isFinite(energy) || energy < 0) {
      return NextResponse.json(
        { error: "L’energia condivisa deve essere un numero positivo." },
        { status: 400 },
      );
    }
    if (!["consumer", "producer", "prosumer"].includes(role)) {
      return NextResponse.json(
        { error: "Seleziona un ruolo valido." },
        { status: 400 },
      );
    }

    const [member] = await database
      .update(members)
      .set({
        name,
        email: email || null,
        pod: cleanText(body.pod).toUpperCase() || null,
        role,
        sharedEnergyKwh: energy.toFixed(3),
        active: body.active !== false,
        notes: cleanText(body.notes) || null,
        updatedAt: new Date(),
      })
      .where(eq(members.id, id))
      .returning();

    if (!member) {
      return NextResponse.json(
        { error: "Socio non trovato." },
        { status: 404 },
      );
    }
    return NextResponse.json(member);
  } catch (error) {
    console.error("PATCH /api/members/[id]", error);
    return NextResponse.json(
      { error: "Impossibile aggiornare il socio." },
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
    const [member] = await database
      .delete(members)
      .where(eq(members.id, id))
      .returning();

    if (!member) {
      return NextResponse.json(
        { error: "Socio non trovato." },
        { status: 404 },
      );
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/members/[id]", error);
    return NextResponse.json(
      { error: "Impossibile eliminare il socio." },
      { status: 500 },
    );
  }
}