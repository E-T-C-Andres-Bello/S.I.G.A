"use server";

import { revalidatePath } from "next/cache";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import { callNeonRpcScalar, withUserDb } from "@/lib/db/neon";
import { manageUserRoleSchema } from "./roles-schemas";

export type RoleActionResult = { ok: true } | { ok: false; message: string };

export async function manageUserRoleAction(
  input: unknown
): Promise<RoleActionResult> {
  const profile = await getAuthenticatedDashboardContext();
  const auth = assertAuthorizedRole(profile, ["direccion"], {
    requireVerifiedWorkspace: true,
  });
  if (!auth.ok) {
    return {
      ok: false,
      message: "Solo Dirección puede asignar o revocar roles institucionales.",
    };
  }

  const parsed = manageUserRoleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Datos de rol inválidos." };
  }

  try {
    await withUserDb(
      { authUserId: profile.authUserId, email: profile.authEmail },
      (client) =>
        callNeonRpcScalar(client, "siga_gestionar_user_role", {
          p_target_user_id: parsed.data.targetUserId,
          p_role_code: parsed.data.roleCode,
          p_grant: parsed.data.grant,
          p_mencion_id: parsed.data.mencionId ?? null,
          p_valid_until: parsed.data.validUntil ?? null,
        })
    );
    revalidatePath("/analitica/roles");
    return { ok: true };
  } catch (err) {
    const msg =
      err && typeof err === "object" && "message" in err
        ? String((err as { message?: string }).message ?? "")
        : "";
    if (msg.includes("último rol Dirección")) {
      return {
        ok: false,
        message: "No puede revocarse el último rol de Dirección activo.",
      };
    }
    return {
      ok: false,
      message: "No fue posible actualizar el rol del usuario.",
    };
  }
}

