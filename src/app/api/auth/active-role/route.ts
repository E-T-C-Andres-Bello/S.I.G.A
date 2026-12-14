import { NextResponse } from "next/server";
import { z } from "zod";
import { ACTIVE_ROLE_COOKIE_NAME } from "@/lib/auth/active-role-cookie";
import { resolveDashboardUserContextOrNull } from "@/lib/auth/dashboard-session";
import {
  INSTITUTIONAL_ROLE_CODES,
  ROLE_HOME_ROUTES,
} from "@/lib/auth/verification";

const switchRoleSchema = z.object({
  roleCode: z.enum(INSTITUTIONAL_ROLE_CODES),
});

export async function POST(request: Request) {
  const resolved = await resolveDashboardUserContextOrNull();
  if (!resolved.ok) {
    return NextResponse.json(
      { error: "Sesión institucional requerida." },
      { status: resolved.reason === "no_session" ? 401 : 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const parsed = switchRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Rol institucional no válido." },
      { status: 400 }
    );
  }

  const { profile } = resolved;
  const assigned = profile.activeRoles.find(
    (r) => r.code === parsed.data.roleCode
  );

  if (!assigned) {
    return NextResponse.json(
      { error: "No cuentas con ese rol asignado en tu perfil vigente." },
      { status: 403 }
    );
  }

  const redirectTo = ROLE_HOME_ROUTES[assigned.code] ?? "/";
  const response = NextResponse.json(
    {
      ok: true,
      roleCode: assigned.code,
      redirectTo,
    },
    { status: 200 }
  );

  response.cookies.set(ACTIVE_ROLE_COOKIE_NAME, assigned.code, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return response;
}
