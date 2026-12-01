import type { PoolClient, QueryResultRow } from "pg";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { assertAuthorizedRole } from "@/lib/auth/rbac";
import { getCachedAcademicCatalog } from "@/lib/db/catalog-cache";
import { isNeonDatabaseConfigured, withUserDb } from "@/lib/db/neon";
import type {
  CatalogRoleItem,
  ImmutableAuditLogItem,
  NeonHealthStatus,
  RolesAuditoriaData,
  StaffMemberItem,
} from "./roles-schemas";

async function queryRows<T extends QueryResultRow>(
  client: PoolClient,
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const res = await client.query<T>(sql, params);
  return res.rows;
}

export async function getRolesAndAuditData(
  profile: DashboardUserProfile
): Promise<
  | { ok: true; data: RolesAuditoriaData }
  | { ok: false; message: string }
> {
  const auth = assertAuthorizedRole(
    profile,
    ["direccion", "control_estudios"],
    { requireVerifiedWorkspace: true }
  );
  if (!auth.ok) return auth;

  if (!isNeonDatabaseConfigured()) {
    return { ok: false, message: "Servicio de datos no disponible." };
  }

  const catalog = await getCachedAcademicCatalog();
  const menciones = catalog.menciones.map((m) => ({ id: m.id, name: m.name }));

  return withUserDb(
    { authUserId: profile.authUserId, email: profile.authEmail },
    async (client) => {
      const [rolesRaw, staffRaw, userRolesRaw, auditRaw, healthRaw] =
        await Promise.all([
          queryRows<{
            id: string;
            code: string;
            name: string;
            description: string | null;
          }>(
            client,
            `SELECT id, code, name, description
               FROM public.roles
              WHERE is_active = true
              ORDER BY name ASC`
          ),
          queryRows<{
            id: string;
            full_name: string;
            cedula: string;
            institutional_email: string | null;
            access_tier: string;
          }>(
            client,
            `SELECT u.id,
                    u.first_name || ' ' || u.last_name AS full_name,
                    u.cedula, u.institutional_email, u.access_tier
               FROM public.users u
              WHERE u.deleted_at IS NULL
                AND u.is_active = true
                AND u.access_tier = 'verified_workspace'
                AND (
                  u.institutional_email ILIKE '%@etcandresbello.org'
                  OR EXISTS (
                    SELECT 1 FROM public.user_roles ur
                    JOIN public.roles r ON r.id = ur.role_id
                    WHERE ur.user_id = u.id
                      AND ur.is_active = true
                      AND r.code <> 'estudiante'
                  )
                )
              ORDER BY full_name ASC
              LIMIT 150`
          ),
          queryRows<{
            id: string;
            user_id: string;
            role_code: string;
            role_name: string;
            mencion_id: string | null;
            mencion_name: string | null;
            valid_until: string | null;
          }>(
            client,
            `SELECT ur.id, ur.user_id, r.code AS role_code, r.name AS role_name,
                    ur.mencion_id, m.name AS mencion_name, ur.valid_until
               FROM public.user_roles ur
               JOIN public.roles r ON r.id = ur.role_id
               LEFT JOIN public.menciones m ON m.id = ur.mencion_id
              WHERE ur.is_active = true
              ORDER BY r.name ASC`
          ),
          queryRows<{
            id: string;
            target_table: string;
            action: string;
            actor_name: string;
            reason: string | null;
            new_value: Record<string, unknown> | null;
            created_at: string;
          }>(
            client,
            `SELECT gal.id, gal.target_table, gal.action,
                    u.first_name || ' ' || u.last_name AS actor_name,
                    gal.reason, gal.new_value, gal.created_at
               FROM public.grade_audit_logs gal
               JOIN public.users u ON u.id = gal.actor_user_id
              ORDER BY gal.created_at DESC
              LIMIT 60`
          ),
          queryRows<{
            db_name: string;
            db_size: string;
            active_school_year_name: string | null;
            total_audit_logs: number;
            total_docs: number;
            locked_momentos: number;
          }>(
            client,
            `SELECT current_database() AS db_name,
                    pg_size_pretty(pg_database_size(current_database())) AS db_size,
                    (SELECT name FROM public.school_years ORDER BY is_current DESC, start_date DESC LIMIT 1) AS active_school_year_name,
                    (SELECT COUNT(*)::int FROM public.grade_audit_logs) AS total_audit_logs,
                    (SELECT COUNT(*)::int FROM public.official_documents WHERE status = 'valid') AS total_docs,
                    (SELECT COUNT(*)::int FROM public.momentos WHERE status IN ('locked', 'closed')) AS locked_momentos`
          ),
        ]);

      const rolesByUser = new Map<string, StaffMemberItem["roles"]>();
      for (const ur of userRolesRaw) {
        if (!rolesByUser.has(ur.user_id)) {
          rolesByUser.set(ur.user_id, []);
        }
        rolesByUser.get(ur.user_id)!.push({
          userRoleId: ur.id,
          roleCode: ur.role_code,
          roleName: ur.role_name,
          mencionId: ur.mencion_id,
          mencionName: ur.mencion_name,
          validUntil: ur.valid_until,
        });
      }

      const staff: StaffMemberItem[] = staffRaw.map((u) => ({
        userId: u.id,
        fullName: u.full_name,
        cedula: u.cedula,
        institutionalEmail: u.institutional_email,
        accessTier: u.access_tier,
        roles: rolesByUser.get(u.id) ?? [],
      }));

      const auditLogs: ImmutableAuditLogItem[] = auditRaw.map((a) => ({
        id: a.id,
        targetTable: a.target_table,
        action: a.action,
        actorName: a.actor_name,
        reason: a.reason,
        newValueSummary: a.new_value ? JSON.stringify(a.new_value) : "{}",
        createdAt: a.created_at,
      }));

      const h = healthRaw[0];
      const health: NeonHealthStatus = {
        databaseName: h?.db_name ?? "neondb",
        databaseSizePretty: h?.db_size ?? "—",
        activeSchoolYearName: h?.active_school_year_name ?? null,
        totalAuditLogs: Number(h?.total_audit_logs ?? 0),
        totalOfficialDocuments: Number(h?.total_docs ?? 0),
        lockedMomentosCount: Number(h?.locked_momentos ?? 0),
      };

      return {
        ok: true as const,
        data: {
          canMutateRoles: profile.primaryRole === "direccion",
          catalogRoles: rolesRaw as CatalogRoleItem[],
          menciones,
          staff,
          auditLogs,
          health,
        },
      };
    }
  );
}

