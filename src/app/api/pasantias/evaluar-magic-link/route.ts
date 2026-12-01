import { NextResponse, type NextRequest } from "next/server";
import { submitMagicLinkEvaluationSchema } from "@/features/pasantias/coordinacion-schemas";
import {
  callNeonRpcScalar,
  isNeonDatabaseConfigured,
  withAnonDb,
} from "@/lib/db/neon";
import {
  enforceRateLimit,
  resolveRequestClientIp,
} from "@/lib/security/rate-limit";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip = resolveRequestClientIp(request);
  const rate = await enforceRateLimit({
    namespace: "pasantias_magic_link_eval",
    clientKey: ip,
    limit: 10,
    windowMs: 60_000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Demasiadas solicitudes. Intenta nuevamente en un minuto." },
      { status: 429 }
    );
  }

  if (!isNeonDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Servicio no disponible." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const parsed = submitMagicLinkEvaluationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400 }
    );
  }

  const finalScore =
    parsed.data.punctuality +
    parsed.data.technicalExecution +
    parsed.data.responsibility +
    parsed.data.teamwork +
    parsed.data.communication;

  try {
    await withAnonDb((client) =>
      callNeonRpcScalar(client, "siga_public_enviar_evaluacion_magic_link", {
        p_raw_token: parsed.data.rawToken,
        p_rubric_scores_json: {
          punctuality: parsed.data.punctuality,
          technicalExecution: parsed.data.technicalExecution,
          responsibility: parsed.data.responsibility,
          teamwork: parsed.data.teamwork,
          communication: parsed.data.communication,
        },
        p_final_score: finalScore,
        p_observations: parsed.data.observations ?? null,
      })
    );

    return NextResponse.json({ ok: true, finalScore });
  } catch (err) {
    const msg =
      err && typeof err === "object" && "message" in err
        ? String((err as { message?: string }).message ?? "")
        : "";
    return NextResponse.json(
      {
        error:
          msg.includes("utilizado") || msg.includes("expirado")
            ? msg
            : "No fue posible registrar la evaluación.",
      },
      { status: 400 }
    );
  }
}

