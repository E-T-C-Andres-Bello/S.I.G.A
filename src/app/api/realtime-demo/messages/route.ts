import { NextResponse } from "next/server";
import { z } from "zod";
import { getNeonPool } from "@/lib/db/neon";

export const runtime = "nodejs";

const messageSchema = z.object({
  body: z.string().trim().min(1).max(500),
});

export async function POST(request: Request): Promise<NextResponse> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "El mensaje no es válido." },
      { status: 400 }
    );
  }

  const parsed = messageSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "El mensaje no es válido." },
      { status: 400 }
    );
  }

  try {
    const result = await getNeonPool().query<{
      id: string;
      body: string;
      created_at: string;
      txid: string;
    }>(
      `INSERT INTO public.realtime_demo_messages (id, body)
       VALUES ($1, $2)
       RETURNING id, body, created_at, pg_current_xact_id()::text AS txid`,
      [crypto.randomUUID(), parsed.data.body]
    );
    const row = result.rows[0];

    return NextResponse.json({
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
      txid: row.txid,
    });
  } catch (error) {
    console.error("[realtime-demo] No se pudo guardar el mensaje", error);
    return NextResponse.json(
      { error: "No se pudo enviar el mensaje. Inténtalo de nuevo." },
      { status: 500 }
    );
  }
}
