"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  HeartHandshake,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import { useAccentTheme } from "./AccentThemeContext";
import {
  AppCard,
  AppCardTitle,
  AppMagneticButton,
  AppStatCard,
  AppSwirlCard,
  AppViewHead,
  AppViewMotion,
} from "./AppPrimitives";
import { ROLE_LABELS } from "./DashboardSidebar";

export type RoleWorkspaceKey =
  | "docente"
  | "control-estudios"
  | "analitica"
  | "orientacion"
  | "pasantias"
  | "representante";

interface RoleModuleSpec {
  badge: string;
  headline: string;
  description: string;
  departmentLabel: string;
  primaryCta?: { label: string; href: string };
  secondaryCta?: { label: string; href: string };
  kpis: {
    title: string;
    subtitle: string;
    badge: string;
    icon: LucideIcon;
    href?: string;
    highlighted?: boolean;
  }[];
  modulesList: {
    title: string;
    detail: string;
    status: string;
    href?: string;
  }[];
}

const ROLE_SPECS: Record<RoleWorkspaceKey, RoleModuleSpec> = {
  docente: {
    badge: "Espacio Docente y Coordinación",
    headline: "Panel de aula y gestión pedagógica",
    description:
      "Gestiona planes de evaluación, carga de calificaciones, asistencia diaria y diario de clases en la E.T.C. \"Andrés Bello\".",
    departmentLabel: "Coordinación Académica y Aula",
    primaryCta: { label: "Cargar Calificaciones", href: "/docente/notas" },
    secondaryCta: { label: "Pase de Asistencia", href: "/docente/asistencia" },
    kpis: [
      {
        title: "Secciones asignadas",
        subtitle: "Carga académica activa",
        badge: "Activas",
        icon: Users,
        href: "/docente/planificacion",
        highlighted: true,
      },
      {
        title: "Planes de evaluación",
        subtitle: "Publicados en el lapso",
        badge: "Lapso actual",
        icon: ClipboardCheck,
        href: "/docente/planificacion",
      },
      {
        title: "Pases de asistencia",
        subtitle: "Control diario de aula",
        badge: "Disponible",
        icon: CheckCircle2,
        href: "/docente/asistencia",
      },
      {
        title: "Diario de clases",
        subtitle: "Bitácora pedagógica",
        badge: "Al día",
        icon: BookOpen,
        href: "/docente/asistencia",
      },
    ],
    modulesList: [
      {
        title: "Planes de Evaluación",
        detail:
          "Creación y publicación de cortes evaluativos ponderados por sección.",
        status: "Habilitado",
        href: "/docente/planificacion",
      },
      {
        title: "Carga de Calificaciones",
        detail:
          "Registro en escala MPPE 1–20 con trazabilidad histórica protegida.",
        status: "Habilitado",
        href: "/docente/notas",
      },
      {
        title: "Asistencia y Diario de Clases",
        detail:
          "Pase de lista por sesión, incidencias y registro diario de contenidos.",
        status: "Habilitado",
        href: "/docente/asistencia",
      },
    ],
  },
  "control-estudios": {
    badge: "Control de Estudios y Secretaría",
    headline: "Gestión de matrícula centralizada",
    description:
      "Coordina inscripción de secciones, cierres de momento pedagógico y emisión de constancias verificables con código QR.",
    departmentLabel: "Secretaría y Control de Estudios",
    primaryCta: { label: "Gestionar Trámites", href: "/control-estudios/tramites" },
    secondaryCta: { label: "Gestión y Secretaría", href: "/control-estudios/gestion" },
    kpis: [
      {
        title: "Matrícula activa",
        subtitle: "Estudiantes inscritos",
        badge: "Año escolar",
        icon: Users,
        href: "/control-estudios/inscripciones",
        highlighted: true,
      },
      {
        title: "Secciones abiertas",
        subtitle: "1.º a 6.º Año Técnico",
        badge: "3 menciones",
        icon: FolderKanban,
        href: "/control-estudios/estructura",
      },
      {
        title: "Solicitudes y constancias",
        subtitle: "Verificación pública QR",
        badge: "Disponible",
        icon: FileSpreadsheet,
        href: "/control-estudios/tramites",
      },
      {
        title: "Cierres de momento",
        subtitle: "Auditoría de actas MPPE",
        badge: "Control",
        icon: ShieldCheck,
        href: "/control-estudios/notas",
      },
    ],
    modulesList: [
      {
        title: "Pre-inscripción y Matrícula",
        detail: "Asignación de año, mención técnica y sección por estudiante.",
        status: "Disponible",
        href: "/control-estudios/inscripciones",
      },
      {
        title: "Solicitudes Estudiantiles y Constancias",
        detail:
          "Emisión de boletines y constancias oficiales verificables mediante código QR.",
        status: "Disponible",
        href: "/control-estudios/tramites",
      },
      {
        title: "Apertura y Cierre de Momentos",
        detail: "Control de ventanas de calificación y reaperturas autorizadas.",
        status: "Disponible",
        href: "/control-estudios/notas",
      },
    ],
  },
  analitica: {
    badge: "Dirección Institucional y Analítica",
    headline: "Supervisión ejecutiva integral",
    description:
      "Indicadores de rendimiento por mención, seguimiento docente y auditoría MPPE de la E.T.C. \"Andrés Bello\".",
    departmentLabel: "Dirección Institucional",
    primaryCta: { label: "Ver Analítica BI", href: "/analitica" },
    secondaryCta: { label: "Coord. Mención", href: "/analitica/mencion" },
    kpis: [
      {
        title: "Promedio institucional",
        subtitle: "Consolidado por mención",
        badge: "MPPE 1–20",
        icon: BarChart3,
        href: "/analitica",
        highlighted: true,
      },
      {
        title: "Asistencia global",
        subtitle: "Meta institucional ≥75%",
        badge: "Seguimiento",
        icon: CheckCircle2,
        href: "/analitica",
      },
      {
        title: "Personal y roles",
        subtitle: "Roles institucionales",
        badge: "Activo",
        icon: ShieldCheck,
        href: "/control-estudios/gestion",
      },
      {
        title: "Bitácora de auditoría",
        subtitle: "Trazabilidad inmutable",
        badge: "Protegido",
        icon: ClipboardCheck,
        href: "/control-estudios/notas",
      },
    ],
    modulesList: [
      {
        title: "Rendimiento por Mención",
        detail: "Comparativa entre Aduanas, Turismo y Telemática.",
        status: "Disponible",
        href: "/analitica",
      },
      {
        title: "Coordinación de Menciones",
        detail: "Seguimiento docente, sustituciones y escenarios operativos.",
        status: "Disponible",
        href: "/analitica/mencion",
      },
      {
        title: "Auditoría de Calificaciones",
        detail: "Historial protegido de modificaciones de notas.",
        status: "Activo",
        href: "/control-estudios/notas",
      },
    ],
  },
  orientacion: {
    badge: "Orientación y Bienestar Estudiantil",
    headline: "Acompañamiento psicopedagógico protegido",
    description:
      "Módulo confidencial de Orientación para el seguimiento psicopedagógico, citaciones y actas de compromiso estudiantil.",
    departmentLabel: "Departamento de Orientación y Bienestar",
    primaryCta: { label: "Abrir Expedientes", href: "/control-estudios/orientacion" },
    kpis: [
      {
        title: "Expedientes activos",
        subtitle: "Acceso confidencial",
        badge: "Privado",
        icon: HeartHandshake,
        highlighted: true,
      },
      {
        title: "Seguimientos del mes",
        subtitle: "Atenciones registradas",
        badge: "Al día",
        icon: ClipboardCheck,
      },
      {
        title: "Alertas de asistencia",
        subtitle: "Detección temprana",
        badge: "Activa",
        icon: CheckCircle2,
      },
      {
        title: "Citaciones",
        subtitle: "Representantes y alumnos",
        badge: "Agenda",
        icon: Users,
      },
    ],
    modulesList: [
      {
        title: "Expedientes de Orientación",
        detail: "Acceso exclusivo y protegido para Orientación y Dirección.",
        status: "Protegido",
      },
      {
        title: "Bitácora de Seguimiento",
        detail: "Acuerdos, entrevistas y evolución por estudiante.",
        status: "Disponible",
      },
    ],
  },
  pasantias: {
    badge: "Coordinación de Pasantías Técnicas",
    headline: "Vinculación laboral técnica de 6.º año",
    description:
      "Gestión de empresas aliadas, asignaciones de pasantes, bitácoras semanales y evaluaciones de tutores empresariales.",
    departmentLabel: "Coordinación de Pasantías Técnicas",
    primaryCta: { label: "Portal de Tutoría", href: "/pasantias/tutor" },
    kpis: [
      {
        title: "Empresas aliadas",
        subtitle: "Convenios activos",
        badge: "Puerto Ordaz",
        icon: Briefcase,
        highlighted: true,
      },
      {
        title: "Pasantes ubicados",
        subtitle: "Estudiantes de 6.º año",
        badge: "Cohorte",
        icon: Users,
      },
      {
        title: "Bitácoras semanales",
        subtitle: "Revisión de actividades",
        badge: "Al día",
        icon: ClipboardCheck,
      },
      {
        title: "Evaluaciones externas",
        subtitle: "Enlaces seguros de tutores",
        badge: "Seguro",
        icon: ShieldCheck,
      },
    ],
    modulesList: [
      {
        title: "Empresas y Plazas de Pasantía",
        detail: "Registro de tutores académicos e industriales.",
        status: "Disponible",
      },
      {
        title: "Bitácoras e Informes Semanales",
        detail: "Seguimiento semanal y validación externa por enlace seguro.",
        status: "Disponible",
      },
    ],
  },
  representante: {
    badge: "Portal de Representantes",
    headline: "Seguimiento familiar directo",
    description:
      "Consulta de boletines, asistencia y avisos institucionales de los estudiantes vinculados bajo tu representación.",
    departmentLabel: "Atención a Familias y Representantes",
    kpis: [
      {
        title: "Representados",
        subtitle: "Vínculos verificados",
        badge: "Familiar",
        icon: Users,
        highlighted: true,
      },
      {
        title: "Boletines disponibles",
        subtitle: "Con código QR oficial",
        badge: "Verificables",
        icon: FileSpreadsheet,
      },
      {
        title: "Asistencia reportada",
        subtitle: "Resumen del lapso",
        badge: "Al día",
        icon: CheckCircle2,
      },
      {
        title: "Avisos del plantel",
        subtitle: "Comunicaciones oficiales",
        badge: "Cartelera",
        icon: ClipboardCheck,
        href: "/estudiante/cartelera",
      },
    ],
    modulesList: [
      {
        title: "Vínculo Familiar Verificado",
        detail:
          "Lectura autorizada exclusivamente para los alumnos representados.",
        status: "Protegido",
      },
    ],
  },
};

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

export interface RoleGenericDashboardViewProps {
  profile: DashboardUserProfile;
  workspaceKey: RoleWorkspaceKey;
  todayIso: string;
  greeting: string;
}

export function RoleGenericDashboardView({
  profile,
  workspaceKey,
  todayIso,
  greeting,
}: RoleGenericDashboardViewProps) {
  const { weekStart } = useAccentTheme();
  const spec = ROLE_SPECS[workspaceKey];
  const [y, m, d] = todayIso.split("-").map(Number);
  const todayDate = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  const todayDayNum = String(todayDate.getUTCDate()).padStart(2, "0");
  const todayWeekday = FULL_WEEKDAYS[todayDate.getUTCDay()] ?? "";
  const todayMonthName = MONTH_NAMES[todayDate.getUTCMonth()] ?? "";
  const todayMonthYear = `${todayMonthName} ${todayDate.getUTCFullYear()}`;
  const weekStrip = React.useMemo(
    () => buildWeekDays(todayIso, weekStart),
    [todayIso, weekStart]
  );

  return (
    <div className="flex flex-col gap-5 pb-6">
      <AppViewHead
        id={`siga-h-${workspaceKey}`}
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
            <span>{spec.badge}</span>
          </span>
        }
      >
        {spec.primaryCta ? (
          <AppMagneticButton variant="primary" href={spec.primaryCta.href}>
            {spec.primaryCta.label}
          </AppMagneticButton>
        ) : null}
        {spec.secondaryCta ? (
          <AppMagneticButton variant="ghost" href={spec.secondaryCta.href}>
            {spec.secondaryCta.label}
          </AppMagneticButton>
        ) : null}
      </AppViewHead>

      {/* Fila 1 — 4 Tarjetas KPI estilo Fernly */}
      <AppViewMotion className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {spec.kpis.map((card, index) => (
          <AppStatCard
            key={card.title}
            hero={Boolean(card.highlighted || index === 0)}
            title={card.title}
            value={0}
            trendBadge={card.badge}
            note={card.subtitle}
            href={card.href}
          />
        ))}
      </AppViewMotion>

      {/* Fila 2 — Herramientas + Calendario Semanal */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <AppCard
          className="flex flex-col justify-between lg:col-span-8"
          label="Herramientas habilitadas para este rol"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <AppCardTitle>{spec.headline}</AppCardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {spec.description}
                </p>
              </div>
              <span className="rounded-full bg-[var(--fy-soft)] px-3 py-1 text-xs font-semibold text-[var(--fy-text)]">
                {spec.modulesList.length} áreas clave
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
              {spec.modulesList.map((mod) => {
                const body = (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
                        {mod.status}
                      </span>
                      {mod.href ? (
                        <ArrowUpRight
                          className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                    <h3 className="mt-3 text-[15px] font-semibold leading-snug text-foreground">
                      {mod.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {mod.detail}
                    </p>
                  </>
                );

                return mod.href ? (
                  <Link
                    key={mod.title}
                    href={mod.href}
                    className="siga-focus group flex flex-col rounded-[16px] bg-muted p-4 transition-colors hover:bg-[var(--fy-soft)]"
                  >
                    {body}
                  </Link>
                ) : (
                  <div
                    key={mod.title}
                    className="flex flex-col rounded-[16px] bg-muted p-4"
                  >
                    {body}
                  </div>
                );
              })}
            </div>
          </div>

          <AppSwirlCard className="mt-5 flex-row flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <p className="text-xs font-medium text-white/75">
                Unidad institucional asignada
              </p>
              <p className="mt-0.5 text-[15px] font-semibold text-white">
                {spec.departmentLabel}
              </p>
            </div>
            <span className="rounded-full bg-white/16 px-3.5 py-1.5 text-xs font-semibold text-white">
              Acceso institucional verificado
            </span>
          </AppSwirlCard>
        </AppCard>

        <AppCard
          className="flex flex-col justify-between lg:col-span-4"
          label="Calendario institucional"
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

            <div className="mt-5 grid grid-cols-7 gap-1 rounded-[14px] bg-muted p-1.5 text-center">
              {weekStrip.map((day) => (
                <div
                  key={day.iso}
                  aria-current={day.isToday ? "date" : undefined}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-[10px] py-2",
                    day.isToday
                      ? "siga-primary text-white"
                      : "text-muted-foreground"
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
          </div>

          <div className="mt-5 flex items-center gap-3 rounded-[14px] bg-muted px-3.5 py-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-[var(--fy-text)]">
              <Clock className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-foreground">
                Calendario operativo del rol
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Usa la barra de navegación para abrir los módulos activos.
              </p>
            </div>
          </div>
        </AppCard>
      </div>
    </div>
  );
}
