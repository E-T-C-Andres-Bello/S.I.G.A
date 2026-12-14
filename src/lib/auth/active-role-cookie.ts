import { cookies } from "next/headers";
import { resolveEffectiveActiveRole } from "./roles-catalog";

export const ACTIVE_ROLE_COOKIE_NAME = "siga_active_role";

export { resolveEffectiveActiveRole };

/**
 * Lee la preferencia de vista activa desde cookie HttpOnly de forma segura.
 * Nunca falla si es invocada fuera de contexto de request.
 */
export async function readActiveRoleCookie(): Promise<string | null> {
  try {
    const store = await cookies();
    return store.get(ACTIVE_ROLE_COOKIE_NAME)?.value?.trim() || null;
  } catch {
    return null;
  }
}
