import { attachDatabasePool } from "@neon/functions";
import pg, { type PoolClient } from "pg";
import { verifyWorkflowInvocationAuth } from "../_shared/webhook-auth";

const { Pool } = pg;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_CATEGORIES = new Set([
  "tercera_persona",
  "tiempos_verbales",
  "estructura",
  "normas_estilo",
  "ortografia",
]);

const VALID_SEVERITIES = new Set(["alta", "media", "sugerencia"]);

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
    console.error("[internshipai] Idle pool error:", err.message);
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
      // ignore rollback errors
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

function resolveN8nWebhookUrl(): string | null {
  const direct = process.env.N8N_WEBHOOK_URL_INTERNSHIP_AI?.trim();
  if (direct) return direct;
  const base = process.env.N8N_WEBHOOK_BASE_URL?.trim();
  if (base) {
    return `${base.replace(/\/+$/, "")}/webhook/siga-internship-ai-reviewer`;
  }
  return null;
}

function normalizeReviewPayload(raw: unknown) {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const scoreRaw = Number(obj.overallScore ?? obj.overall_score ?? 0);
  const overallScore = Number.isFinite(scoreRaw)
    ? Math.max(0, Math.min(100, Math.round(scoreRaw)))
    : 0;
  const summary = sanitizeText(obj.summary ?? obj.resumen, 1200);

  const strengthsRaw = Array.isArray(obj.strengths) ? obj.strengths : [];
  const strengths = strengthsRaw
    .map((s) => sanitizeText(s, 260))
    .filter(Boolean)
    .slice(0, 8);

  const findingsRaw = Array.isArray(obj.findings) ? obj.findings : [];
  const findings = findingsRaw
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const rec = entry as Record<string, unknown>;
      const cat = String(rec.category ?? "normas_estilo").toLowerCase();
      const sev = String(rec.severity ?? "media").toLowerCase();
      const title = sanitizeText(rec.title, 180);
      const recommendation = sanitizeText(rec.recommendation, 500);
      if (!title || !recommendation) return null;
      return {
        category: VALID_CATEGORIES.has(cat) ? cat : "normas_estilo",
        severity: VALID_SEVERITIES.has(sev) ? sev : "media",
        title,
        excerpt: sanitizeText(rec.excerpt, 280) || null,
        recommendation,
      };
    })
    .filter((f): f is NonNullable<typeof f> => f !== null)
    .slice(0, 20);

  const chaptersRaw = Array.isArray(obj.chaptersChecklist)
    ? obj.chaptersChecklist
    : [];
  const chaptersChecklist = chaptersRaw
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const rec = entry as Record<string, unknown>;
      const section = sanitizeText(rec.section, 140);
      if (!section) return null;
      return {
        section,
        detected: Boolean(rec.detected),
        note: sanitizeText(rec.note, 260) || null,
      };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null)
    .slice(0, 12);

  if (!summary && findings.length === 0) {
    return null;
  }

  return {
    overallScore,
    summary: summary || "Revisión normativa completada.",
    strengths,
    findings,
    chaptersChecklist,
    reviewedAt: new Date().toISOString(),
  };
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return jsonResponse({ ok: false, message: "Método no permitido." }, 405);
  }

  const rawBody = await req.text();
  const auth = verifyWorkflowInvocationAuth(req);
  if (!auth.authorized) {
    return jsonResponse(
      { ok: false, code: "unauthorized", message: "Invocación no autorizada." },
      401
    );
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, message: "Payload JSON inválido." }, 400);
  }

  const ticketId = String(parsed.ticketId ?? "");
  const userId = String(parsed.userId ?? "");
  const reportId = String(parsed.reportId ?? "");
  const extractedText = scrubPii(sanitizeText(parsed.extractedText, 35_000));
  const pageCount = Math.max(0, Math.min(300, Number(parsed.pageCount ?? 0)));
  const mencionName = sanitizeText(parsed.mencionName, 120) || "Técnica";

  if (
    !UUID_REGEX.test(ticketId) ||
    !UUID_REGEX.test(userId) ||
    !UUID_REGEX.test(reportId) ||
    extractedText.length < 150
  ) {
    return jsonResponse(
      { ok: false, message: "Parámetros de revisión normativa inválidos." },
      400
    );
  }

  const ticketCheck = await withServiceClient(async (client) => {
    const res = await client.query<{ res: { ok?: boolean } }>(
      "SELECT public.siga_service_verify_internship_ai_ticket($1::uuid, $2::uuid) AS res",
      [ticketId, userId]
    );
    return res.rows[0]?.res ?? { ok: false };
  });

  if (!ticketCheck.ok) {
    return jsonResponse(
      { ok: false, code: "invalid_ticket", message: "Ticket de revisión expirado." },
      403
    );
  }

  const n8nUrl = resolveN8nWebhookUrl();
  if (!n8nUrl) {
    await withServiceClient((client) =>
      client.query(
        "SELECT public.siga_finish_internship_ai_usage($1::uuid, $2::uuid, 'failed', NULL, 'n8n_not_configured')",
        [ticketId, reportId]
      )
    );
    return jsonResponse(
      {
        ok: false,
        code: "n8n_not_configured",
        message:
          "El flujo de revisión normativa asistida por IA aún no está conectado en este entorno.",
      },
      503
    );
  }

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const n8nSecret = process.env.N8N_WEBHOOK_SECRET?.trim();
    if (n8nSecret) {
      headers["x-siga-n8n-secret"] = n8nSecret;
    }

    const upstream = await fetch(n8nUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        source: "siga-etc-andres-bello",
        workflow: "internship-normative-review",
        institution: 'E.T.C. "Andrés Bello" (DEA OD01340701)',
        mencionName,
        pageCount,
        normativeReference: {
          minPages: 30,
          marginsCm: { left: 4, top: 3, right: 3, bottom: 3 },
          font: "Times New Roman 12 o Arial 11",
          lineSpacing: 1.5,
          voice: "Tercera persona impersonal (sin yo/tú/nosotros)",
          verbTense: "Tiempo pasado en actividades ejecutadas",
          requiredSections: [
            "Carátula y Portada (sin fotos de empresa ni pasantes)",
            "Índice",
            "Introducción",
            "Capítulo I: Estructura Organizativa y Políticas Tecnológicas",
            "Capítulo II: Planificación, Cronograma y Descripción de Operaciones",
            "Capítulo III: Ejecución Laboral de Aspectos Técnicos, Toma de Decisiones y Habilidades",
            "Conclusiones y Recomendaciones",
            "Citas Bibliográficas y Anexos",
          ],
        },
        extractedText,
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!upstream.ok) {
      throw new Error(`n8n_http_${upstream.status}`);
    }

    const upstreamJson = (await upstream.json()) as Record<string, unknown>;
    const normalized = normalizeReviewPayload(
      upstreamJson.review ?? upstreamJson
    );

    if (!normalized) {
      throw new Error("invalid_n8n_review_payload");
    }

    await withServiceClient((client) =>
      client.query(
        "SELECT public.siga_finish_internship_ai_usage($1::uuid, $2::uuid, 'completed', $3::jsonb, NULL)",
        [ticketId, reportId, JSON.stringify(normalized)]
      )
    );

    return jsonResponse({ ok: true, review: normalized }, 200);
  } catch (err) {
    const code = err instanceof Error ? err.message.slice(0, 64) : "n8n_error";
    console.error("[internshipai] Error en flujo n8n:", code);
    await withServiceClient((client) =>
      client.query(
        "SELECT public.siga_finish_internship_ai_usage($1::uuid, $2::uuid, 'failed', NULL, $3::text)",
        [ticketId, reportId, code]
      )
    );
    return jsonResponse(
      {
        ok: false,
        code: "upstream_failed",
        message:
          "No se pudo completar la revisión normativa en este momento. Intenta nuevamente más tarde.",
      },
      502
    );
  }
}
