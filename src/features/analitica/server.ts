import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { ANALYTIC_ROLES, assertAuthorizedRole } from "@/lib/auth/rbac";
import { queryInstitutionalAnalytics } from "@/lib/neon/analytics-client";
import type {
  AnalyticsBiOverview,
  AnalyticsFilterInput,
} from "./schemas";

export type AnalyticsServerResult =
  | { ok: true; data: AnalyticsBiOverview }
  | { ok: false; message: string };

/**
 * Obtiene en servidor el tablero de Analítica Institucional
 * validando sesión institucional verificada y rol autorizado sobre Neon.
 */
export async function getInstitutionalAnalyticsData(
  profile: DashboardUserProfile,
  filters?: AnalyticsFilterInput
): Promise<AnalyticsServerResult> {
  const authCheck = assertAuthorizedRole(profile, ANALYTIC_ROLES, {
    requireVerifiedWorkspace: true,
  });

  if (!authCheck.ok) {
    return authCheck;
  }

  const effectiveFilters: AnalyticsFilterInput = {
    ...filters,
    riskOnly: filters?.riskOnly ?? profile.primaryRole === "orientacion",
    gradeYear:
      profile.primaryRole === "coordinador_pasantias"
        ? 6
        : filters?.gradeYear,
    curriculumComponent:
      profile.primaryRole === "coordinador_formacion_general"
        ? "formacion_general"
        : profile.primaryRole === "coordinador_formacion_cientifica"
          ? "formacion_cientifica_tecnologica"
          : filters?.curriculumComponent,
  };

  return queryInstitutionalAnalytics(
    { authUserId: profile.authUserId, email: profile.authEmail },
    effectiveFilters
  );
}
