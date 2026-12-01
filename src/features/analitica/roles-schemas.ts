import { z } from "zod";

export const manageUserRoleSchema = z.object({
  targetUserId: z.string().uuid(),
  roleCode: z.string().trim().min(2).max(40),
  grant: z.boolean(),
  mencionId: z.string().uuid().nullable().optional(),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

export interface CatalogRoleItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

export interface StaffUserRoleAssignment {
  userRoleId: string;
  roleCode: string;
  roleName: string;
  mencionId: string | null;
  mencionName: string | null;
  validUntil: string | null;
}

export interface StaffMemberItem {
  userId: string;
  fullName: string;
  cedula: string;
  institutionalEmail: string | null;
  accessTier: string;
  roles: StaffUserRoleAssignment[];
}

export interface ImmutableAuditLogItem {
  id: string;
  targetTable: string;
  action: string;
  actorName: string;
  reason: string | null;
  newValueSummary: string;
  createdAt: string;
}

export interface NeonHealthStatus {
  databaseName: string;
  databaseSizePretty: string;
  activeSchoolYearName: string | null;
  totalAuditLogs: number;
  totalOfficialDocuments: number;
  lockedMomentosCount: number;
}

export interface RolesAuditoriaData {
  canMutateRoles: boolean;
  catalogRoles: CatalogRoleItem[];
  menciones: { id: string; name: string }[];
  staff: StaffMemberItem[];
  auditLogs: ImmutableAuditLogItem[];
  health: NeonHealthStatus;
}

