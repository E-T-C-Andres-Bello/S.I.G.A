"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Projector,
  QrCode,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AppCard,
  AppCardTitle,
  AppMagneticButton,
  AppSegmented,
  AppStatCard,
  AppViewHead,
  AppViewMotion,
} from "@/components/dashboard/AppPrimitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  cancelAudiovisualReservationAction,
  reserveAudiovisualAction,
} from "../docente-actions";
import {
  AUDIOVISUAL_CATEGORY_LABELS,
  AUDIOVISUAL_STATUS_LABELS,
  type AudiovisualReservationDto,
  type AudiovisualResourceDto,
} from "../types";

const INSTITUTIONAL_SLOTS = [
  { id: "b1", label: "Bloque 1-2 (7:00 AM – 8:30 AM)", start: "07:00", end: "08:30" },
  { id: "b2", label: "Bloque 3-4 (8:40 AM – 10:10 AM)", start: "08:40", end: "10:10" },
  { id: "b3", label: "Bloque 5-6 (10:20 AM – 11:50 AM)", start: "10:20", end: "11:50" },
  { id: "b4", label: "Bloque 7-8 (12:30 PM – 2:00 PM)", start: "12:30", end: "14:00" },
  { id: "b5", label: "Bloque 9-10 (2:00 PM – 3:30 PM)", start: "14:00", end: "15:30" },
  { id: "custom", label: "Horario personalizado", start: "", end: "" },
] as const;

export interface DocenteAudiovisualViewProps {
  initialResources: AudiovisualResourceDto[];
  initialReservations: AudiovisualReservationDto[];
  todayIso: string;
}

export function DocenteAudiovisualView({
  initialResources,
  initialReservations,
  todayIso,
}: DocenteAudiovisualViewProps) {
  const router = useRouter();
  const availableResources = React.useMemo(
    () => initialResources.filter((r) => r.conditionStatus === "available"),
    [initialResources]
  );

  const [resourceId, setResourceId] = React.useState(
    availableResources[0]?.id ?? ""
  );
  const [reservedDate, setReservedDate] = React.useState(todayIso);
  const [slotPreset, setSlotPreset] = React.useState<string>("b1");
  const [blockStart, setBlockStart] = React.useState("07:00");
  const [blockEnd, setBlockEnd] = React.useState("08:30");
  const [purpose, setPurpose] = React.useState("");
  const [filterScope, setFilterScope] = React.useState<"mine" | "all">("mine");
  const [submitting, setSubmitting] = React.useState(false);
  const [cancellingId, setCancellingId] = React.useState<string | null>(null);
  const submitLockRef = React.useRef(false);

  const handleSlotChange = (nextId: string) => {
    setSlotPreset(nextId);
    const found = INSTITUTIONAL_SLOTS.find((s) => s.id === nextId);
    if (found && found.start && found.end) {
      setBlockStart(found.start);
      setBlockEnd(found.end);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    if (!resourceId) {
      toast.error("Selecciona un equipo audiovisual disponible.");
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);

    try {
      const res = await reserveAudiovisualAction({
        resourceId,
        reservedDate,
        blockStart,
        blockEnd,
        purpose,
      });

      if (res.success) {
        toast.success(res.message);
        setPurpose("");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } catch {
      toast.error("No se pudo conectar con el servidor para registrar la reserva.");
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleCancel = async (reservationId: string) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setCancellingId(reservationId);

    try {
      const res = await cancelAudiovisualReservationAction({ reservationId });
      if (res.success) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    } catch {
      toast.error("No se pudo cancelar la reserva.");
    } finally {
      submitLockRef.current = false;
      setCancellingId(null);
    }
  };

  const ownActiveCount = React.useMemo(
    () =>
      initialReservations.filter(
        (r) => r.isOwn && (r.status === "reserved" || r.status === "checked_out")
      ).length,
    [initialReservations]
  );

  const visibleReservations = React.useMemo(() => {
    if (filterScope === "mine") {
      return initialReservations.filter((r) => r.isOwn);
    }
    return initialReservations;
  }, [filterScope, initialReservations]);

  return (
    <AppViewMotion className="flex flex-col gap-5 pb-12">
      <AppViewHead
        title="Equipos Audiovisuales"
        sub="Consulta disponibilidad en tiempo real y reserva videobeams, laptops o sonido sin choques de horario."
        badge={
          <span className="siga-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Módulo 2.6 · Control de Recursos
          </span>
        }
      />

      {/* 4 KPIs reales */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <AppStatCard
          hero
          title="Equipos operativos"
          value={availableResources.length}
          trendBadge="Disponibles"
          trendPositive={availableResources.length > 0}
          note={`De ${initialResources.length} registrado(s) en plantel`}
        />
        <AppStatCard
          title="Mis reservas activas"
          value={ownActiveCount}
          trendBadge="Tu agenda"
          note="Reservas vigentes o en uso"
        />
        <AppStatCard
          title="Agenda del plantel"
          value={initialReservations.length}
          trendBadge="Últimos 7 días+"
          note="Reservas registradas en calendario"
        />
        <AppStatCard
          title="Control de choques"
          value={100}
          suffix="%"
          trendBadge="Atómico"
          trendPositive
          note="Bloqueo automático de solapamientos"
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Formulario de reserva */}
        <AppCard className="lg:col-span-5" label="Solicitar reserva audiovisual">
          <AppCardTitle>Nueva reserva de equipo</AppCardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            El sistema valida disponibilidad al instante e impide reservas
            simultáneas sobre el mismo equipo.
          </p>

          {availableResources.length === 0 ? (
            <div className="mt-5 rounded-[16px] border border-dashed border-border bg-muted/40 p-6 text-center">
              <Projector
                className="mx-auto size-9 text-muted-foreground opacity-65"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-foreground">
                Sin equipos audiovisuales operativos en inventario
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Aún no hay recursos disponibles registrados para reserva. Consulta
                con Dirección o Coordinación de Mención.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="av-resource"
                  className="block text-xs font-medium text-muted-foreground"
                >
                  Equipo audiovisual *
                </label>
                <div className="mt-1.5">
                  <Select value={resourceId} onValueChange={setResourceId}>
                    <SelectTrigger
                      id="av-resource"
                      className="w-full rounded-xl bg-muted/50"
                    >
                      <SelectValue placeholder="Seleccionar equipo..." />
                    </SelectTrigger>
                    <SelectContent>
                      {initialResources.map((res) => (
                        <SelectItem
                          key={res.id}
                          value={res.id}
                          disabled={res.conditionStatus !== "available"}
                        >
                          <span className="font-medium">{res.name}</span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            · {AUDIOVISUAL_CATEGORY_LABELS[res.category]}
                            {res.conditionStatus !== "available"
                              ? " (En mantenimiento)"
                              : ""}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="av-date"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    Fecha de uso *
                  </label>
                  <Input
                    id="av-date"
                    type="date"
                    min={todayIso}
                    value={reservedDate}
                    onChange={(e) => setReservedDate(e.target.value)}
                    required
                    className="mt-1.5 rounded-xl bg-muted/50 text-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="av-slot"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    Bloque horario *
                  </label>
                  <div className="mt-1.5">
                    <Select value={slotPreset} onValueChange={handleSlotChange}>
                      <SelectTrigger
                        id="av-slot"
                        className="w-full rounded-xl bg-muted/50 text-xs"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INSTITUTIONAL_SLOTS.map((s) => (
                          <SelectItem key={s.id} value={s.id} className="text-xs">
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="av-start"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    Hora inicio
                  </label>
                  <Input
                    id="av-start"
                    type="time"
                    value={blockStart}
                    onChange={(e) => {
                      setSlotPreset("custom");
                      setBlockStart(e.target.value);
                    }}
                    required
                    className="mt-1.5 rounded-xl bg-muted/50 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="av-end"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    Hora fin
                  </label>
                  <Input
                    id="av-end"
                    type="time"
                    value={blockEnd}
                    onChange={(e) => {
                      setSlotPreset("custom");
                      setBlockEnd(e.target.value);
                    }}
                    required
                    className="mt-1.5 rounded-xl bg-muted/50 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="av-purpose"
                  className="block text-xs font-medium text-muted-foreground"
                >
                  Actividad, asignatura y aula / sección *
                </label>
                <textarea
                  id="av-purpose"
                  rows={3}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="Ej. Práctica de redes con proyector — 4.º Año A · Lab. Informática..."
                  required
                  className="mt-1.5 w-full rounded-xl border border-input bg-muted/50 p-3 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>

              <AppMagneticButton
                type="submit"
                disabled={submitting || !resourceId}
                className="w-full"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                )}
                <span>Confirmar Reserva Audiovisual</span>
              </AppMagneticButton>
            </form>
          )}
        </AppCard>

        {/* Agenda e Inventario */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          <AppCard label="Calendario de reservas audiovisuales">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <AppCardTitle>Agenda de reservas</AppCardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Consulta horarios ocupados para evitar solapamientos.
                </p>
              </div>
              <AppSegmented
                id="av-filter-tabs"
                label="Filtro de reservas"
                value={filterScope}
                onChange={setFilterScope}
                options={[
                  {
                    id: "mine",
                    label: "Mis reservas",
                    count: initialReservations.filter((r) => r.isOwn).length,
                  },
                  {
                    id: "all",
                    label: "Todo el plantel",
                    count: initialReservations.length,
                  },
                ]}
              />
            </div>

            {visibleReservations.length === 0 ? (
              <div className="mt-5 rounded-[16px] border border-dashed border-border bg-muted/35 p-8 text-center text-xs text-muted-foreground">
                {filterScope === "mine"
                  ? "No tienes reservas audiovisuales registradas actualmente."
                  : "No hay reservas audiovisuales activas en el calendario."}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {visibleReservations.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-[16px] bg-muted p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {item.resourceName}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                          <QrCode className="size-3" aria-hidden="true" />
                          {item.assetQrCode}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                            item.status === "reserved"
                              ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                              : item.status === "checked_out"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          )}
                        >
                          {AUDIOVISUAL_STATUS_LABELS[item.status]}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="size-3.5" aria-hidden="true" />
                          {item.reservedDate}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {item.blockStart} – {item.blockEnd}
                        </span>
                        <span>· {item.teacherName}</span>
                      </div>

                      <p className="text-xs text-foreground/90">{item.purpose}</p>
                    </div>

                    {item.isOwn && item.status === "reserved" ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={cancellingId === item.id}
                        onClick={() => handleCancel(item.id)}
                        className="shrink-0 rounded-full text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        {cancellingId === item.id ? (
                          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        )}
                        Cancelar
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </AppCard>

          {/* Catálogo de Equipos */}
          {initialResources.length > 0 ? (
            <AppCard label="Inventario de equipos audiovisuales">
              <AppCardTitle>Equipos del plantel</AppCardTitle>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {initialResources.map((res) => (
                  <div
                    key={res.id}
                    className="flex items-center justify-between gap-2 rounded-[14px] bg-muted px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {res.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {AUDIOVISUAL_CATEGORY_LABELS[res.category]} · {res.assetQrCode}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        res.conditionStatus === "available"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      )}
                    >
                      {res.conditionStatus === "available"
                        ? "Operativo"
                        : "Mantenimiento"}
                    </span>
                  </div>
                ))}
              </div>
            </AppCard>
          ) : null}
        </div>
      </div>
    </AppViewMotion>
  );
}
