"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  Clock,
  FileCheck2,
  FileText,
  GraduationCap,
  HeartHandshake,
} from "lucide-react";
import { cn } from "cn";
import {
  AppCard,
  AppCardTitle,
  AppChip,
  AppMagneticButton,
  AppStatCard,
  AppViewHead,
  AppViewMotion,
} from "@/components/dashboard/AppPrimitives";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { ControlEstudiosOverviewData } from "@/features/control-estudios/tramites-admin-data";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import {
  classifyRequestSla,
  formatRequestReferenceCode,
} from "@/lib/validators/control-estudios-tramites";
import {
  STUDENT_REQUEST_LABELS,
  STUDENT_REQUEST_STATUS_LABELS,
} from "@/lib/validators/student-portal";

export interface ControlEstudiosOverviewViewProps {
  profile: DashboardUserProfile;
  data: ControlEstudiosOverviewData;
  greeting: string;
}

export function ControlEstudiosOverviewView({
  profile,
  data,
  greeting,
}: ControlEstudiosOverviewViewProps) {
  const openTotal = data.pendingRequestsCount + data.inReviewRequestsCount;

  return (
    <div className="flex flex-col gap-5 pb-6">
      <AppViewHead
        id="siga-h-control-estudios"
        title={`${greeting}, ${profile.firstName}`}
        sub="Supervisa la cola de trámites estudiantiles, emite constancias verificables con QR y controla los tiempos de atención."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-semibold text-[var(--fy-text)] shadow-[var(--fy-shadow)]">
              Control de Estudios y Secretaría
            </span>
            {data.schoolYearName ? (
              <span className="inline-flex items-center rounded-full bg-[var(--fy-soft)] px-3 py-1 text-xs font-semibold text-[var(--fy-text)]">
                Período {data.schoolYearName}
              </span>
            ) : null}
          </div>
        }
      >
        <AppMagneticButton variant="primary" href="/control-estudios/tramites">
          <FileText className="size-[18px]" aria-hidden="true" />
          Gestionar trámites ({openTotal})
        </AppMagneticButton>
        <AppMagneticButton variant="ghost" href="/analitica">
          <BarChart3 className="size-[18px]" aria-hidden="true" />
          Analítica BI
        </AppMagneticButton>
      </AppViewHead>

      {/* Franja de 4 KPIs reales estilo Fernly */}
      <AppViewMotion className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <AppStatCard
          hero
          title="Cola pendiente"
          value={data.pendingRequestsCount}
          trendBadge={
            data.overdue48hCount > 0
              ? `${data.overdue48hCount} > 48h`
              : "En plazo"
          }
          trendPositive={data.overdue48hCount === 0}
          note={`${data.inReviewRequestsCount} en revisión`}
          href="/control-estudios/tramites"
        />

        <AppStatCard
          title="Documentos vigentes"
          value={data.validDocumentsCount}
          trendBadge="QR oficial"
          trendPositive
          note="Verificables institucionalmente"
          href="/control-estudios/tramites"
        />

        <AppStatCard
          title="Tiempo de respuesta"
          value={data.avgResolutionHours}
          decimals
          suffix=" h"
          fallbackText="—"
          trendBadge="Promedio"
          note="Sobre solicitudes resueltas"
          href="/analitica"
        />

        <AppStatCard
          title="Matrícula activa"
          value={data.activeStudentsCount}
          trendBadge={`${data.totalSectionsCount} sec.`}
          trendPositive
          note="Distribuidos en secciones activas"
          href="/control-estudios/gestion"
        />
      </AppViewMotion>

      {/* Cola prioritaria + Accesos del área */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <AppCard
          className="lg:col-span-7"
          label="Trámites prioritarios por atender"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <AppCardTitle>Trámites prioritarios por atender</AppCardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Solicitudes ordenadas por antigüedad de ingreso para proteger
                los tiempos de respuesta.
              </p>
            </div>
            <AppChip href="/control-estudios/tramites" icon={ArrowRight}>
              Ver bandeja
            </AppChip>
          </div>

          <div className="mt-4">
            {data.urgentRequests.length === 0 ? (
              <Empty className="rounded-[16px] bg-muted py-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FileCheck2 aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle className="text-base">
                    Cola de trámites al día
                  </EmptyTitle>
                  <EmptyDescription>
                    No hay solicitudes estudiantiles pendientes ni en revisión
                    en este momento.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="flex flex-col gap-2.5">
                {data.urgentRequests.map((req) => {
                  const sla = classifyRequestSla(req.slaEnteredAt, req.status);
                  const refCode = formatRequestReferenceCode(req.id);
                  return (
                    <Link
                      key={req.id}
                      href={`/control-estudios/tramites?solicitud=${encodeURIComponent(req.id)}`}
                      className="siga-focus group flex flex-col justify-between gap-3 rounded-[14px] bg-muted p-4 transition-colors hover:bg-[var(--fy-soft)] sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[var(--fy-text)]">
                            {refCode}
                          </span>
                          <span className="text-sm font-semibold text-foreground">
                            {STUDENT_REQUEST_LABELS[req.requestType]}
                          </span>
                          <Badge
                            variant={
                              req.status === "in_review"
                                ? "secondary"
                                : "outline"
                            }
                          >
                            {STUDENT_REQUEST_STATUS_LABELS[req.status]}
                          </Badge>
                        </div>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {req.student.fullName} ·{" "}
                          {formatVenezuelanCedulaDisplay(req.student.cedula)}
                          {req.enrollment.gradeYear
                            ? ` · ${req.enrollment.gradeYear}.º Año ${req.enrollment.mencionName ?? ""}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
                            sla.severity === "critical"
                              ? "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                              : sla.severity === "warning"
                                ? "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                                : "bg-card text-muted-foreground"
                          )}
                        >
                          {sla.severity === "critical" ? (
                            <AlertTriangle className="size-3.5" aria-hidden="true" />
                          ) : (
                            <Clock className="size-3.5" aria-hidden="true" />
                          )}
                          {sla.label}
                        </span>
                        <ArrowRight
                          className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </AppCard>

        <AppCard
          className="lg:col-span-5"
          label="Áreas de Control de Estudios"
        >
          <AppCardTitle>Áreas de Control de Estudios</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Accesos operativos disponibles para Secretaría y Dirección.
          </p>

          <div className="mt-4 flex flex-col gap-2.5">
            <Link
              href="/control-estudios/tramites"
              className="siga-focus flex items-start justify-between gap-3 rounded-[14px] bg-muted p-4 transition-colors hover:bg-[var(--fy-soft)]"
            >
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-[var(--fy-text)]">
                  <FileText className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Trámites y Emisión QR
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Atención de solicitudes, constancias de oficio y control de
                    revocaciones.
                  </p>
                </div>
              </div>
              <Badge>Operativo</Badge>
            </Link>

            <Link
              href="/analitica"
              className="siga-focus flex items-start justify-between gap-3 rounded-[14px] bg-muted p-4 transition-colors hover:bg-[var(--fy-soft)]"
            >
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-[var(--fy-text)]">
                  <BarChart3 className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Monitor SLA y Reportes CDCE
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Indicadores de carga docente, tiempos de secretaría y
                    matrices oficiales.
                  </p>
                </div>
              </div>
              <Badge variant="secondary">Disponible</Badge>
            </Link>

            <Link
              href="/control-estudios/gestion"
              className="siga-focus flex items-start justify-between gap-3 rounded-[14px] bg-muted p-4 transition-colors hover:bg-[var(--fy-soft)]"
            >
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-[var(--fy-text)]">
                  <GraduationCap className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Inscripciones, Periodos y Notas
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Apertura de momentos pedagógicos, registro OCR, estructura y
                    materias pendientes.
                  </p>
                </div>
              </div>
              <Badge variant="secondary">Disponible</Badge>
            </Link>

            <Link
              href="/control-estudios/horarios"
              className="siga-focus flex items-start justify-between gap-3 rounded-[14px] bg-muted p-4 transition-colors hover:bg-[var(--fy-soft)]"
            >
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-[var(--fy-text)]">
                  <CalendarClock className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Creador de Horarios Escolares
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Bloques semanales por sección, detección de choques docentes y
                    exportación en PDF.
                  </p>
                </div>
              </div>
              <Badge variant="secondary">Disponible</Badge>
            </Link>

            {profile.primaryRole === "direccion" ? (
              <Link
                href="/control-estudios/orientacion"
                className="siga-focus flex items-start justify-between gap-3 rounded-[14px] bg-muted p-4 transition-colors hover:bg-[var(--fy-soft)]"
              >
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-[var(--fy-text)]">
                    <HeartHandshake className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Orientación y Psicopedagogía
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Espacio confidencial restringido a Orientación y Dirección.
                    </p>
                  </div>
                </div>
                <Badge variant="outline">Confidencial</Badge>
              </Link>
            ) : null}
          </div>
        </AppCard>
      </div>
    </div>
  );
}
