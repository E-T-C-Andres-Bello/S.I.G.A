import { attachDatabasePool } from "@neon/functions";
import pg, { type PoolClient } from "pg";
import { verifyWorkflowInvocationAuth } from "../_shared/webhook-auth";

const { Pool } = pg;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_MODES = new Set([
  "generate_flashcards",
  "summarize_cornell",
  "notebook_chat",
  "generate_study_plan",
  "generate_mind_map",
]);

function normalizeNeonConnectionString(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const sslMode = parsed.searchParams.get("sslmode");
    if (
      !sslMode ||
      sslMode === "require" ||
      sslMode === "prefer" ||
      sslMode === "verify-ca"
    ) {
      parsed.searchParams.set("sslmode", "verify-full");
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

let cachedPool: pg.Pool | null = null;

function getPool(): pg.Pool {
  if (cachedPool) return cachedPool;
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL no está configurada en la Neon Function.");
  }
  const pool = new Pool({
    connectionString: normalizeNeonConnectionString(connectionString),
    max: 5,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 10_000,
    statement_timeout: 15_000,
  });
  pool.on("error", (err) => {
    console.error("[studyai] Idle pool error:", err.message);
  });
  attachDatabasePool(pool);
  cachedPool = pool;
  return pool;
}

async function withServiceClient<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE service_role");
    await client.query(
      "SELECT set_config('request.jwt.claim.role', 'service_role', true)"
    );
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignorar rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function scrubPii(raw: string): string {
  return raw
    .replace(/\b[VvEeJj]-?\d{6,9}\b/g, "[CEDULA_PROTEGIDA]")
    .replace(
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      "[CORREO_PROTEGIDO]"
    )
    .replace(
      /(?:\+?58[\s-]?)?0?(?:412|414|416|424|426|286)[\s-]?\d{3}[\s-]?\d{4}\b/g,
      "[TELEFONO_PROTEGIDO]"
    )
    .replace(/\u0000/g, "")
    .trim();
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, maxLen);
}

function sanitizeSources(raw: unknown): Array<{
  index: number;
  title: string;
  kind: string;
  excerpt: string;
}> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{
    index: number;
    title: string;
    kind: string;
    excerpt: string;
  }> = [];
  for (let i = 0; i < Math.min(raw.length, 12); i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const title = sanitizeText(obj.title, 140);
    const excerpt = scrubPii(sanitizeText(obj.excerpt, 3500));
    if (!title || !excerpt) continue;
    out.push({
      index: Math.max(1, Math.min(20, Math.round(Number(obj.index ?? i + 1)))),
      title,
      kind: sanitizeText(obj.kind, 40) || "apunte",
      excerpt,
    });
  }
  return out;
}

function resolveSafeN8nWebhookUrl(): { ok: true; url: string } | { ok: false } {
  const direct = process.env.N8N_WEBHOOK_URL_STUDY_AI?.trim();
  const base = process.env.N8N_WEBHOOK_BASE_URL?.trim();
  const raw =
    direct ||
    (base ? `${base.replace(/\/+$/, "")}/webhook/siga-zona-estudio-ia` : "");

  if (!raw) return { ok: false };

  try {
    const parsed = new URL(raw);
    const isLocalHost =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" && isLocalHost)
    ) {
      return { ok: true, url: parsed.toString() };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

async function finishUsage(
  usageLogId: string,
  status: "completed" | "failed" | "timeout",
  latencyMs: number
): Promise<void> {
  try {
    await withServiceClient((client) =>
      client.query(
        `SELECT public.siga_finish_study_ai_usage(
           p_usage_log_id := $1::uuid,
           p_status := $2::text,
           p_latency_ms := $3::integer
         )`,
        [usageLogId, status, Math.max(0, Math.min(120000, Math.round(latencyMs)))]
      )
    );
  } catch {
    // cierre best-effort
  }
}

/**
 * Neon Function (`studyai`):
 * Puente seguro entre S.I.G.A. y el workflow n8n de Cuaderno Studio:
 * - `notebook_chat`: chat sobre fuentes marcadas con citas [1], [2].
 * - `generate_flashcards`: genera tarjetas SM-2 desde fuentes.
 * - `summarize_cornell`: sintetiza Ideas Clave y Resumen Cornell.
 * - `generate_study_plan`: genera tareas y subtareas para la Agenda.
 * - `generate_mind_map`: genera árbol jerárquico para el Mapa Mental.
 */
async function handleRequest(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  if (req.method === "GET") {
    return jsonResponse({ ok: true });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  const auth = verifyWorkflowInvocationAuth(req);
  if (!auth.authorized) {
    return jsonResponse({ ok: false, error: "Unauthorized" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const usageLogId =
    typeof body.usage_log_id === "string" ? body.usage_log_id.trim() : "";
  if (!UUID_REGEX.test(usageLogId)) {
    return jsonResponse({ ok: false, error: "Invalid usage_log_id" }, 400);
  }

  const rawMode = typeof body.mode === "string" ? body.mode.trim() : "";
  const mode = VALID_MODES.has(rawMode) ? rawMode : "notebook_chat";

  const ticketCheck = await withServiceClient(async (client) => {
    const res = await client.query<{
      result: { valid?: boolean; request_mode?: string };
    }>(
      `SELECT public.siga_service_verify_study_ai_ticket(
         p_usage_log_id := $1::uuid
       ) AS result`,
      [usageLogId]
    );
    return res.rows[0]?.result ?? { valid: false };
  });

  if (!ticketCheck.valid) {
    return jsonResponse({ ok: false, error: "Ticket inválido o expirado" }, 403);
  }

  const n8nTarget = resolveSafeN8nWebhookUrl();
  if (!n8nTarget.ok) {
    await finishUsage(usageLogId, "failed", 0);
    return jsonResponse(
      { ok: false, error: "Webhook n8n de Zona de Estudio no configurado" },
      503
    );
  }

  const startedAt = Date.now();
  const n8nHeaders: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const n8nSecret = process.env.N8N_WEBHOOK_SECRET?.trim();
  if (n8nSecret) {
    n8nHeaders["x-siga-n8n-secret"] = n8nSecret;
  }

  let n8nPayload: Record<string, unknown>;
  if (mode === "summarize_cornell") {
    n8nPayload = {
      source: "siga_study_zone",
      mode,
      subject_name: sanitizeText(body.subject_name, 100) || "Estudio general",
      note_title: sanitizeText(body.note_title, 140),
      notes_body: scrubPii(sanitizeText(body.notes_body, 12000)),
    };
  } else if (mode === "generate_flashcards") {
    n8nPayload = {
      source: "siga_study_zone",
      mode,
      subject_name: sanitizeText(body.subject_name, 100) || "Estudio general",
      topic_title: sanitizeText(body.topic_title, 140),
      source_text: scrubPii(sanitizeText(body.source_text, 10000)),
      card_count: Math.min(12, Math.max(3, Math.round(Number(body.card_count ?? 6)))),
    };
  } else if (mode === "notebook_chat") {
    n8nPayload = {
      source: "siga_study_zone",
      mode,
      subject_name: sanitizeText(body.subject_name, 100) || "Cuaderno general",
      question: scrubPii(sanitizeText(body.question, 1000)),
      sources: sanitizeSources(body.sources),
      history: Array.isArray(body.history)
        ? body.history.slice(-6).map((h) => {
            const obj = (h && typeof h === "object" ? h : {}) as Record<string, unknown>;
            return {
              role: obj.role === "assistant" ? "assistant" : "user",
              content: scrubPii(sanitizeText(obj.content, 800)),
            };
          })
        : [],
    };
  } else if (mode === "generate_study_plan") {
    n8nPayload = {
      source: "siga_study_zone",
      mode,
      subject_name: sanitizeText(body.subject_name, 100) || "Cuaderno general",
      target_date: sanitizeText(body.target_date, 12) || null,
      sources: sanitizeSources(body.sources),
    };
  } else {
    n8nPayload = {
      source: "siga_study_zone",
      mode: "generate_mind_map",
      subject_name: sanitizeText(body.subject_name, 100) || "Cuaderno general",
      topic_title: sanitizeText(body.topic_title, 140),
      sources: sanitizeSources(body.sources),
    };
  }

  let n8nRes: Response;
  try {
    n8nRes = await fetch(n8nTarget.url, {
      method: "POST",
      headers: n8nHeaders,
      body: JSON.stringify(n8nPayload),
      redirect: "error",
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    await finishUsage(usageLogId, "timeout", Date.now() - startedAt);
    return jsonResponse(
      { ok: false, error: "Tiempo de espera agotado al consultar el asistente de estudio" },
      504
    );
  }

  const latencyMs = Date.now() - startedAt;
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = (await n8nRes.json()) as Record<string, unknown>;
  } catch {
    parsed = null;
  }

  if (!n8nRes.ok || !parsed || parsed.ok === false) {
    await finishUsage(usageLogId, "failed", latencyMs);
    return jsonResponse(
      { ok: false, error: "El asistente de estudio no pudo procesar la solicitud" },
      502
    );
  }

  await finishUsage(usageLogId, "completed", latencyMs);

  if (mode === "summarize_cornell") {
    const cuesText = sanitizeText(parsed.cuesText ?? parsed.cues_text, 3000);
    const summaryText = sanitizeText(parsed.summaryText ?? parsed.summary_text, 2000);
    if (!cuesText || !summaryText) {
      return jsonResponse({ ok: false, error: "Respuesta incompleta del sintetizador" }, 502);
    }
    return jsonResponse({ ok: true, mode, cuesText, summaryText });
  }

  if (mode === "generate_flashcards") {
    const rawCards = Array.isArray(parsed.cards) ? parsed.cards : [];
    const cards = rawCards
      .slice(0, 15)
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const c = item as Record<string, unknown>;
        const frontText = sanitizeText(c.frontText ?? c.front_text ?? c.question, 600);
        const backText = sanitizeText(c.backText ?? c.back_text ?? c.answer, 1200);
        const hintText = sanitizeText(c.hintText ?? c.hint_text ?? c.hint, 240);
        if (frontText.length < 2 || backText.length < 2) return null;
        return { frontText, backText, hintText };
      })
      .filter(Boolean);
    if (cards.length === 0) {
      return jsonResponse({ ok: false, error: "No se recibieron tarjetas válidas" }, 502);
    }
    return jsonResponse({ ok: true, mode, cards });
  }

  if (mode === "notebook_chat") {
    const answer = sanitizeText(parsed.answer ?? parsed.reply, 4000);
    if (answer.length < 4) {
      return jsonResponse({ ok: false, error: "Respuesta vacía del asistente" }, 502);
    }
    const rawCites = Array.isArray(parsed.citations) ? parsed.citations : [];
    const citations = rawCites
      .slice(0, 8)
      .map((c) => {
        if (!c || typeof c !== "object") return null;
        const obj = c as Record<string, unknown>;
        const idx = Math.round(Number(obj.sourceIndex ?? obj.source_index ?? 0));
        if (idx < 1 || idx > 20) return null;
        return {
          sourceIndex: idx,
          quote: sanitizeText(obj.quote, 240),
        };
      })
      .filter(Boolean);
    const rawFollowUps = Array.isArray(
      parsed.followUpQuestions ?? parsed.follow_up_questions
    )
      ? ((parsed.followUpQuestions ?? parsed.follow_up_questions) as unknown[])
      : [];
    const followUpQuestions = rawFollowUps
      .slice(0, 4)
      .map((q) => sanitizeText(q, 200))
      .filter(Boolean);

    return jsonResponse({
      ok: true,
      mode,
      answer,
      citations,
      followUpQuestions,
    });
  }

  if (mode === "generate_study_plan") {
    const rawTasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
    const tasks = rawTasks
      .slice(0, 10)
      .map((t) => {
        if (!t || typeof t !== "object") return null;
        const obj = t as Record<string, unknown>;
        const title = sanitizeText(obj.title, 180);
        if (title.length < 2) return null;
        const priority =
          obj.priority === "high" || obj.priority === "low" ? obj.priority : "medium";
        const dueDateRaw = sanitizeText(obj.dueDate ?? obj.due_date, 12);
        const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDateRaw) ? dueDateRaw : null;
        const subtasks = Array.isArray(obj.subtasks)
          ? obj.subtasks
              .slice(0, 6)
              .map((s) => sanitizeText(s, 120))
              .filter(Boolean)
          : [];
        return {
          title,
          priority,
          dueDate,
          notes: sanitizeText(obj.notes, 600),
          subtasks,
        };
      })
      .filter(Boolean);

    if (tasks.length === 0) {
      return jsonResponse({ ok: false, error: "No se pudo estructurar el plan de estudio" }, 502);
    }
    return jsonResponse({
      ok: true,
      mode,
      planSummary: sanitizeText(parsed.planSummary ?? parsed.plan_summary, 800),
      tasks,
    });
  }

  // generate_mind_map
  const rootTitle =
    sanitizeText(parsed.rootTitle ?? parsed.root_title, 140) || "Mapa Mental";
  const rawBranches = Array.isArray(parsed.branches) ? parsed.branches : [];
  const branches = rawBranches
    .slice(0, 8)
    .map((b, bIdx) => {
      if (!b || typeof b !== "object") return null;
      const obj = b as Record<string, unknown>;
      const label = sanitizeText(obj.label, 120);
      if (!label) return null;
      const rawChildren = Array.isArray(obj.children) ? obj.children : [];
      const children = rawChildren
        .slice(0, 8)
        .map((c, cIdx) => {
          if (!c || typeof c !== "object") return null;
          const cObj = c as Record<string, unknown>;
          const cLabel = sanitizeText(cObj.label, 120);
          if (!cLabel) return null;
          return {
            id: sanitizeText(cObj.id, 64) || `n-${bIdx}-${cIdx}`,
            label: cLabel,
            summary: sanitizeText(cObj.summary, 320),
          };
        })
        .filter(Boolean);
      return {
        id: sanitizeText(obj.id, 64) || `b-${bIdx}`,
        label,
        summary: sanitizeText(obj.summary, 320),
        children,
      };
    })
    .filter(Boolean);

  if (branches.length === 0) {
    return jsonResponse({ ok: false, error: "Mapa mental vacío" }, 502);
  }

  return jsonResponse({
    ok: true,
    mode: "generate_mind_map",
    rootTitle,
    branches,
  });
}

export default handleRequest;
