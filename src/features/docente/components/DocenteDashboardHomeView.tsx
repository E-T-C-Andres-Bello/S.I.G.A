"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  Projector,
  Sparkles,
} from "lucide-react";
import { cn } from "cn";
import { useAccentTheme } from "@/components/dashboard/AccentThemeContext";
import {
  AppCard,
  AppCardTitle,
  AppMagneticButton,
  AppStatCard,
  AppSwirlCard,
  AppViewHead,
  AppViewMotion,
} from "@/components/dashboard/AppPrimitives";
import { ROLE_LABELS } from "@/components/dashboard/DashboardSidebar";
import type { DocenteHomeDashboardData } from "@/features/docente/types";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";

const WEEKDAY_MON = ["L", "M", "M", "J", "V", "S", "D"];
const WEEKDAY_SUN = ["D", "L", "M", "M", "J", "V", "S"];
const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const FULL_WEEKDAYS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
const DAY_SHORT_BY_NUM: Record<number, string> = {
  1: "Lun",
  2: "Mar",
  3: "Mié",
  4: "Jue",
  5: "Vie",
  6: "Sáb",
  7: "Dom",
};

function buildWeekDays(todayIso: string, weekStart: 0 | 1) {
  const [y, m, d] = todayIso.split("-").map(Number);
  const anchor = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  const jsDay = anchor.getUTCDay();
  const offset = weekStart === 1 ? (jsDay === 0 ? -6 : 1 - jsDay) : -jsDay;
  const letters = weekStart === 1 ? WEEKDAY_MON : WEEKDAY_SUN;

  return Array.from({ length: 7 }, (_, idx) => {
    const dt = new Date(anchor);
    dt.setUTCDate(anchor.getUTCDate() + offset + idx);
    const iso = dt.toISOString().slice(0, 10);
    return {
      iso,
      letter: letters[idx] ?? "",
      dayNumber: dt.getUTCDate(),
      isToday: iso === todayIso,
    };
  });
}

export interface DocenteDashboardHomeViewProps {
  profile: DashboardUserProfile;
  data: DocenteHomeDashboardData;
  todayIso: string;
  greeting: string;
}

export function DocenteDashboardHomeView({
  profile,
  data,
  todayIso,
  greeting,
}: DocenteDashboardHomeViewProps) {
  const { weekStart } = useAccentTheme();
  const [y, m, d] = todayIso.split("-").map(Number);
  const todayDate = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  const todayDayNum = String(todayDate.getUTCDate()).padStart(2, "0");
  const todayJsDay = todayDate.getUTCDay();
  const todayWeekdayNum = todayJsDay === 0 ? 7 : todayJsDay;
  const todayWeekday = FULL_WEEKDAYS[todayJsDay] ?? "";
  const todayMonthName = MONTH_NAMES[todayDate.getUTCMonth()] ?? "";
  const todayMonthYear = `${todayMonthName} ${todayDate.getUTCFullYear()}`;

  const weekStrip = React.useMemo(
    () => buildWeekDays(todayIso, weekStart),
    [todayIso, weekStart]
  );

  const todayBlocks = React.useMemo(
    () => data.scheduleBlocks.filter((b) => b.dayOfWeek === todayWeekdayNum),
    [data.scheduleBlocks, todayWeekdayNum]
  );

  const quickModules = [
    {
      title: "Planificación IA",
      detail: "Planes ponderados al 100 % y propuestas curriculares.",
      href: "/docente/planificacion",
      icon: ClipboardCheck,
      badge: `${data.publishedPlansCount} publicado(s)`,
    },
    {
      title: "Asistencia y Diario",
      detail: "Pase de lista offline, lector QR, diario e inasistencias.",
      href: "/docente/asistencia",
      icon: CalendarCheck2,
      badge: `${data.attendanceSessionsCount} sesión(es)`,
    },
    {
      title: "Calificaciones MPPE",
      detail: "Planilla ponderada 1–20 / A–E, observaciones IA y cierre.",
      href: "/docente/notas",
      icon: FileSpreadsheet,
      badge: data.activeMomento?.name ?? "Planilla",
    },
    {
      title: "Equipos Audiovisuales",
      detail: "Reserva de videobeams, laptops y kits sin choques horarios.",
      href: "/docente/audiovisual",
      icon: Projector,
      badge: `${data.upcomingReservationsCount} activa(s)`,
    },
    {
      title: "Tutoría de Pasantías",
      detail: "Bitácoras semanales, informes y rúbrica de 6.º año.",
      href: "/pasantias/tutor",
      icon: Building2,
      badge: `${data.assignedInternsCount} pasante(s)`,
    },
    {
      title: "Proyectos PEST",
      detail: "Acompañamiento, bitácoras y evaluación socioproductiva.",
      href: "/docente/proyectos",
      icon: FolderKanban,
      badge: "Tutoría",
    },
  ] as const;

  return (
    <div className="flex flex-col gap-5 pb-6">
      <AppViewHead
        id="siga-h-docente"
        title={`${greeting}, ${profile.firstName}`}
        sub={
          <>
            {todayWeekday}, {Number(todayDayNum)} de{" "}
            {todayMonthName.toLowerCase()} · {ROLE_LABELS[profile.primaryRole]} ·{" "}
            {profile.institutionalEmail ??
              formatVenezuelanCedulaDisplay(profile.cedula)}
          </>
        }
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-semibold text-[var(--fy-text)] shadow-[var(--fy-shadow)]">
            <GraduationCap className="size-3.5" aria-hidden="true" />
            <span>
              {data.schoolYearName
                ? `Año Escolar ${data.schoolYearName}`
                : "Portal Docente E.T.C."}
            </span>
          </span>
        }
      >
        <AppMagneticButton variant="primary" href="/docente/notas">
          Cargar Calificaciones
        </AppMagneticButton>
        <AppMagneticButton variant="ghost" href="/docente/asistencia">
          Pase de Asistencia
        </AppMagneticButton>
      </AppViewHead>

      {/* Fila 1 — 4 KPIs reales desde Neon */}
      <AppViewMotion className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <AppStatCard
          hero
          title="Asignaturas activas"
          value={data.assignments.length}
          trendBadge={`${data.totalStudentsCovered} alumno(s)`}
          trendPositive={data.assignments.length > 0}
          note="Secciones bajo tu carga horaria"
          href="/docente/planificacion"
        />
        <AppStatCard
          title="Planes publicados"
          value={data.publishedPlansCount}
          trendBadge={data.activeMomento?.name ?? "Lapso actual"}
          trendPositive={data.publishedPlansCount > 0}
          note={
            data.draftPlansCount > 0
              ? `${data.draftPlansCount} en borrador pendiente`
              : "Ponderación MPPE 100 %"
          }
          href="/docente/planificacion"
        />
        <AppStatCard
          title="Pases de asistencia"
          value={data.attendanceSessionsCount}
          trendBadge={`${data.diaryEntriesCount} en diario`}
          note="Sesiones registradas y sincronizadas"
          href="/docente/asistencia"
        />
        <AppStatCard
          title="Reservas y tutorías"
          value={data.upcomingReservationsCount + data.assignedInternsCount}
          trendBadge={`${data.upcomingReservationsCount} equipo(s)`}
          note={`${data.assignedInternsCount} pasante(s) asignado(s)`}
          href="/docente/audiovisual"
        />
      </AppViewMotion>

      {/* Fila 2 — Accesos rápidos + Calendario y Horario del Día */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AppCard
          className="flex flex-col justify-between lg:col-span-8"
          label="Herramientas docentes habilitadas"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <AppCardTitle>Gestión pedagógica y de aula</AppCardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  Accede a tus módulos operativos, reservas audiovisuales y
                  acompañamiento estudiantil.
                </p>
              </div>
              <span className="rounded-full bg-[var(--fy-soft)] px-3 py-1 text-xs font-semibold text-[var(--fy-text)]">
                {data.activeMomento
                  ? `${data.activeMomento.name} (${
                      data.activeMomento.status === "open"
                        ? "Abierto"
                        : data.activeMomento.status === "scheduled"
                          ? "Programado"
                          : "Cerrado"
                    })`
                  : "Período vigente"}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {quickModules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Link
                    key={mod.href}
                    href={mod.href}
                    className="siga-focus group flex flex-col justify-between rounded-[16px] bg-muted p-4 transition-colors hover:bg-[var(--fy-soft)]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)] shadow-2xs">
                          <Icon className="size-3" aria-hidden="true" />
                          <span>{mod.badge}</span>
                        </span>
                        <ArrowUpRight
                          className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                          aria-hidden="true"
                        />
                      </div>
                      <h3 className="mt-3 text-[15px] font-semibold leading-snug text-foreground">
                        {mod.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {mod.detail}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <AppSwirlCard className="mt-5 flex-row flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80">
                <Sparkles className="size-3.5" aria-hidden="true" />
                <span>Aula Virtual Unificada</span>
              </p>
              <p className="mt-0.5 text-[15px] font-semibold text-white">
                Publica guías, tareas, exámenes online y gestiona tu curso
              </p>
            </div>
            <Link
              href="/aula-virtual?seccion=courses"
              className="siga-focus inline-flex items-center gap-1.5 rounded-full bg-white/18 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/28"
            >
              <span>Abrir Aula Virtual</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </AppSwirlCard>
        </AppCard>

        <AppCard
          className="flex flex-col justify-between lg:col-span-4"
          label="Calendario y horario de clases"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-foreground">
                  {todayDayNum}
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {todayWeekday}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {todayMonthYear}
                  </p>
                </div>
              </div>
              <span className="grid size-9 place-items-center rounded-full bg-muted text-[var(--fy-text)]">
                <Calendar className="size-4" aria-hidden="true" />
              </span>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1 rounded-[14px] bg-muted p-1.5 text-center">
              {weekStrip.map((day) => (
                <div
                  key={day.iso}
                  aria-current={day.isToday ? "date" : undefined}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-[10px] py-2",
                    day.isToday ? "siga-primary text-white" : "text-muted-foreground"
                  )}
                >
                  <span className="text-[10px] font-medium">{day.letter}</span>
                  <span
                    className={cn(
                      "mt-0.5 text-xs font-semibold tabular-nums",
                      day.isToday ? "text-white" : "text-foreground"
                    )}
                  >
                    {day.dayNumber}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  {todayBlocks.length > 0
                    ? "Bloques de hoy"
                    : "Agenda semanal asignada"}
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {todayBlocks.length > 0
                    ? `${todayBlocks.length} bloque(s)`
                    : `${data.scheduleBlocks.length} bloque(s)`}
                </span>
              </div>

              {(todayBlocks.length > 0 ? todayBlocks : data.scheduleBlocks.slice(0, 3))
                .length === 0 ? (
                <div className="mt-2.5 flex items-center gap-3 rounded-[14px] bg-muted px-3.5 py-4">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-card text-[var(--fy-text)]">
                    <Clock className="size-4" aria-hidden="true" />
                  </span>
                  <p className="text-xs text-muted-foreground">
                    No hay bloques horarios publicados todavía para tus
                    secciones.
                  </p>
                </div>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {(todayBlocks.length > 0
                    ? todayBlocks
                    : data.scheduleBlocks.slice(0, 3)
                  ).map((blk) => (
                    <li
                      key={blk.id}
                      className="rounded-[12px] bg-muted px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--fy-text)] tabular-nums">
                          {todayBlocks.length === 0
                            ? `${DAY_SHORT_BY_NUM[blk.dayOfWeek] ?? ""} · `
                            : ""}
                          {blk.startTime}–{blk.endTime}
                        </span>
                        <span className="truncate text-[11px] text-muted-foreground">
                          {blk.roomLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-semibold text-foreground">
                        {blk.subjectName}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {blk.sectionFullName}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </AppCard>
      </div>

      {/* Fila 3 — Carga académica asignada */}
      <AppCard label="Secciones y asignaturas asignadas">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <AppCardTitle>Mi carga académica vigente</AppCardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Solo visualizas y gestionas las secciones asignadas a tu ficha
              docente.
            </p>
          </div>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {data.assignments.length} asignatura(s)
          </span>
        </div>

        {data.assignments.length === 0 ? (
          <div className="mt-4 rounded-[16px] border border-dashed border-border bg-muted/40 p-6 text-center text-xs text-muted-foreground">
            Aún no tienes asignaciones académicas registradas para el año escolar
            vigente. Consulta con Control de Estudios o Dirección.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.assignments.map((a) => (
              <div
                key={a.assignmentId}
                className="flex flex-col justify-between gap-3 rounded-[16px] bg-muted p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-card px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--fy-text)]">
                      {a.subjectCode}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {a.gradingScale === "LITERAL_A_E"
                        ? "Escala A–E"
                        : "Escala 1–20"}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-semibold text-foreground">
                    {a.subjectName}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {a.sectionFullName}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-3">
                  <Link
                    href="/docente/planificacion"
                    className="siga-focus rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-[var(--fy-soft)]"
                  >
                    Planificar
                  </Link>
                  <Link
                    href="/docente/asistencia"
                    className="siga-focus rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-[var(--fy-soft)]"
                  >
                    Asistencia
                  </Link>
                  <Link
                    href="/docente/notas"
                    className="siga-focus rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-[var(--fy-soft)]"
                  >
                    Notas
                  </Link>
                  <Link
                    href={`/aula-virtual/${encodeURIComponent(a.subjectCode)}`}
                    className="siga-focus inline-flex items-center gap-1 rounded-full bg-[var(--fy-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--fy-text)] transition-opacity hover:opacity-85"
                  >
                    <BookOpen className="size-3" aria-hidden="true" />
                    <span>Aula</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </AppCard>
    </div>
  );
}
