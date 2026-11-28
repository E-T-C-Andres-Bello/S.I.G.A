"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Clock,
  FileCheck2,
  FileText,
  GraduationCap,
  HeartHandshake,
  ShieldCheck,
  Users,
} from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
    <div className="font-hero flex flex-col gap-6 pb-8">
      {/* Cabecera institucional */}
      <section className="siga-glass-hero relative overflow-hidden rounded-[28px] border p-6 text-white sm:p-8">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className="border-white/20 bg-white/15 text-white hover:bg-white/20"
              >
                Control de Estudios y Secretaría
              </Badge>
              {data.schoolYearName ? (
                <Badge
                  variant="outline"
                  className="border-white/25 bg-white/10 text-sky-100"
                >
                  Período {data.schoolYearName}
                </Badge>
              ) : null}
            </div>
            <h1 className="text-2xl leading-tight font-normal tracking-[-0.03em] sm:text-3xl">
              {greeting}, {profile.firstName}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-sky-100/85">
              Supervisa la cola de trámites estudiantiles, emite constancias y
              solvencias verificables con código QR y controla los tiempos de
              atención de Secretaría en la E.T.C. &ldquo;Andrés Bello&rdquo;.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              asChild
              size="default"
              className="rounded-xl bg-white text-slate-950 hover:bg-sky-50"
            >
              <Link href="/control-estudios/tramites">
                <FileText data-icon="inline-start" />
                Gestionar trámites ({openTotal})
              </Link>
            </Button>
            <Button
              asChild
              size="default"
              variant="outline"
              className="rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              <Link href="/analitica">
                <BarChart3 data-icon="inline-start" />
                Analítica BI
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Franja de 4 KPIs reales */}
      <section
        aria-label="Indicadores operativos de Control de Estudios"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Card className="siga-glass-surface rounded-[24px]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardDescription>Cola pendiente</CardDescription>
              <Clock className="size-4 text-primary" aria-hidden="true" />
            </div>
            <CardTitle className="font-kpi-num text-3xl font-light tracking-tight tabular-nums">
              {data.pendingRequestsCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{data.inReviewRequestsCount} en revisión</span>
            {data.overdue48hCount > 0 ? (
              <Badge variant="destructive" className="tabular-nums">
                {data.overdue48hCount} &gt; 48h
              </Badge>
            ) : (
              <Badge variant="secondary">En plazo</Badge>
            )}
          </CardContent>
        </Card>

        <Card className="siga-glass-surface rounded-[24px]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardDescription>Documentos oficiales vigentes</CardDescription>
              <FileCheck2
                className="size-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            </div>
            <CardTitle className="font-kpi-num text-3xl font-light tracking-tight tabular-nums">
              {data.validDocumentsCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Verificables mediante código QR institucional
          </CardContent>
        </Card>

        <Card className="siga-glass-surface rounded-[24px]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardDescription>Tiempo promedio de respuesta</CardDescription>
              <ShieldCheck
                className="size-4 text-sky-600 dark:text-sky-400"
                aria-hidden="true"
              />
            </div>
            <CardTitle className="font-kpi-num text-3xl font-light tracking-tight tabular-nums">
              {data.avgResolutionHours !== null
                ? `${data.avgResolutionHours} h`
                : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Calculado sobre solicitudes resueltas
          </CardContent>
        </Card>

        <Card className="siga-glass-surface rounded-[24px]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardDescription>Matrícula activa del período</CardDescription>
              <Users className="size-4 text-primary" aria-hidden="true" />
            </div>
            <CardTitle className="font-kpi-num text-3xl font-light tracking-tight tabular-nums">
              {data.activeStudentsCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Distribuidos en {data.totalSectionsCount} sección(es)
          </CardContent>
        </Card>
      </section>

      {/* Cola prioritaria + Accesos del área */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <Card className="siga-glass-surface rounded-[28px] lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">
                  Trámites prioritarios por atender
                </CardTitle>
                <CardDescription>
                  Solicitudes ordenadas por antigüedad de ingreso para proteger
                  los tiempos de respuesta.
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline" className="rounded-xl">
                <Link href="/control-estudios/tramites">
                  Ver bandeja completa
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {data.urgentRequests.length === 0 ? (
              <Empty className="siga-glass-inner rounded-2xl border border-dashed py-8">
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
                      className="siga-glass-inner group flex flex-col justify-between gap-3 rounded-2xl border p-4 transition-colors hover:border-primary/40 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-primary">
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
                        <Badge
                          variant={
                            sla.severity === "critical"
                              ? "destructive"
                              : sla.severity === "warning"
                                ? "secondary"
                                : "outline"
                          }
                          className={cn(
                            "tabular-nums",
                            sla.severity === "warning" &&
                              "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                          )}
                        >
                          {sla.severity === "critical" ? (
                            <AlertTriangle
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                          ) : (
                            <Clock data-icon="inline-start" aria-hidden="true" />
                          )}
                          {sla.label}
                        </Badge>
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
          </CardContent>
        </Card>

        <Card className="siga-glass-surface rounded-[28px] lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">
              Áreas de Control de Estudios
            </CardTitle>
            <CardDescription>
              Accesos operativos disponibles para Secretaría y Dirección.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Link
              href="/control-estudios/tramites"
              className="siga-glass-inner flex items-start justify-between gap-3 rounded-2xl border p-4 transition-colors hover:border-primary/45"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                  <FileText className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Trámites y Emisión QR
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Atención de solicitudes, emisión de constancias de oficio y
                    control de revocaciones.
                  </p>
                </div>
              </div>
              <Badge>Operativo</Badge>
            </Link>

            <Link
              href="/analitica"
              className="siga-glass-inner flex items-start justify-between gap-3 rounded-2xl border p-4 transition-colors hover:border-primary/45"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-300">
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

            <div className="siga-glass-inner flex items-start justify-between gap-3 rounded-2xl border border-dashed p-4 opacity-80">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <GraduationCap className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Inscripciones, Periodos y Prosecución
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Apertura de momentos pedagógicos, registro OCR y materias
                    pendientes.
                  </p>
                </div>
              </div>
              <Badge variant="outline">Próximo</Badge>
            </div>

            {profile.primaryRole === "direccion" ? (
              <Link
                href="/control-estudios/orientacion"
                className="siga-glass-inner flex items-start justify-between gap-3 rounded-2xl border p-4 transition-colors hover:border-primary/45"
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-300">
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
