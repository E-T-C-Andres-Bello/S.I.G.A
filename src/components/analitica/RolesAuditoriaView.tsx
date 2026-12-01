"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Database,
  History,
  KeyRound,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  UserCog,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { manageUserRoleAction } from "@/features/analitica/roles-actions";
import type {
  RolesAuditoriaData,
  StaffMemberItem,
} from "@/features/analitica/roles-schemas";

type RolesTab = "roles" | "auditoria" | "respaldo";

const AUDIT_ACTION_LABELS: Record<string, string> = {
  role_change: "Cambio de rol",
  reopen_moment: "Reapertura de momento",
  lock_moment: "Bloqueo de momento",
  update: "Corrección de nota",
  insert: "Registro de nota",
  equivalence: "Equivalencia",
};

export function RolesAuditoriaView({ data }: { data: RolesAuditoriaData }) {
  const router = useRouter();
  const [tab, setTab] = React.useState<RolesTab>("roles");
  const [search, setSearch] = React.useState("");
  const [actionFilter, setActionFilter] = React.useState<string>("all");
  const [busy, setBusy] = React.useState(false);

  // Modal Asignar Rol
  const [assignTarget, setAssignTarget] =
    React.useState<StaffMemberItem | null>(null);
  const [selectedRoleCode, setSelectedRoleCode] = React.useState("docente");
  const [selectedMencionId, setSelectedMencionId] = React.useState(
    data.menciones[0]?.id ?? ""
  );
  const [validUntil, setValidUntil] = React.useState("");

  const totalAssignedRoles = React.useMemo(
    () => data.staff.reduce((acc, s) => acc + s.roles.length, 0),
    [data.staff]
  );

  const handleGrantRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || busy) return;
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
      setBusy(false);
    }
  };

  const handleRevokeRole = async (
    targetUserId: string,
    roleCode: string,
    mencionId: string | null
  ) => {
    if (busy) return;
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
      setBusy(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredStaff = React.useMemo(() => {
    if (!q) return data.staff;
    return data.staff.filter((s) =>
      `${s.fullName} ${s.cedula} ${s.institutionalEmail ?? ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [data.staff, q]);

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
    <div className="flex flex-col gap-5 pb-10">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Roles, Auditoría y Respaldo
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Administración multi-rol del personal institucional, bitácora
            inmutable de cambios e integridad de datos.
          </p>
        </div>

        {!data.canMutateRoles && (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
            <KeyRound className="size-3.5" />
            <span>Modo lectura · Solo Dirección modifica roles</span>
          </span>
        )}
      </header>

      {/* 4 Tarjetas KPI limpias */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Card className="border-border/60 shadow-xs">
          <CardContent className="flex items-start justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Personal verificado
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {data.staff.length}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Cuentas institucionales
              </p>
            </div>
            <UserCog className="size-4 text-primary" />
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-xs">
          <CardContent className="flex items-start justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Roles activos
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {totalAssignedRoles}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Asignaciones vigentes
              </p>
            </div>
            <ShieldCheck className="size-4 text-emerald-500" />
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-xs">
          <CardContent className="flex items-start justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Bitácora inmutable
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {data.health.totalAuditLogs}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Eventos protegidos
              </p>
            </div>
            <History className="size-4 text-amber-500" />
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-xs">
          <CardContent className="flex items-start justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Base de datos
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {data.health.databaseSizePretty}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {data.health.totalOfficialDocuments} documentos QR válidos
              </p>
            </div>
            <Database className="size-4 text-sky-500" />
          </CardContent>
        </Card>
      </section>

      {/* Pestañas + Buscador */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-muted/80 p-1">
          {(
            [
              {
                key: "roles",
                label: `Gestión Multi-Rol (${data.staff.length})`,
                icon: UserCog,
              },
              {
                key: "auditoria",
                label: `Bitácora Inmutable (${data.auditLogs.length})`,
                icon: History,
              },
              {
                key: "respaldo",
                label: "Respaldo e Integridad",
                icon: Database,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const isActive = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition",
                  isActive
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar personal o evento..."
            className="h-9 rounded-xl pl-8 text-xs"
          />
        </div>
      </div>

      {/* TAB 1: GESTIÓN MULTI-ROL */}
      {tab === "roles" && (
        <Card className="border-border/60 shadow-xs">
          <CardContent className="p-5 sm:p-6">
            <div className="space-y-3">
              {filteredStaff.map((member) => (
                <div
                  key={member.userId}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border/60 bg-muted/30 p-4 lg:flex-row lg:items-center"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {member.fullName}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {member.cedula} ·{" "}
                      {member.institutionalEmail ?? "Sin correo institucional"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {member.roles.map((r) => (
                      <span
                        key={r.userRoleId}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background px-3 py-1 text-xs font-medium text-foreground"
                      >
                        <span>
                          {r.roleName}
                          {r.mencionName ? ` · ${r.mencionName}` : ""}
                          {r.validUntil ? ` (hasta ${r.validUntil})` : ""}
                        </span>
                        {data.canMutateRoles && (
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
                            aria-label={`Revocar ${r.roleName}`}
                            className="rounded-full p-0.5 text-muted-foreground hover:bg-rose-500/15 hover:text-rose-600"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </span>
                    ))}

                    {data.canMutateRoles && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setAssignTarget(member);
                          setSelectedRoleCode("docente");
                        }}
                        className="h-7 rounded-full text-[11px]"
                      >
                        <Plus className="size-3" />
                        <span>Asignar rol</span>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 2: BITÁCORA INMUTABLE */}
      {tab === "auditoria" && (
        <Card className="border-border/60 shadow-xs">
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-foreground">
                Registro Histórico Inmutable
              </h2>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs outline-none"
              >
                <option value="all">Todas las acciones</option>
                <option value="role_change">Cambios de rol</option>
                <option value="reopen_moment">Reaperturas de momento</option>
                <option value="lock_moment">Bloqueos de momento</option>
                <option value="update">Correcciones de nota</option>
                <option value="insert">Registros de nota</option>
              </select>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/70 p-8 text-center text-sm text-muted-foreground">
                No hay eventos registrados para este filtro.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-2 rounded-2xl border border-border/60 bg-muted/30 px-4 py-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {log.actorName}
                        </span>
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-semibold text-primary">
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
          </CardContent>
        </Card>
      )}

      {/* TAB 3: RESPALDO E INTEGRIDAD */}
      {tab === "respaldo" && (
        <Card className="border-border/60 shadow-xs">
          <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
            <div className="rounded-2xl border border-border/60 bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">Motor y Base</p>
              <p className="mt-1 text-base font-semibold text-foreground">
                PostgreSQL Serverless · {data.health.databaseName}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Tamaño actual: {data.health.databaseSizePretty}
              </p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">
                Período escolar activo
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {data.health.activeSchoolYearName ?? "Sin período activo"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Respaldo transaccional e integridad verificada
              </p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">
                Momentos bloqueados / cerrados
              </p>
              <p className="mt-1 text-base font-semibold text-foreground">
                {data.health.lockedMomentosCount}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Actas consolidadas bajo resguardo
              </p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground">
                Documentos QR válidos
              </p>
              <p className="mt-1 text-base font-semibold text-foreground">
                {data.health.totalOfficialDocuments}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Constancias, boletines y cartas verificables
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* MODAL ASIGNAR ROL */}
      <Dialog
        open={Boolean(assignTarget)}
        onOpenChange={(open) => !open && setAssignTarget(null)}
      >
        <DialogContent className="max-w-md rounded-3xl border border-border/70 p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">
              Asignar Rol Institucional
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {assignTarget?.fullName} ({assignTarget?.cedula})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGrantRole} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Rol del catálogo
              </label>
              <select
                value={selectedRoleCode}
                onChange={(e) => setSelectedRoleCode(e.target.value)}
                className="h-9 w-full rounded-lg border border-border/70 bg-background px-3 text-xs outline-none"
              >
                {data.catalogRoles
                  .filter((r) => r.code !== "estudiante")
                  .map((r) => (
                    <option key={r.id} value={r.code}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </div>

            {selectedRoleCode === "coordinador_mencion" && (
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Mención asignada
                </label>
                <select
                  value={selectedMencionId}
                  onChange={(e) => setSelectedMencionId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border/70 bg-background px-3 text-xs outline-none"
                >
                  {data.menciones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium">
                Vigencia hasta (opcional)
              </label>
              <Input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignTarget(null)}
                className="rounded-xl text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={busy}
                className="rounded-xl text-xs"
              >
                {busy && <Loader2 className="size-3.5 animate-spin" />}
                <span>Confirmar asignación</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

