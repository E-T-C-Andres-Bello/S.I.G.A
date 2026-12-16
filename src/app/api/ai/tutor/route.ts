import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { detectsDirectHomeworkSolveAttempt } from "@/lib/ai/socratic-tutor-guard";
import { redactSigaPiiForLlm } from "@/lib/analytics/sentry-scrub";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { isAuthConfigured } from "@/lib/auth/server";
import { getGeminiServerApiKey } from "@/lib/auth/server-secrets";
import { querySingleRow, withUserDb } from "@/lib/db/neon";
import {
  enforceRateLimit,
  resolveRequestClientIp,
} from "@/lib/security/rate-limit";

export const runtime = "nodejs";

const tutorQuerySchema = z.object({
  virtualCourseId: z.string().uuid("Curso virtual inválido."),
  question: z
    .string()
    .trim()
    .min(4, "Escribe una consulta más específica sobre la guía de estudio.")
    .max(1200, "La consulta no puede exceder los 1200 caracteres."),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const clientIp = resolveRequestClientIp(request);
  const rate = await enforceRateLimit({
    namespace: "ai_socratic_tutor",
    clientKey: clientIp,
    limit: 15,
    windowMs: 60_000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        code: "rate_limited",
        message:
          "Has realizado muchas consultas seguidas al Tutor IA. Espera unos segundos antes de continuar.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  if (!isAuthConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        code: "service_unavailable",
        message: "El servicio del Aula Virtual no está disponible en este momento.",
      },
      { status: 503 }
    );
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    const isUnauthenticated = resolved.reason === "no_session";
    return NextResponse.json(
      {
        ok: false,
        code: isUnauthenticated ? "unauthorized" : "forbidden",
        message: isUnauthenticated
          ? "Tu sesión institucional expiró. Inicia sesión nuevamente."
          : "Acceso no autorizado al Tutor IA.",
      },
      { status: isUnauthenticated ? 401 : 403 }
    );
  }

  const { profile } = resolved;

  const userRate = await enforceRateLimit({
    namespace: "ai_socratic_tutor_user",
    clientKey: profile.authUserId,
    limit: 15,
    windowMs: 60_000,
  });

  if (!userRate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        code: "rate_limited",
        message:
          "Has realizado muchas consultas seguidas al Tutor IA. Espera unos segundos antes de continuar.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(userRate.retryAfterSec) },
      }
    );
  }

  if (profile.accessTier !== "verified_workspace") {
    return NextResponse.json(
      {
        ok: false,
        code: "forbidden",
        message:
          "Necesitas una cuenta institucional verificada (@etcandresbello.org) para consultar al Tutor IA.",
      },
      { status: 403 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: "invalid_input", message: "Formato de solicitud inválido." },
      { status: 400 }
    );
  }

  const parsed = tutorQuerySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_input",
        message: parsed.error.issues[0]?.message ?? "Consulta inválida.",
      },
      { status: 400 }
    );
  }

  const sanitizedQuestion = redactSigaPiiForLlm(parsed.data.question);

  if (detectsDirectHomeworkSolveAttempt(sanitizedQuestion)) {
    return NextResponse.json(
      {
        ok: false,
        code: "socratic_policy_block",
        message:
          "El Tutor Socrático está diseñado para explicarte los conceptos de las guías de tu profesor y guiarte paso a paso, no para resolver directamente la tarea o evaluación. Cuéntame qué parte del tema ya intentaste y qué duda específica tienes.",
      },
      { status: 422 }
    );
  }

  let courseRow: {
    id: string;
    ai_tutor_enabled: boolean;
    is_published: boolean;
  } | null = null;

  try {
    courseRow = await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        querySingleRow<{
          id: string;
          ai_tutor_enabled: boolean;
          is_published: boolean;
        }>(
          client,
          `SELECT vc.id, vc.ai_tutor_enabled, vc.is_published
             FROM public.virtual_courses vc
             JOIN public.teacher_assignments ta ON ta.id = vc.teacher_assignment_id
             JOIN public.school_years sy ON sy.id = ta.school_year_id
            WHERE vc.id = $1::uuid
              AND (
                NOT $2::boolean
                OR (
                  ta.teacher_user_id = $3::uuid
                  AND ta.is_active = true
                  AND sy.is_current = true
                )
              )
            LIMIT 1`,
          [
            parsed.data.virtualCourseId,
            profile.primaryRole === "docente",
            profile.internalUserId,
          ]
        )
    );
  } catch {
    courseRow = null;
  }

  if (!courseRow) {
    return NextResponse.json(
      {
        ok: false,
        code: "course_not_accessible",
        message: "No tienes acceso a este curso del Aula Virtual o aún no ha sido publicado.",
      },
      { status: 403 }
    );
  }

  if (!courseRow.ai_tutor_enabled) {
    return NextResponse.json(
      {
        ok: false,
        code: "tutor_disabled",
        message:
          "El docente de esta asignatura desactivó temporalmente el Tutor IA (por ejemplo, durante una evaluación en curso).",
      },
      { status: 403 }
    );
  }

  const geminiApiKey = getGeminiServerApiKey();
  if (!geminiApiKey) {
    return NextResponse.json(
      {
        ok: false,
        code: "ai_provider_not_configured",
        message:
          "El motor de inteligencia artificial académica aún no está activo en este entorno. Consulta directamente las guías publicadas por tu docente en el curso.",
      },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      ok: false,
      code: "no_indexed_guides",
      message:
        "Tu docente aún no ha publicado guías indexadas para el Tutor IA en esta asignatura.",
    },
    { status: 404 }
  );
}
