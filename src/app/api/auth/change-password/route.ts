import { headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import { getAuth, isAuthConfigured } from "@/lib/auth/server";
import { withServiceDb } from "@/lib/db/neon";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

const changePasswordSchema = z.object({
  currentPassword: z.string().max(128).optional(),
  newPassword: z
    .string()
    .min(8, "La nueva contraseña debe tener al menos 8 caracteres.")
    .max(128, "La contraseña excede la longitud permitida.")
    .regex(/[A-Z]/, "Incluye al menos una letra mayúscula.")
    .regex(/[a-z]/, "Incluye al menos una letra minúscula.")
    .regex(/[0-9]/, "Incluye al menos un número."),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { ok: false, message: "El servicio de autenticación no está disponible ahora." },
      { status: 503 }
    );
  }

  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return NextResponse.json(
      { ok: false, message: "Tu sesión institucional expiró o no se encuentra activa." },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }

  if (resolved.profile.accessTier === "suspended") {
    return NextResponse.json(
      { ok: false, message: "Tu cuenta institucional se encuentra suspendida." },
      { status: 403 }
    );
  }

  const rate = await enforceRateLimit({
    namespace: "auth_change_password",
    clientKey: resolved.profile.internalUserId,
    limit: 5,
    windowMs: 15 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, message: "Demasiados intentos de cambio de contraseña. Intenta más tarde." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Solicitud inválida." },
      { status: 400 }
    );
  }

  const parsed = changePasswordSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "Contraseña inválida." },
      { status: 400 }
    );
  }

  try {
    const auth = getAuth();
    const fullSession = await auth.api.getSession({ headers: await headers() });
    const currentSessionId = fullSession?.session?.id ?? null;
    const ctx = await auth.$context;

    const existingAccount = await withServiceDb(async (client) => {
      const res = await client.query<{ id: string; password: string | null }>(
        `SELECT id, password
           FROM public.auth_account
          WHERE "userId" = $1
            AND "providerId" = 'credential'
          LIMIT 1`,
        [resolved.profile.authUserId]
      );
      return res.rows[0] ?? null;
    });

    if (existingAccount?.password) {
      const providedCurrent = parsed.data.currentPassword ?? "";
      if (!providedCurrent) {
        return NextResponse.json(
          { ok: false, message: "Ingresa tu contraseña actual para confirmar el cambio." },
          { status: 400 }
        );
      }

      const validCurrent = await ctx.password.verify({
        hash: existingAccount.password,
        password: providedCurrent,
      });
      if (!validCurrent) {
        return NextResponse.json(
          { ok: false, message: "La contraseña actual no es correcta." },
          { status: 403 }
        );
      }
    }

    const hashedPassword = await ctx.password.hash(parsed.data.newPassword);

    await withServiceDb(async (client) => {
      if (existingAccount) {
        await client.query(
          `UPDATE public.auth_account
              SET password = $1,
                  "updatedAt" = now()
            WHERE id = $2`,
          [hashedPassword, existingAccount.id]
        );
      } else {
        await client.query(
          `INSERT INTO public.auth_account
             (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
           VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
          [crypto.randomUUID(), resolved.profile.authUserId, hashedPassword]
        );
      }

      // Revocar todas las demás sesiones activas tras cambiar la clave
      if (currentSessionId) {
        await client.query(
          `DELETE FROM public.auth_session
            WHERE "userId" = $1
              AND id <> $2`,
          [resolved.profile.authUserId, currentSessionId]
        );
      }
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        message: "No se pudo actualizar la contraseña en este momento.",
      },
      { status: 500 }
    );
  }
}
