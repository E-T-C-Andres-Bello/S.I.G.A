import { NextResponse, type NextRequest } from "next/server";
import { getServerAuthSession, isAuthConfigured } from "@/lib/auth/server";
import { callNeonRpcScalar, withServiceDb, withUserDb } from "@/lib/db/neon";
import { resolveNeonFunctionUrl } from "@/lib/db/neon-functions";
import { devWarn } from "@/lib/dev-logger";
import {
  enforceRateLimit,
  resolveRequestClientIp,
} from "@/lib/security/rate-limit";
import {
  scrubStudyTextForLlm,
  studyAiCornellResponseSchema,
  studyAiFlashcardsResponseSchema,
  studyAiMindMapResponseSchema,
  studyAiNotebookChatResponseSchema,
  studyAiRequestSchema,
  studyAiStudyPlanResponseSchema,
} from "@/lib/validators/study-zone";

export const runtime = "nodejs";

const MAX_REQUEST_BYTES = 48 * 1024;

async function closeStudyTicketOnError(
  usageLogId: string,
  status: "failed" | "timeout"
): Promise<void> {
  try {
    await withServiceDb((client) =>
      callNeonRpcScalar(client, "siga_finish_study_ai_usage", {
        p_usage_log_id: usageLogId,
        p_status: status,
        p_latency_ms: 0,
      })
    );
  } catch {
    // limpieza best-effort
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const clientIp = resolveRequestClientIp(request);
  const ipRate = await enforceRateLimit({
    namespace: "study_ai_ip",
    clientKey: clientIp,
    limit: 20,
    windowMs: 60_000,
  });
  if (!ipRate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message: "Demasiadas solicitudes seguidas. Espera unos segundos.",
      },
      { status: 429, headers: { "Retry-After": String(ipRate.retryAfterSec) } }
    );
  }

  if (!isAuthConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        message: "El asistente de estudio no está disponible temporalmente.",
      },
      { status: 503 }
    );
  }

  const session = await getServerAuthSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, message: "Tu sesión institucional expiró." },
      { status: 401 }
    );
  }

  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > MAX_REQUEST_BYTES) {
    return NextResponse.json(
      { ok: false, message: "El contenido enviado excede el tamaño máximo permitido." },
      { status: 413 }
    );
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return NextResponse.json(
      { ok: false, message: "No se pudo leer la solicitud." },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_REQUEST_BYTES) {
    return NextResponse.json(
      { ok: false, message: "El contenido enviado excede el tamaño máximo permitido." },
      { status: 413 }
    );
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { ok: false, message: "Formato de solicitud inválido." },
      { status: 400 }
    );
  }

  const parsed = studyAiRequestSchema.safeParse(rawJson);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        message:
          parsed.error.issues[0]?.message ??
          "Revisa los datos enviados antes de continuar.",
      },
      { status: 400 }
    );
  }

  const fnUrl = resolveNeonFunctionUrl("studyai", "NEON_FUNCTION_STUDYAI_URL");
  if (!fnUrl) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "El asistente inteligente aún no está conectado en este entorno. Puedes seguir usando apuntes, PDFs, flashcards SM-2, mapas mentales locales, agenda y audio sin conexión.",
      },
      { status: 503 }
    );
  }

  let quota: {
    allowed?: boolean;
    usage_log_id?: string;
    remaining?: number;
  } | null = null;

  try {
    quota = await withUserDb(
      { authUserId: session.authUserId, email: session.email },
      (client) =>
        callNeonRpcScalar<typeof quota>(
          client,
          "siga_consume_study_ai_quota",
          { p_request_mode: parsed.data.mode }
        )
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("cuenta institucional") || msg.includes("Solo estudiantes")) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Necesitas una cuenta institucional verificada de estudiante para usar el asistente inteligente.",
        },
        { status: 403 }
      );
    }
    devWarn("study-ai", "Error verificando cuota diaria", {
      detail: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, message: "No fue posible verificar tu acceso al asistente." },
      { status: 500 }
    );
  }

  if (!quota || !quota.allowed || !quota.usage_log_id) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Alcanzaste tu límite diario de 25 consultas al asistente inteligente. Puedes continuar estudiando y repasando tus materiales sin conexión.",
      },
      { status: 429 }
    );
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const workflowSecret = process.env.WORKFLOW_WEBHOOK_SECRET?.trim();
  if (workflowSecret) {
    headers["x-siga-workflow-secret"] = workflowSecret;
  }

  const input = parsed.data;
  let payload: Record<string, unknown>;

  if (input.mode === "summarize_cornell") {
    payload = {
      usage_log_id: quota.usage_log_id,
      mode: input.mode,
      subject_name: scrubStudyTextForLlm(input.subjectName),
      note_title: scrubStudyTextForLlm(input.noteTitle),
      notes_body: scrubStudyTextForLlm(input.notesBody),
    };
  } else if (input.mode === "generate_flashcards") {
    payload = {
      usage_log_id: quota.usage_log_id,
      mode: input.mode,
      subject_name: scrubStudyTextForLlm(input.subjectName),
      topic_title: scrubStudyTextForLlm(input.topicTitle),
      source_text: scrubStudyTextForLlm(input.sourceText),
      card_count: input.cardCount,
    };
  } else if (input.mode === "notebook_chat") {
    payload = {
      usage_log_id: quota.usage_log_id,
      mode: input.mode,
      subject_name: scrubStudyTextForLlm(input.subjectName),
      question: scrubStudyTextForLlm(input.question),
      sources: input.sources.map((s) => ({
        index: s.index,
        title: scrubStudyTextForLlm(s.title),
        kind: s.kind,
        excerpt: scrubStudyTextForLlm(s.excerpt),
      })),
      history: input.history.map((h) => ({
        role: h.role,
        content: scrubStudyTextForLlm(h.content),
      })),
    };
  } else if (input.mode === "generate_study_plan") {
    payload = {
      usage_log_id: quota.usage_log_id,
      mode: input.mode,
      subject_name: scrubStudyTextForLlm(input.subjectName),
      target_date: input.targetDate,
      sources: input.sources.map((s) => ({
        index: s.index,
        title: scrubStudyTextForLlm(s.title),
        kind: s.kind,
        excerpt: scrubStudyTextForLlm(s.excerpt),
      })),
    };
  } else {
    payload = {
      usage_log_id: quota.usage_log_id,
      mode: "generate_mind_map",
      subject_name: scrubStudyTextForLlm(input.subjectName),
      topic_title: scrubStudyTextForLlm(input.topicTitle),
      sources: input.sources.map((s) => ({
        index: s.index,
        title: scrubStudyTextForLlm(s.title),
        kind: s.kind,
        excerpt: scrubStudyTextForLlm(s.excerpt),
      })),
    };
  }

  let fnRes: Response;
  try {
    fnRes = await fetch(fnUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(48_000),
    });
  } catch (err) {
    await closeStudyTicketOnError(quota.usage_log_id, "timeout");
    devWarn("study-ai", "Timeout hacia servicio de flujo IA", {
      detail: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      {
        ok: false,
        message:
          "El asistente tardó demasiado en responder. Intenta de nuevo en unos segundos.",
      },
      { status: 504 }
    );
  }

  let data: unknown = null;
  try {
    data = await fnRes.json();
  } catch {
    data = null;
  }

  if (
    !fnRes.ok ||
    !data ||
    (typeof data === "object" && (data as { ok?: unknown }).ok === false)
  ) {
    await closeStudyTicketOnError(quota.usage_log_id, "failed");
    return NextResponse.json(
      {
        ok: false,
        message:
          "El asistente de estudio no pudo procesar la solicitud en este momento. Intenta nuevamente.",
      },
      { status: 502 }
    );
  }

  const validated =
    input.mode === "summarize_cornell"
      ? studyAiCornellResponseSchema.safeParse(data)
      : input.mode === "generate_flashcards"
        ? studyAiFlashcardsResponseSchema.safeParse(data)
        : input.mode === "notebook_chat"
          ? studyAiNotebookChatResponseSchema.safeParse(data)
          : input.mode === "generate_study_plan"
            ? studyAiStudyPlanResponseSchema.safeParse(data)
            : studyAiMindMapResponseSchema.safeParse(data);

  if (!validated.success) {
    await closeStudyTicketOnError(quota.usage_log_id, "failed");
    return NextResponse.json(
      {
        ok: false,
        message:
          "La respuesta recibida no tuvo el formato esperado. Intenta nuevamente.",
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ...validated.data,
    remainingQuota: quota.remaining ?? 0,
  });
}
