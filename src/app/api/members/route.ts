import { asc, desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { members } from "@/db/schema";
import { authenticate } from "@/lib/auth-server";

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
      .from(members)
      .orderBy(desc(members.active), asc(members.name));
    return NextResponse.json(rows);
  } catch (error) {
    console.error("GET /api/members", error);
    return NextResponse.json(
      { error: "Impossibile caricare i soci." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  try {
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

    const database = await getDb();
    const [member] = await database
      .insert(members)
      .values({
        name,
        email: email || null,
        pod: cleanText(body.pod).toUpperCase() || null,
        role,
        sharedEnergyKwh: energy.toFixed(3),
        active: body.active !== false,
        notes: cleanText(body.notes) || null,
      })
      .returning();

    return NextResponse.json(member, { status: 201 });
  } catch (error) {
    console.error("POST /api/members", error);
    return NextResponse.json(
      { error: "Impossibile salvare il socio." },
      { status: 500 },
    );
  }
}