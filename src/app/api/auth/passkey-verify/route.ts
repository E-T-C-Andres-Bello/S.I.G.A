import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  getServerAuthSession,
  isAuthConfigured,
  signOutServerSession,
} from "@/lib/auth/server";
import { verifyPreEnrolledAccess } from "@/lib/auth/verification";
import {
  enforceRateLimit,
  resolveRequestClientIp,
} from "@/lib/security/rate-limit";
import { AUTH_ERROR_MESSAGES } from "@/lib/validators/auth";

export const runtime = "nodejs";

const passkeyVerifyBodySchema = z.object({
  next: z.string().max(512).nullable().optional(),
});

/**
 * Validación institucional posterior a `authClient.signIn.passkey()`.
 * Aplica control fail-closed: si la cuenta no está activa, no tiene rol válido
 * o viola políticas de dominio, revoca inmediatamente la sesión recién creada.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const clientIp = resolveRequestClientIp(request);
  const rate = await enforceRateLimit({
    namespace: "auth_passkey_verify",
    clientKey: clientIp,
    limit: 15,
    windowMs: 60_000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        code: "rate_limited",
        message: "Demasiados intentos seguidos. Espera un minuto antes de volver a intentar.",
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
        code: "auth_not_configured",
        message: AUTH_ERROR_MESSAGES.auth_not_configured,
      },
      { status: 503 }
    );
  }

  const session = await getServerAuthSession();
  if (!session) {
    return NextResponse.json(
      {
        ok: false,
        code: "unauthorized",
        message: "No se pudo validar tu sesión biométrica. Intenta nuevamente.",
      },
      { status: 401 }
    );
  }

  let nextPath: string | null = null;
  try {
    const text = await request.text();
    if (text.trim()) {
      const parsed = passkeyVerifyBodySchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        return NextResponse.json(
          {
            ok: false,
            code: "invalid_input",
            message: "Solicitud de verificación inválida.",
          },
          { status: 400 }
        );
      }
      nextPath = parsed.data.next ?? null;
    }
  } catch {
    return NextResponse.json(
      {
        ok: false,
        code: "invalid_input",
        message: "Solicitud de verificación malformada.",
      },
      { status: 400 }
    );
  }

  const verification = await verifyPreEnrolledAccess({
    authUserId: session.authUserId,
    email: session.email,
    loginMethod: "credentials",
    requestedNextPath: nextPath,
  });

  if (!verification.ok) {
    await signOutServerSession();
    return NextResponse.json(
      {
        ok: false,
        code: verification.errorCode,
        message: AUTH_ERROR_MESSAGES[verification.errorCode],
      },
      { status: verification.errorCode === "schema_not_ready" ? 503 : 403 }
    );
  }

  return NextResponse.json({
    ok: true,
    redirectTo: verification.redirectTo,
  });
}
