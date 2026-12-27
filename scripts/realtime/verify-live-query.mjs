import { existsSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { createRealtimeClient } from "@neon/realtime/client";

const envFile = fileURLToPath(new URL("../../.env.local", import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const baseUrl = (process.env.REALTIME_DEMO_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const realtimeUrl = process.env.NEON_REALTIME_URL;

if (!realtimeUrl) {
  console.error("Falta NEON_REALTIME_URL en .env.local.");
  process.exit(1);
}

async function postJson(path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`POST ${path} respondió ${response.status}: ${text.slice(0, 200)}`);
  }

  return response.json();
}

const sealedQuery = await postJson("/api/realtime-demo/live");
console.log("1. Consulta sellada en el servidor:", {
  fingerprint: sealedQuery.queryFingerprint.slice(0, 12),
  expiraEnSegundos: Math.round((sealedQuery.expiresAt - Date.now()) / 1000),
});

const client = createRealtimeClient({ url: realtimeUrl, logLevel: "warn" });
const subscription = client.subscribe(sealedQuery);
const seenTxids = new Set();

subscription.onStateChange((state) => {
  console.log(`   estado de la suscripción -> ${state.status}`);
});

subscription.onChange((snapshot) => {
  if (snapshot.status !== "live") return;
  console.log(`   onChange en vivo: ${snapshot.data?.length ?? 0} fila(s)`);
});

subscription.onUpdate((update) => {
  if (update.type === "changes") {
    for (const txid of update.batch.txids) seenTxids.add(txid);
    console.log(
      `   onUpdate changes: ${update.changes.map((change) => change.type).join(", ")} (txids: ${update.batch.txids.join(", ")})`
    );
  }
});

await subscription.awaitRows(() => true, 20_000);
const initialRows = subscription.getSnapshot().data ?? [];
console.log(`2. Suscriptor conectado; resultado inicial: ${initialRows.length} fila(s)`);

const body = `Cambio de prueba ${new Date().toISOString()}`;
const inserted = await postJson("/api/realtime-demo/messages", { body });
console.log("3. Fila insertada:", { id: inserted.id, body: inserted.body, txid: inserted.txid });

await subscription.awaitRows(
  (rows) => rows.some((row) => row.id === inserted.id),
  15_000
);

const snapshot = subscription.getSnapshot();
const received = snapshot.data?.find((row) => row.id === inserted.id);

console.log("4. Cambio recibido por el suscriptor:");
console.log({
  id: received?.id,
  body: received?.body,
  created_at:
    received?.created_at instanceof Date
      ? received.created_at.toISOString()
      : received?.created_at,
  totalFilas: snapshot.data?.length,
  txidConfirmadoEnLote: seenTxids.has(inserted.txid),
});

subscription.unsubscribe();
client.close();

if (!received) {
  console.error("La fila insertada no llegó al suscriptor.");
  process.exit(1);
}

console.log("5. Prueba completada: la fila insertada llegó al suscriptor en vivo.");
