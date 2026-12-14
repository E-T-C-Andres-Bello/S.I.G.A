"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Database,
  History,
  KeyRound,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Power,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AppAvatar,
  AppCard,
  AppCardTitle,
  AppChip,
  AppMagneticButton,
  AppSegmented,
  AppStatCard,
  AppViewHead,
  AppViewMotion,
} from "@/components/dashboard/AppPrimitives";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createStaffMemberAction,
  manageUserRoleAction,
  toggleStaffAccountStatusAction,
  updateStaffMemberAction,
} from "@/features/analitica/roles-actions";
import type {
  RolesAuditoriaData,
  StaffMemberItem,
} from "@/features/analitica/roles-schemas";
import {
  formatVenezuelanCedulaDisplay,
  getForeignEmailWarning,
} from "@/lib/validators/auth";

type RolesTab = "roles" | "auditoria" | "respaldo";
type StatusFilter = "all" | "active" | "suspended" | "pending_link";

const AUDIT_ACTION_LABELS: Record<string, string> = {
  role_change: "Cambio de rol",
  reopen_moment: "Reapertura de momento",
  lock_moment: "Bloqueo de momento",
  update: "Corrección de nota",
  insert: "Registro de nota",
  equivalence: "Equivalencia",
};

function isMemberSuspended(member: StaffMemberItem): boolean {
  return !member.isActive || member.accessTier === "suspended";
}

export function RolesAuditoriaView({ data }: { data: RolesAuditoriaData }) {
  const router = useRouter();
  const submitLockRef = React.useRef(false);

  const [tab, setTab] = React.useState<RolesTab>(
    data.canMutateRoles ? "roles" : "auditoria"
  );
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [roleFilter, setRoleFilter] = React.useState<string>("all");
  const [actionFilter, setActionFilter] = React.useState<string>("all");
  const [busy, setBusy] = React.useState(false);

  // Modal Registrar Nuevo Personal
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newFirstName, setNewFirstName] = React.useState("");
  const [newLastName, setNewLastName] = React.useState("");
  const [newCedula, setNewCedula] = React.useState("");
  const [newInstitutionalEmail, setNewInstitutionalEmail] = React.useState("");
  const [newPhone, setNewPhone] = React.useState("");
  const [newRecoveryEmail, setNewRecoveryEmail] = React.useState("");
  const [newRoleCode, setNewRoleCode] = React.useState("docente");
  const [newMencionId, setNewMencionId] = React.useState(
    data.menciones[0]?.id ?? ""
  );
  const [newValidUntil, setNewValidUntil] = React.useState("");

  // Modal Editar Personal
  const [editTarget, setEditTarget] = React.useState<StaffMemberItem | null>(
    null
  );
  const [editFirstName, setEditFirstName] = React.useState("");
  const [editLastName, setEditLastName] = React.useState("");
  const [editCedula, setEditCedula] = React.useState("");
  const [editInstitutionalEmail, setEditInstitutionalEmail] =
    React.useState("");
  const [editPhone, setEditPhone] = React.useState("");
  const [editRecoveryEmail, setEditRecoveryEmail] = React.useState("");

  // Modal Suspender / Reactivar Cuenta
  const [statusTarget, setStatusTarget] =
    React.useState<StaffMemberItem | null>(null);

  // Modal Asignar Rol
  const [assignTarget, setAssignTarget] =
    React.useState<StaffMemberItem | null>(null);
  const [selectedRoleCode, setSelectedRoleCode] = React.useState("docente");
  const [selectedMencionId, setSelectedMencionId] = React.useState(
    data.menciones[0]?.id ?? ""
  );
  const [validUntil, setValidUntil] = React.useState("");

  const nonStudentRoles = React.useMemo(
    () => data.catalogRoles.filter((r) => r.code !== "estudiante"),
    [data.catalogRoles]
  );

  const staffStats = React.useMemo(() => {
    let activeCount = 0;
    let suspendedCount = 0;
    let linkedCount = 0;
    let totalRoles = 0;

    for (const s of data.staff) {
      if (isMemberSuspended(s)) {
        suspendedCount += 1;
      } else {
        activeCount += 1;
      }
      if (s.isAccountLinked) {
        linkedCount += 1;
      }
      totalRoles += s.roles.length;
    }

    return {
      total: data.staff.length,
      activeCount,
      suspendedCount,
      linkedCount,
      pendingLinkCount: Math.max(0, data.staff.length - linkedCount),
      totalRoles,
    };
  }, [data.staff]);

  const createEmailWarning = React.useMemo(
    () => getForeignEmailWarning(newInstitutionalEmail),
    [newInstitutionalEmail]
  );

  const editEmailWarning = React.useMemo(
    () => getForeignEmailWarning(editInstitutionalEmail),
    [editInstitutionalEmail]
  );

  const openCreateModal = () => {
    setNewFirstName("");
    setNewLastName("");
    setNewCedula("");
    setNewInstitutionalEmail("");
    setNewPhone("");
    setNewRecoveryEmail("");
    setNewRoleCode("docente");
    setNewMencionId(data.menciones[0]?.id ?? "");
    setNewValidUntil("");
    setCreateOpen(true);
  };

  const openEditModal = (member: StaffMemberItem) => {
    setEditTarget(member);
    setEditFirstName(member.firstName);
    setEditLastName(member.lastName);
    setEditCedula(formatVenezuelanCedulaDisplay(member.cedula));
    setEditInstitutionalEmail(member.institutionalEmail ?? "");
    setEditPhone(member.phone ?? "");
    setEditRecoveryEmail(member.recoveryEmail ?? "");
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || busy || createEmailWarning) return;
    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await createStaffMemberAction({
        firstName: newFirstName,
        lastName: newLastName,
        cedula: newCedula,
        institutionalEmail: newInstitutionalEmail,
        phone: newPhone || null,
        recoveryEmail: newRecoveryEmail || null,
        initialRoleCode: newRoleCode,
        mencionId:
          newRoleCode === "coordinador_mencion" ? newMencionId || null : null,
        validUntil: newValidUntil || null,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setCreateOpen(false);
      toast.success(
        "Trabajador pre-inscrito correctamente. Al ingresar con Google institucional se vinculará su cuenta."
      );
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleUpdateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || submitLockRef.current || busy || editEmailWarning) {
      return;
    }
    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await updateStaffMemberAction({
        targetUserId: editTarget.userId,
        firstName: editFirstName,
        lastName: editLastName,
        cedula: editCedula,
        institutionalEmail: editInstitutionalEmail,
        phone: editPhone || null,
        recoveryEmail: editRecoveryEmail || null,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setEditTarget(null);
      toast.success("Datos del trabajador actualizados.");
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusTarget || submitLockRef.current || busy) return;
    const currentlySuspended = isMemberSuspended(statusTarget);
    const targetStatus = currentlySuspended ? "active" : "suspended";

    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await toggleStaffAccountStatusAction({
        targetUserId: statusTarget.userId,
        status: targetStatus,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setStatusTarget(null);
      toast.success(
        targetStatus === "active"
          ? "Cuenta reactivada con éxito."
          : "Cuenta suspendida temporalmente."
      );
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleGrantRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || submitLockRef.current || busy) return;
    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await manageUserRoleAction({
        targetUserId: assignTarget.userId,
        roleCode: selectedRoleCode,
        grant: true,
        mencionId:
          selectedRoleCode === "coordinador_mencion"
            ? selectedMencionId || null
            : null,
        validUntil: validUntil || null,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setAssignTarget(null);
      setValidUntil("");
      toast.success("Rol institucional asignado y registrado en bitácora.");
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleRevokeRole = async (
    targetUserId: string,
    roleCode: string,
    mencionId: string | null
  ) => {
    if (submitLockRef.current || busy) return;
    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await manageUserRoleAction({
        targetUserId,
        roleCode,
        grant: false,
        mencionId,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Rol revocado y auditado.");
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredStaff = React.useMemo(() => {
    return data.staff.filter((s) => {
      const suspended = isMemberSuspended(s);
      if (statusFilter === "active" && suspended) return false;
      if (statusFilter === "suspended" && !suspended) return false;
      if (statusFilter === "pending_link" && (suspended || s.isAccountLinked)) {
        return false;
      }
      if (
        roleFilter !== "all" &&
        !s.roles.some((r) => r.roleCode === roleFilter)
      ) {
        return false;
      }
      if (q) {
        const hay = [
          s.fullName,
          s.cedula,
          formatVenezuelanCedulaDisplay(s.cedula),
          s.institutionalEmail ?? "",
          s.phone ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.staff, q, roleFilter, statusFilter]);

  const filteredLogs = React.useMemo(() => {
    return data.auditLogs.filter((l) => {
      if (actionFilter !== "all" && l.action !== actionFilter) return false;
      if (q) {
        const hay = `${l.actorName} ${l.reason ?? ""} ${l.action}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.auditLogs, actionFilter, q]);

  return (
    <div className="flex flex-col gap-5 pb-8">
      <AppViewHead
        id="siga-h-personal"
        title="Personal, Roles y Auditoría"
        sub="Registra personal docente y administrativo, gestiona asignaciones multi-rol y supervisa la bitácora institucional."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-semibold text-[var(--fy-text)] shadow-[var(--fy-shadow)]">
              Directorio del Plantel
            </span>
            {!data.canMutateRoles ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fy-amber-bg)] px-3 py-1 text-xs font-semibold text-[var(--fy-amber)]">
                <KeyRound className="size-3.5" aria-hidden="true" />
                Modo lectura · Solo Dirección modifica personal y roles
              </span>
            ) : null}
          </div>
        }
      >
        {data.canMutateRoles ? (
          <AppMagneticButton variant="primary" onClick={openCreateModal}>
            <UserPlus className="size-[18px]" aria-hidden="true" />
            Registrar personal
          </AppMagneticButton>
        ) : null}
      </AppViewHead>

      {/* Franja de 4 KPIs */}
      <AppViewMotion className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <AppStatCard
          hero
          title="Personal registrado"
          value={staffStats.total}
          trendBadge={`${staffStats.activeCount} activos`}
          trendPositive={staffStats.suspendedCount === 0}
          note={
            staffStats.suspendedCount > 0
              ? `${staffStats.suspendedCount} cuenta(s) suspendida(s)`
              : "Toda la nómina habilitada"
          }
        />

        <AppStatCard
          title="Cuentas vinculadas"
          value={staffStats.linkedCount}
          trendBadge={
            staffStats.pendingLinkCount > 0
              ? `${staffStats.pendingLinkCount} pendiente(s)`
              : "100 % activas"
          }
          trendPositive={staffStats.pendingLinkCount === 0}
          note="Con primer ingreso institucional completado"
        />

        <AppStatCard
          title="Roles asignados"
          value={staffStats.totalRoles}
          trendBadge="Multi-rol"
          trendPositive
          note="Cargos activos en el plantel"
        />

        <AppStatCard
          title="Bitácora inmutable"
          value={data.health.totalAuditLogs}
          trendBadge={`${data.health.totalOfficialDocuments} QR`}
          trendPositive
          note="Eventos protegidos y documentos vigentes"
        />
      </AppViewMotion>

      {/* Navegación por pestañas y buscador */}
      <AppCard label="Navegación del directorio y auditoría">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <AppSegmented
            id="siga-personal-tabs"
            label="Secciones de personal y auditoría"
            value={tab}
            onChange={(val) => setTab(val)}
            options={[
              {
                id: "roles",
                label: "Directorio y Roles",
                icon: UserCog,
                count: data.staff.length,
              },
              {
                id: "auditoria",
                label: "Bitácora Inmutable",
                icon: History,
                count: data.auditLogs.length,
              },
              {
                id: "respaldo",
                label: "Respaldo e Integridad",
                icon: Database,
              },
            ]}
          />

          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, cédula o correo..."
              aria-label="Buscar personal o evento"
              className="h-10 rounded-full bg-muted pl-10 text-xs"
            />
          </div>
        </div>
      </AppCard>

      {/* TAB 1: DIRECTORIO DE PERSONAL Y GESTIÓN MULTI-ROL */}
      {tab === "roles" && (
        <AppCard label="Directorio de personal docente y administrativo">
          <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <AppCardTitle>
                Directorio de Docentes y Administrativos
              </AppCardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Pre-inscribe trabajadores con su correo institucional
                @etcandresbello.org, actualiza sus datos o gestiona sus cargos.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-full sm:w-[190px]">
                <Select
                  value={statusFilter}
                  onValueChange={(v) => setStatusFilter(v as StatusFilter)}
                >
                  <SelectTrigger
                    aria-label="Filtrar por estado de cuenta"
                    className="h-9 rounded-full bg-muted px-3.5 text-xs"
                  >
                    <SelectValue placeholder="Estado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los estados</SelectItem>
                    <SelectItem value="active">Solo activos</SelectItem>
                    <SelectItem value="pending_link">
                      Pendiente 1.er ingreso
                    </SelectItem>
                    <SelectItem value="suspended">Suspendidos</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="w-full sm:w-[210px]">
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger
                    aria-label="Filtrar por rol"
                    className="h-9 rounded-full bg-muted px-3.5 text-xs"
                  >
                    <SelectValue placeholder="Todos los roles" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los roles</SelectItem>
                    {nonStudentRoles.map((r) => (
                      <SelectItem key={r.id} value={r.code}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="mt-4">
            {filteredStaff.length === 0 ? (
              <Empty className="rounded-[16px] bg-muted py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <UserCog aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-base">
                    No se encontró personal con esos filtros
                  </EmptyTitle>
                  <EmptyDescription>
                    Ajusta la búsqueda o registra a un nuevo integrante del
                    plantel desde el botón superior.
                  </EmptyDescription>
                </EmptyHeader>
                {data.canMutateRoles ? (
                  <EmptyContent>
                    <AppChip icon={UserPlus} onClick={openCreateModal}>
                      Registrar personal
                    </AppChip>
                  </EmptyContent>
                ) : null}
              </Empty>
            ) : (
              <div className="flex flex-col gap-3">
                {filteredStaff.map((member) => {
                  const suspended = isMemberSuspended(member);
                  const isSelf = member.userId === data.currentUserId;

                  return (
                    <div
                      key={member.userId}
                      className={cn(
                        "flex flex-col justify-between gap-4 rounded-[16px] bg-muted p-4 transition-colors lg:flex-row lg:items-center",
                        suspended && "opacity-80"
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <AppAvatar name={member.fullName} size={44} />

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground">
                              {member.fullName}
                            </h3>

                            {suspended ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fy-rose-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-rose)]">
                                <ShieldAlert
                                  className="size-3"
                                  aria-hidden="true"
                                />
                                Suspendido
                              </span>
                            ) : member.isAccountLinked ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
                                <UserCheck
                                  className="size-3"
                                  aria-hidden="true"
                                />
                                Activo · Vinculado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fy-amber-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-amber)]">
                                Pendiente 1.er ingreso
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="font-medium tabular-nums text-foreground/80">
                              {formatVenezuelanCedulaDisplay(member.cedula)}
                            </span>
                            <span className="inline-flex items-center gap-1 truncate">
                              <Mail
                                className="size-3 shrink-0"
                                aria-hidden="true"
                              />
                              {member.institutionalEmail ??
                                "Sin correo institucional"}
                            </span>
                            {member.phone ? (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Phone
                                  className="size-3 shrink-0"
                                  aria-hidden="true"
                                />
                                {member.phone}
                              </span>
                            ) : null}
                          </div>

                          {/* Chips de roles activos */}
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            {member.roles.length === 0 ? (
                              <span className="rounded-full bg-card px-2.5 py-1 text-[11px] text-muted-foreground">
                                Sin cargos activos
                              </span>
                            ) : (
                              member.roles.map((r) => (
                                <span
                                  key={r.userRoleId}
                                  className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-medium text-foreground shadow-[var(--fy-shadow)]"
                                >
                                  <span>
                                    {r.roleName}
                                    {r.mencionName
                                      ? ` · ${r.mencionName}`
                                      : ""}
                                    {r.validUntil
                                      ? ` (hasta ${r.validUntil})`
                                      : ""}
                                  </span>
                                  {data.canMutateRoles ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        handleRevokeRole(
                                          member.userId,
                                          r.roleCode,
                                          r.mencionId
                                        )
                                      }
                                      aria-label={`Revocar ${r.roleName} a ${member.fullName}`}
                                      className="siga-focus cursor-pointer rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]"
                                    >
                                      <X
                                        className="size-3"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  ) : null}
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                      </div>

                      {data.canMutateRoles ? (
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <AppChip
                            icon={Plus}
                            onClick={() => {
                              setAssignTarget(member);
                              setSelectedRoleCode("docente");
                              setSelectedMencionId(data.menciones[0]?.id ?? "");
                              setValidUntil("");
                            }}
                          >
                            Asignar rol
                          </AppChip>

                          <AppChip
                            icon={Pencil}
                            onClick={() => openEditModal(member)}
                          >
                            Editar
                          </AppChip>

                          <button
                            type="button"
                            disabled={busy || (isSelf && !suspended)}
                            title={
                              isSelf && !suspended
                                ? "No puedes suspender tu propia cuenta"
                                : suspended
                                  ? "Reactivar acceso institucional"
                                  : "Suspender acceso institucional"
                            }
                            onClick={() => setStatusTarget(member)}
                            className={cn(
                              "siga-focus inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                              suspended
                                ? "bg-[var(--fy-soft)] text-[var(--fy-text)] hover:bg-[var(--fy-700)] hover:text-white"
                                : "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)] hover:opacity-85"
                            )}
                          >
                            <Power className="size-3.5" aria-hidden="true" />
                            <span>{suspended ? "Reactivar" : "Suspender"}</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </AppCard>
      )}

      {/* TAB 2: BITÁCORA INMUTABLE */}
      {tab === "auditoria" && (
        <AppCard label="Registro histórico inmutable">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <AppCardTitle>Registro Histórico Inmutable</AppCardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Trazabilidad protegida de cambios de rol, reaperturas y ajustes
                de calificaciones.
              </p>
            </div>
            <div className="w-full sm:w-[220px]">
              <Select value={actionFilter} onValueChange={setActionFilter}>
                <SelectTrigger className="h-9 rounded-full bg-muted px-3.5 text-xs">
                  <SelectValue placeholder="Todas las acciones" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las acciones</SelectItem>
                  <SelectItem value="role_change">Cambios de rol</SelectItem>
                  <SelectItem value="reopen_moment">
                    Reaperturas de momento
                  </SelectItem>
                  <SelectItem value="lock_moment">
                    Bloqueos de momento
                  </SelectItem>
                  <SelectItem value="update">Correcciones de nota</SelectItem>
                  <SelectItem value="insert">Registros de nota</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mt-4">
            {filteredLogs.length === 0 ? (
              <Empty className="rounded-[16px] bg-muted py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <History aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-base">
                    No hay eventos registrados para este filtro
                  </EmptyTitle>
                  <EmptyDescription>
                    Las operaciones críticas quedarán registradas aquí
                    automáticamente.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="space-y-2.5">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-2 rounded-[14px] bg-muted px-4 py-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {log.actorName}
                        </span>
                        <span className="rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--fy-text)]">
                          {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                        </span>
                      </div>
                      <p className="mt-0.5 text-muted-foreground">
                        {log.reason ?? "Operación auditada en el sistema"}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString("es-VE")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </AppCard>
      )}

      {/* TAB 3: RESPALDO E INTEGRIDAD */}
      {tab === "respaldo" && (
        <AppCard label="Estado de respaldo e integridad institucional">
          <AppCardTitle>Respaldo e Integridad Institucional</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Resumen en vivo del almacenamiento académico, cierres de momento y
            emisión documental del plantel.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="rounded-[16px] bg-muted p-4">
              <p className="text-xs text-muted-foreground">
                Repositorio institucional activo
              </p>
              <p className="mt-1 text-base font-semibold text-foreground">
                Almacenamiento en línea verificado
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Volumen actual: {data.health.databaseSizePretty}
              </p>
            </div>

            <div className="rounded-[16px] bg-muted p-4">
              <p className="text-xs text-muted-foreground">
                Período escolar activo
              </p>
              <p className="mt-1 text-base font-semibold text-foreground">
                {data.health.activeSchoolYearName ?? "Sin período activo"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Respaldo transaccional e integridad verificada
              </p>
            </div>

            <div className="rounded-[16px] bg-muted p-4">
              <p className="text-xs text-muted-foreground">
                Momentos bloqueados / cerrados
              </p>
              <p className="mt-1 text-base font-semibold tabular-nums text-foreground">
                {data.health.lockedMomentosCount}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Actas consolidadas bajo resguardo
              </p>
            </div>

            <div className="rounded-[16px] bg-muted p-4">
              <p className="text-xs text-muted-foreground">
                Documentos QR válidos
              </p>
              <p className="mt-1 text-base font-semibold tabular-nums text-foreground">
                {data.health.totalOfficialDocuments}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Constancias, boletines y cartas verificables
              </p>
            </div>
          </div>
        </AppCard>
      )}

      {/* MODAL 1: REGISTRAR NUEVO PERSONAL */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!busy) setCreateOpen(open);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle>Registrar nuevo personal</DialogTitle>
            <DialogDescription>
              Pre-inscribe a un docente o miembro del equipo directivo /
              administrativo. Podrá iniciar sesión de inmediato al ingresar con
              su cuenta institucional de Google.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateStaff} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="siga-staff-new-first"
                  className="text-xs font-semibold text-foreground"
                >
                  Nombres
                </label>
                <Input
                  id="siga-staff-new-first"
                  value={newFirstName}
                  onChange={(e) => setNewFirstName(e.target.value)}
                  placeholder="Ej. María Fernanda"
                  maxLength={80}
                  disabled={busy}
                  required
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="siga-staff-new-last"
                  className="text-xs font-semibold text-foreground"
                >
                  Apellidos
                </label>
                <Input
                  id="siga-staff-new-last"
                  value={newLastName}
                  onChange={(e) => setNewLastName(e.target.value)}
                  placeholder="Ej. Rodríguez Pérez"
                  maxLength={80}
                  disabled={busy}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="siga-staff-new-cedula"
                  className="text-xs font-semibold text-foreground"
                >
                  Cédula de identidad
                </label>
                <Input
                  id="siga-staff-new-cedula"
                  value={newCedula}
                  onChange={(e) => setNewCedula(e.target.value)}
                  placeholder="V-12345678"
                  maxLength={16}
                  disabled={busy}
                  required
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="siga-staff-new-phone"
                  className="text-xs font-semibold text-foreground"
                >
                  Teléfono (opcional)
                </label>
                <Input
                  id="siga-staff-new-phone"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="0414-0000000"
                  maxLength={30}
                  disabled={busy}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="siga-staff-new-email"
                className="text-xs font-semibold text-foreground"
              >
                Correo institucional (@etcandresbello.org)
              </label>
              <Input
                id="siga-staff-new-email"
                type="email"
                value={newInstitutionalEmail}
                onChange={(e) => setNewInstitutionalEmail(e.target.value)}
                placeholder="nombre.apellido@etcandresbello.org"
                disabled={busy}
                required
              />
              {createEmailWarning ? (
                <p className="text-[11.5px] font-medium text-[var(--fy-rose)]">
                  {createEmailWarning}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="siga-staff-new-recovery"
                className="text-xs font-semibold text-foreground"
              >
                Correo de recuperación personal (opcional)
              </label>
              <Input
                id="siga-staff-new-recovery"
                type="email"
                value={newRecoveryEmail}
                onChange={(e) => setNewRecoveryEmail(e.target.value)}
                placeholder="Solo para avisos o recuperación"
                disabled={busy}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Rol inicial
                </label>
                <Select
                  value={newRoleCode}
                  onValueChange={setNewRoleCode}
                  disabled={busy}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecciona un rol" />
                  </SelectTrigger>
                  <SelectContent>
                    {nonStudentRoles.map((r) => (
                      <SelectItem key={r.id} value={r.code}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="siga-staff-new-until"
                  className="text-xs font-semibold text-foreground"
                >
                  Vigencia hasta (opcional)
                </label>
                <Input
                  id="siga-staff-new-until"
                  type="date"
                  value={newValidUntil}
                  onChange={(e) => setNewValidUntil(e.target.value)}
                  disabled={busy}
                />
              </div>
            </div>

            {newRoleCode === "coordinador_mencion" ? (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Mención técnica asignada
                </label>
                <Select
                  value={newMencionId}
                  onValueChange={setNewMencionId}
                  disabled={busy}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecciona mención" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.menciones.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={busy}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={busy || Boolean(createEmailWarning)}
              >
                {busy ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <ShieldCheck className="mr-1.5 size-4" aria-hidden="true" />
                )}
                Guardar trabajador
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: EDITAR DATOS DEL PERSONAL */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open && !busy) setEditTarget(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Editar datos del trabajador</DialogTitle>
            <DialogDescription>
              Actualiza la ficha institucional de{" "}
              <strong>{editTarget?.fullName}</strong>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpdateStaff} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="siga-staff-edit-first"
                  className="text-xs font-semibold text-foreground"
                >
                  Nombres
                </label>
                <Input
                  id="siga-staff-edit-first"
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                  maxLength={80}
                  disabled={busy}
                  required
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="siga-staff-edit-last"
                  className="text-xs font-semibold text-foreground"
                >
                  Apellidos
                </label>
                <Input
                  id="siga-staff-edit-last"
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  maxLength={80}
                  disabled={busy}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="siga-staff-edit-cedula"
                  className="text-xs font-semibold text-foreground"
                >
                  Cédula
                </label>
                <Input
                  id="siga-staff-edit-cedula"
                  value={editCedula}
                  onChange={(e) => setEditCedula(e.target.value)}
                  maxLength={16}
                  disabled={busy}
                  required
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="siga-staff-edit-phone"
                  className="text-xs font-semibold text-foreground"
                >
                  Teléfono
                </label>
                <Input
                  id="siga-staff-edit-phone"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="0414-0000000"
                  maxLength={30}
                  disabled={busy}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="siga-staff-edit-email"
                className="text-xs font-semibold text-foreground"
              >
                Correo institucional (@etcandresbello.org)
              </label>
              <Input
                id="siga-staff-edit-email"
                type="email"
                value={editInstitutionalEmail}
                onChange={(e) => setEditInstitutionalEmail(e.target.value)}
                disabled={busy}
                required
              />
              {editEmailWarning ? (
                <p className="text-[11.5px] font-medium text-[var(--fy-rose)]">
                  {editEmailWarning}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="siga-staff-edit-recovery"
                className="text-xs font-semibold text-foreground"
              >
                Correo de recuperación (opcional)
              </label>
              <Input
                id="siga-staff-edit-recovery"
                type="email"
                value={editRecoveryEmail}
                onChange={(e) => setEditRecoveryEmail(e.target.value)}
                disabled={busy}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
                disabled={busy}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={busy || Boolean(editEmailWarning)}
              >
                {busy ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : null}
                Guardar cambios
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: CONFIRMAR SUSPENSIÓN / REACTIVACIÓN */}
      <Dialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open && !busy) setStatusTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>
              {statusTarget && isMemberSuspended(statusTarget)
                ? "Reactivar cuenta institucional"
                : "Suspender cuenta institucional"}
            </DialogTitle>
            <DialogDescription>
              {statusTarget
                ? `${statusTarget.fullName} · ${formatVenezuelanCedulaDisplay(statusTarget.cedula)}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {statusTarget ? (
            <div
              className={cn(
                "flex items-start gap-2.5 rounded-xl p-3 text-xs",
                isMemberSuspended(statusTarget)
                  ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                  : "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
              )}
            >
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                {isMemberSuspended(statusTarget)
                  ? "Al reactivar esta ficha, el trabajador recuperará el acceso a los módulos correspondientes a sus roles activos."
                  : "Al suspender esta cuenta, el trabajador perderá el acceso inmediato a S.I.G.A. sin borrar su historial de clases, notas ni bitácora."}
              </p>
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setStatusTarget(null)}
              disabled={busy}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant={
                statusTarget && isMemberSuspended(statusTarget)
                  ? "default"
                  : "destructive"
              }
              onClick={handleConfirmToggleStatus}
              disabled={busy}
            >
              {busy ? (
                <Loader2 className="mr-1.5 size-4 animate-spin" />
              ) : null}
              {statusTarget && isMemberSuspended(statusTarget)
                ? "Sí, reactivar cuenta"
                : "Sí, suspender cuenta"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 4: ASIGNAR ROL */}
      <Dialog
        open={Boolean(assignTarget)}
        onOpenChange={(open) => {
          if (!open && !busy) setAssignTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Asignar rol institucional</DialogTitle>
            <DialogDescription>
              {assignTarget
                ? `${assignTarget.fullName} (${formatVenezuelanCedulaDisplay(assignTarget.cedula)})`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGrantRole} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Rol del catálogo
              </label>
              <Select
                value={selectedRoleCode}
                onValueChange={setSelectedRoleCode}
                disabled={busy}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecciona un rol" />
                </SelectTrigger>
                <SelectContent>
                  {nonStudentRoles.map((r) => (
                    <SelectItem key={r.id} value={r.code}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedRoleCode === "coordinador_mencion" ? (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Mención asignada
                </label>
                <Select
                  value={selectedMencionId}
                  onValueChange={setSelectedMencionId}
                  disabled={busy}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecciona mención" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.menciones.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="space-y-1">
              <label
                htmlFor="siga-role-valid-until"
                className="text-xs font-semibold text-foreground"
              >
                Vigencia hasta (opcional)
              </label>
              <Input
                id="siga-role-valid-until"
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                disabled={busy}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignTarget(null)}
                disabled={busy}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : null}
                Confirmar asignación
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
