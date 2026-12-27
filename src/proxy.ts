import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
] as const;

const PROTECTED_DASHBOARD_PREFIXES = [
  "/estudiante",
  "/docente",
  "/control-estudios",
  "/analitica",
  "/pasantias",
  "/aula-virtual",
  "/cartelera",
  "/proyectos",
  "/notificaciones",
];

function isProtectedDashboardRoute(pathname: string): boolean {
  return PROTECTED_DASHBOARD_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

const BASE_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' https: wss:",
].join("; ");

function applySecurityHeaders(
  response: NextResponse,
  isHttps: boolean
): NextResponse {
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(), geolocation=()"
  );
  response.headers.set("Content-Security-Policy", BASE_CSP);
  if (isHttps && process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }
  return response;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";
  const response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  if (isProtectedDashboardRoute(pathname)) {
    // Verificación ligera de cookie Better Auth en Edge; la validación criptográfica
    // y de matrícula/rol se ejecuta en `getAuthenticatedDashboardContext()`.
    const hasSessionCookie = SESSION_COOKIE_NAMES.some((name) =>
      Boolean(request.cookies.get(name)?.value)
    );
    if (!hasSessionCookie) {
      if (process.env.NODE_ENV !== "production") {
        const presentCookieNames = request.cookies.getAll().map((c) => c.name);
        console.warn("[SIGA:DEV][proxy] Redirigiendo ruta protegida sin cookie de sesión", {
          pathname,
          presentCookieNames,
        });
      }
      const redirectUrl = new URL("/", request.url);
      const nextTarget = request.nextUrl.search
        ? `${pathname}${request.nextUrl.search}`
        : pathname;
      redirectUrl.searchParams.set("next", nextTarget);
      return applySecurityHeaders(NextResponse.redirect(redirectUrl), isHttps);
    }
  }

  return applySecurityHeaders(response, isHttps);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_next/webpack-hmr|favicon.ico|images/|fonts/|manifest/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|otf)$).*)",
  ],
};
