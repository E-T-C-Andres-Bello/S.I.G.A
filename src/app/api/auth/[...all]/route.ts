import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse, type NextRequest } from "next/server";
import { getAuth, isAuthConfigured } from "@/lib/auth/server";
import { devError, devWarn } from "@/lib/dev-logger";
import {
  enforceRateLimit,
  resolveRequestClientIp,
} from "@/lib/security/rate-limit";

export const runtime = "nodejs";

const BLOCKED_DIRECT_AUTH_PATHS = new Set([
  "/api/auth/sign-in/email",
  "/api/auth/sign-up/email",
]);

export async function GET(request: NextRequest): Promise<Response> {
  if (!isAuthConfigured()) {
    devWarn("auth:handler", "GET rechazado porque auth no está configurado", {
      pathname: request.nextUrl.pathname,
    });
    return NextResponse.json(
      { ok: false, message: "El servicio de acceso escolar no está disponible temporalmente." },
      { status: 503 }
    );
  }
  try {
    const handler = toNextJsHandler(getAuth());
    const response = await handler.GET(request);
    if (response.status >= 400) {
      devWarn("auth:handler", "GET respondió con error", {
        pathname: request.nextUrl.pathname,
        status: response.status,
      });
    }
    return response;
  } catch (error) {
    devError("auth:handler", "Error no controlado en GET /api/auth/[...all]", error, {
      pathname: request.nextUrl.pathname,
    });
    return NextResponse.json(
      { ok: false, message: "No se pudo procesar la solicitud de autenticación." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  const normalizedPath = request.nextUrl.pathname.replace(/\/+$/, "");
  if (BLOCKED_DIRECT_AUTH_PATHS.has(normalizedPath)) {
    return NextResponse.json(
      { ok: false, message: "Usa el portal institucional de acceso." },
      { status: 403 }
    );
  }

  const clientIp = resolveRequestClientIp(request);
  const rate = await enforceRateLimit({
    namespace: "auth_better_post",
    clientKey: clientIp,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, message: "Demasiadas solicitudes. Espera un momento." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  if (!isAuthConfigured()) {
    devWarn("auth:handler", "POST rechazado porque auth no está configurado", {
      pathname: request.nextUrl.pathname,
    });
    return NextResponse.json(
      { ok: false, message: "El servicio de acceso escolar no está disponible temporalmente." },
      { status: 503 }
    );
  }
  try {
    const handler = toNextJsHandler(getAuth());
    const response = await handler.POST(request);
    if (response.status >= 400) {
      devWarn("auth:handler", "POST respondió con error", {
        pathname: request.nextUrl.pathname,
        status: response.status,
      });
    }
    return response;
  } catch (error) {
    devError("auth:handler", "Error no controlado en POST /api/auth/[...all]", error, {
      pathname: request.nextUrl.pathname,
    });
    return NextResponse.json(
      { ok: false, message: "No se pudo procesar la solicitud de autenticación." },
      { status: 500 }
    );
  }
}
