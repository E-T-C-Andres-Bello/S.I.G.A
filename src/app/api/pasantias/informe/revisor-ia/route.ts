import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { redactSigaPiiForLlm } from "@/lib/analytics/sentry-scrub";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { isAuthConfigured } from "@/lib/auth/server";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  withServiceDb,
  withUserDb,
} from "@/lib/db/neon";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import {
  internshipAiReviewRequestSchema,
  internshipNormativeReviewSchema,
} from "@/lib/validators/pasantias";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 120 * 1024;

function resolveInternshipAiFunctionUrl(): string | null {
  const override = process.env.NEON_FUNCTION_INTERNSHIPAI_URL?.trim();
  if (override) {
    try {
      const parsed = new URL(override);
      const isLocal =
        parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
      if (
        parsed.protocol === "https:" ||
        (parsed.protocol === "http:" && isLocal)
      ) {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  const branchId = process.env.NEON_BRANCH_ID?.trim();
  const hostSuffix = process.env.NEON_FUNCTION_HOST_SUFFIX?.trim();
  if (branchId && hostSuffix) {
    return `https://${branchId}-internshipai.${hostSuffix.replace(/^\.+/, "")}`;
  }
  if (hostSuffix) {
    return `https://internshipai.${hostSuffix.replace(/^\.+/, "")}`;
  }
  return null;
}

async function releaseAbandonedTicket(
  ticketId: string,
  reportId: string,
  errorCode: string
): Promise<void> {
  try {
    await withServiceDb((client) =>
      callNeonRpcScalar(client, "siga_finish_internship_ai_usage", {
        p_ticket_id: ticketId,
        p_report_id: reportId,
        p_status: "failed",
        p_review_json: null,
        p_error_code: errorCode,
      })
    );
  } catch {
    // Best-effort cleanup
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isAuthConfigured() || !isNeonDatabaseConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        message: "El Revisor Normativo IA no está disponible temporalmente.",
      },
      { status: 503 }
    );
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return NextResponse.json(
      {
        ok: false,
        message:
          resolved.reason === "no_session"
            ? "Tu sesión institucional expiró."
            : "Acceso no autorizado.",
      },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }

  const { profile } = resolved;
  if (
    profile.primaryRole !== "estudiante" ||
    profile.accessTier !== "verified_workspace"
  ) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Necesitas una cuenta estudiantil institucional activa para usar el Revisor Normativo IA.",
      },
      { status: 403 }
    );
  }

  const rate = await enforceRateLimit({
    namespace: "internship_ai_reviewer",
    clientKey: profile.internalUserId,
    limit: 6,
    windowMs: 10 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Has realizado varias revisiones seguidas. Espera unos minutos antes de analizar otro borrador.",
      },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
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

  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json(
      { ok: false, message: "El texto enviado excede el límite permitido." },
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

  const parsed = internshipAiReviewRequestSchema.safeParse(rawJson);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        message:
          parsed.error.issues[0]?.message ??
          "Revisa los datos enviados al Revisor Normativo IA.",
      },
      { status: 400 }
    );
  }

  const fnUrl = resolveInternshipAiFunctionUrl();
  if (!fnUrl) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "El Revisor Normativo IA aún no está habilitado en este entorno. Tu borrador PDF quedó guardado de forma segura para revisión de tu tutor.",
      },
      { status: 503 }
    );
  }

  const quota = await withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    (client) =>
      callNeonRpcScalar<{
        ok?: boolean;
        code?: string;
        ticket_id?: string;
        remaining_today?: number;
      }>(client, "siga_consume_internship_ai_quota", {
        p_report_id: parsed.data.reportId,
      })
  );

  if (!quota?.ok || !quota.ticket_id) {
    if (quota?.code === "quota_exceeded") {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Alcanzaste el límite diario de análisis normativos con IA. Podrás realizar nuevas revisiones mañana.",
        },
        { status: 429 }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        message:
          "No cuentas con autorización para analizar este informe (requiere 6.º año con borrador propio).",
      },
      { status: 403 }
    );
  }

  const scrubbedText = redactSigaPiiForLlm(parsed.data.extractedText);
  const workflowSecret = process.env.WORKFLOW_WEBHOOK_SECRET?.trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (workflowSecret) {
    headers["x-siga-workflow-secret"] = workflowSecret;
  }

  try {
    const fnRes = await fetch(fnUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        ticketId: quota.ticket_id,
        userId: profile.internalUserId,
        reportId: parsed.data.reportId,
        extractedText: scrubbedText,
        pageCount: parsed.data.pageCount,
        mencionName: parsed.data.mencionName,
      }),
      signal: AbortSignal.timeout(50_000),
    });

    const fnBody = (await fnRes.json().catch(() => null)) as {
      ok?: boolean;
      message?: string;
      review?: unknown;
    } | null;

    if (!fnRes.ok || !fnBody?.ok) {
      return NextResponse.json(
        {
          ok: false,
          message:
            fnBody?.message ||
            "No se pudo completar la revisión normativa con IA en este momento.",
        },
        { status: fnRes.status >= 400 ? fnRes.status : 502 }
      );
    }

    const validatedReview = internshipNormativeReviewSchema.safeParse(
      fnBody.review
    );
    if (!validatedReview.success) {
      await releaseAbandonedTicket(
        quota.ticket_id,
        parsed.data.reportId,
        "invalid_schema"
      );
      return NextResponse.json(
        {
          ok: false,
          message:
            "La respuesta del flujo de revisión normativa llegó incompleta. Intenta nuevamente.",
        },
        { status: 502 }
      );
    }

    revalidatePath("/pasantias");
    return NextResponse.json({
      ok: true,
      review: validatedReview.data,
      remainingToday: Number(quota.remaining_today ?? 0),
    });
  } catch {
    await releaseAbandonedTicket(
      quota.ticket_id,
      parsed.data.reportId,
      "function_timeout"
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          "El servicio de revisión normativa tardó demasiado en responder. Intenta nuevamente.",
      },
      { status: 504 }
    );
  }
}
