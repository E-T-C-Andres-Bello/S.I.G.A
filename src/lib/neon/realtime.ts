import { createRealtime, rawSql } from "@neon/realtime/server";
import type { RealtimeDemoMessageRow } from "@/features/realtime-demo/types";

function getDatabaseName(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL no está configurada.");
  }
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!name) {
    throw new Error("DATABASE_URL no incluye un nombre de base de datos.");
  }
  return name;
}

let realtimeServer: ReturnType<typeof createRealtime> | undefined;

function getRealtimeServer() {
  if (!realtimeServer) {
    const secret = process.env.NEON_REALTIME_SECRET?.trim();
    if (!secret) {
      throw new Error("NEON_REALTIME_SECRET no está configurada.");
    }
    realtimeServer = createRealtime({
      secret,
      db: getDatabaseName(),
      debugMode: process.env.NODE_ENV === "development",
    });
  }
  return realtimeServer;
}

export function realtimeDemoMessagesQuery() {
  return rawSql<RealtimeDemoMessageRow>(
    "SELECT id, body, created_at FROM public.realtime_demo_messages ORDER BY created_at DESC, id DESC LIMIT 50"
  );
}

export function sealRealtimeDemoMessages() {
  return getRealtimeServer().seal({ query: realtimeDemoMessagesQuery() });
}
