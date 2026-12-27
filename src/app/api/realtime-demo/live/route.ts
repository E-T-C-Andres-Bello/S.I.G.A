import { NextResponse } from "next/server";
import { sealRealtimeDemoMessages } from "@/lib/neon/realtime";

export const runtime = "nodejs";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export async function POST(): Promise<NextResponse> {
  try {
    const sealedQuery = await sealRealtimeDemoMessages();
    return NextResponse.json(sealedQuery, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[realtime-demo] No se pudo sellar la consulta en vivo", error);
    return NextResponse.json(
      { error: "No se pudo preparar la actualización en vivo." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
