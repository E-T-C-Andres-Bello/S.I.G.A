import assert from "node:assert/strict";
import test from "node:test";
import type { ErrorEvent } from "@sentry/nextjs";
import { NextRequest } from "next/server";
import {
  redactSigaPii,
  redactSigaPiiForLlm,
  scrubSentryEvent,
} from "../../analytics/sentry-scrub";
import { canRoleAccessDashboardPath } from "../../auth/rbac";
import { resolveSafePostLoginRedirect } from "../../auth/verification";
import {
  loginCredentialsSchema,
  sanitizeInternalNextPath,
} from "../../validators/auth";
import {
  isAllowedInstitutionalStorageUrl,
  studentAvatarUrlSchema,
} from "../../validators/student-portal";
import { resolveRequestClientIp } from "../rate-limit";

test("sanitizeInternalNextPath bloquea open redirects y caracteres de control", () => {
  assert.equal(sanitizeInternalNextPath("/estudiante/tramites?tab=1"), "/estudiante/tramites?tab=1");
  assert.equal(sanitizeInternalNextPath("//evil.com/phish"), null);
  assert.equal(sanitizeInternalNextPath("/\\evil.com/phish"), null);
  assert.equal(sanitizeInternalNextPath("https://evil.com/phish"), null);
  assert.equal(sanitizeInternalNextPath("/%5cevil.com"), "/%5cevil.com"); // same-origin path
  assert.equal(sanitizeInternalNextPath("/estudiante\r\nSet-Cookie: a=1"), null);
  assert.equal(sanitizeInternalNextPath(""), null);
  assert.equal(sanitizeInternalNextPath(null), null);
});

test("resolveRequestClientIp prioriza cabeceras de proxy confiables y usa la última IP de XFF", () => {
  const mkReq = (headers: Record<string, string>) =>
    new NextRequest("https://siga.local/api/test", { headers });

  assert.equal(
    resolveRequestClientIp(
      mkReq({
        "cf-connecting-ip": "198.51.100.10",
        "x-forwarded-for": "1.2.3.4, 203.0.113.5",
      })
    ),
    "198.51.100.10"
  );

  assert.equal(
    resolveRequestClientIp(
      mkReq({
        "x-vercel-forwarded-for": "198.51.100.22",
        "x-forwarded-for": "1.2.3.4, 203.0.113.5",
      })
    ),
    "198.51.100.22"
  );

  assert.equal(
    resolveRequestClientIp(
      mkReq({
        "x-forwarded-for": "1.1.1.1, 203.0.113.77",
      })
    ),
    "203.0.113.77"
  );
});

test("sentry-scrub redacta cédulas con puntos, LLM PII completo, URLs, tags y contexts", () => {
  assert.equal(redactSigaPii("Estudiante V-28.456.789"), "Estudiante V-***6789");
  assert.equal(
    redactSigaPiiForLlm("V-28.456.789 y correo alumno@etcandresbello.org"),
    "[CEDULA_PROTEGIDA] y correo [CORREO_PROTEGIDO]"
  );

  const scrubbed = scrubSentryEvent({
    type: undefined,
    message: "Fallo para V-28.456.789",
    request: {
      url: "https://siga.local/verificar?email=test@example.com",
      headers: {
        "x-goog-api-key": "AIzaSySecret",
        "user-agent": "SIGA-Test",
      },
    },
    tags: {
      email: "alumno@etcandresbello.org",
    },
    contexts: {
      student: {
        firstName: "Ana",
        recoveryEmail: "personal@gmail.com",
        paymentReference: "12345678",
      },
    },
  } as ErrorEvent);

  assert.equal(scrubbed.message, "Fallo para V-***6789");
  assert.equal(
    scrubbed.request?.url,
    "https://siga.local/verificar?email=[REDACTED_EMAIL]"
  );
  assert.equal(scrubbed.request?.headers?.["x-goog-api-key"], "[REDACTED]");
  assert.equal((scrubbed.tags as Record<string, unknown>)?.email, "[REDACTED]");
  const studentCtx = scrubbed.contexts?.student as Record<string, unknown>;
  assert.equal(studentCtx.firstName, "[REDACTED]");
  assert.equal(studentCtx.recoveryEmail, "[REDACTED]");
  assert.equal(studentCtx.paymentReference, "[REDACTED]");
});

test("studentAvatarUrlSchema restringe el host al almacenamiento institucional", () => {
  assert.equal(
    isAllowedInstitutionalStorageUrl(
      "https://storage.us-east-2.neon.tech/student-avatars/550e8400-e29b-41d4-a716-446655440000/avatar.webp"
    ),
    true
  );
  assert.equal(
    studentAvatarUrlSchema.safeParse(
      "https://evil.example.com/student-avatars/550e8400-e29b-41d4-a716-446655440000/avatar.webp"
    ).success,
    false
  );
  assert.equal(
    studentAvatarUrlSchema.safeParse(
      "https://storage.us-east-2.neon.tech/student-avatars/550e8400-e29b-41d4-a716-446655440000/avatar.webp?v=1795200000000"
    ).success,
    true
  );
});

test("canRoleAccessDashboardPath es fail-closed en rutas desconocidas", () => {
  assert.equal(canRoleAccessDashboardPath("estudiante", "/ruta-inexistente"), false);
  assert.equal(canRoleAccessDashboardPath("direccion", "/ruta-inexistente"), false);
  assert.equal(canRoleAccessDashboardPath("estudiante", "/notificaciones"), true);
  assert.equal(canRoleAccessDashboardPath("estudiante", "/representante"), false);
  assert.equal(canRoleAccessDashboardPath("orientacion", "/representante"), false);
  assert.equal(canRoleAccessDashboardPath("docente", "/proyectos"), true);
  assert.equal(canRoleAccessDashboardPath("orientacion", "/proyectos"), false);
});

test("loginCredentialsSchema acepta el parámetro opcional next", () => {
  const withoutNext = loginCredentialsSchema.safeParse({
    identifier: "V-12345678",
    password: "password123",
  });
  assert.equal(withoutNext.success, true);

  const withNext = loginCredentialsSchema.safeParse({
    identifier: "docente@etcandresbello.org",
    password: "password123",
    next: "/docente/notas?momento=2",
  });
  assert.equal(withNext.success, true);
  if (withNext.success) {
    assert.equal(withNext.data.next, "/docente/notas?momento=2");
  }

  const withNullNext = loginCredentialsSchema.safeParse({
    identifier: "V12345678",
    password: "password123",
    next: null,
  });
  assert.equal(withNullNext.success, true);
});

test("resolveSafePostLoginRedirect bloquea bucles, rutas no autorizadas y restringe provisional_cedula", () => {
  assert.equal(
    resolveSafePostLoginRedirect({
      requestedNextPath: "/docente/notas?momento=2",
      primaryRole: "docente",
      accessTier: "verified_workspace",
    }),
    "/docente/notas?momento=2"
  );

  // Evita bucles hacia portada, login o endpoints API
  for (const loopTarget of ["/", "/login", "/login?next=/docente", "/api/auth/login"]) {
    assert.equal(
      resolveSafePostLoginRedirect({
        requestedNextPath: loopTarget,
        primaryRole: "docente",
        accessTier: "verified_workspace",
      }),
      "/docente"
    );
  }

  // Bloquea rutas fuera del RBAC del rol
  assert.equal(
    resolveSafePostLoginRedirect({
      requestedNextPath: "/control-estudios/gestion",
      primaryRole: "estudiante",
      accessTier: "verified_workspace",
    }),
    "/estudiante"
  );

  // Restringe cuentas provisional_cedula
  assert.equal(
    resolveSafePostLoginRedirect({
      requestedNextPath: "/estudiante/perfil",
      primaryRole: "estudiante",
      accessTier: "provisional_cedula",
    }),
    "/estudiante/perfil"
  );
  assert.equal(
    resolveSafePostLoginRedirect({
      requestedNextPath: "/estudiante/cartelera?cat=evento",
      primaryRole: "estudiante",
      accessTier: "provisional_cedula",
    }),
    "/estudiante/cartelera?cat=evento"
  );
  assert.equal(
    resolveSafePostLoginRedirect({
      requestedNextPath: "/estudiante/tramites",
      primaryRole: "estudiante",
      accessTier: "provisional_cedula",
    }),
    "/estudiante"
  );
});
