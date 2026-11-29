"use client";

import * as React from "react";
import Image from "next/image";
import { Download, Loader2, Printer, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatPromedioDisplay } from "@/features/estudiante/academic-history";
import type { StudentAcademicHistoryPageData } from "@/features/estudiante/academic-history-data";

export interface StudentFichaAcademicaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: StudentAcademicHistoryPageData;
}

export function StudentFichaAcademicaDialog({
  open,
  onOpenChange,
  data,
}: StudentFichaAcademicaDialogProps) {
  const [downloading, setDownloading] = React.useState(false);
  const { general, fichaAcademica } = data;

  const todayDisplay = React.useMemo(
    () =>
      new Intl.DateTimeFormat("es-VE", {
        timeZone: "America/Caracas",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date()),
    []
  );

  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const { downloadFichaAcademicaPdf } = await import(
        "@/components/pdf/AcademicRecordPdf"
      );
      await downloadFichaAcademicaPdf(data);
      toast.success("Ficha Académica descargada en PDF.");
    } catch {
      toast.error(
        "No se pudo generar la Ficha Académica en PDF. Intenta nuevamente."
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[92vh] w-[95vw] max-w-5xl flex-col gap-0 overflow-hidden rounded-[26px] border border-border/80 bg-background/95 p-0 shadow-2xl backdrop-blur-xl sm:max-w-5xl"
      >
        <DialogHeader className="flex shrink-0 flex-row flex-wrap items-center justify-between gap-2 border-b border-border/60 px-5 py-3.5 text-left print:hidden">
          <div>
            <DialogTitle className="text-sm font-semibold text-foreground">
              Ficha Académica — Vista Previa
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Récord informativo de áreas cursadas y promedios acumulados.
            </DialogDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => window.print()}
              className="h-8 rounded-xl text-xs"
            >
              <Printer className="size-3.5" data-icon="inline-start" />
              Imprimir
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="h-8 rounded-xl text-xs"
            >
              {downloading ? (
                <Loader2
                  className="size-3.5 animate-spin"
                  data-icon="inline-start"
                />
              ) : (
                <Download className="size-3.5" data-icon="inline-start" />
              )}
              Descargar PDF
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              aria-label="Cerrar vista previa"
              className="h-8 w-8 rounded-xl"
            >
              <X className="size-4" />
            </Button>
          </div>
        </DialogHeader>

        {/* Hoja blanca formal tipo acta lista para imprimir o descargar */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-muted/40 p-4 sm:p-6 print:overflow-visible print:bg-white print:p-0">
          <article className="mx-auto max-w-[880px] rounded-xl border border-slate-200 bg-white p-6 text-slate-950 shadow-sm sm:p-8 print:rounded-none print:border-0 print:shadow-none">
            <header className="flex items-start justify-between gap-4 border-b-2 border-[#102a68] pb-3">
              <div className="flex items-center gap-3">
                <Image
                  src="/images/institucion/logotipo.webp"
                  alt='Escudo E.T.C. "Andrés Bello"'
                  width={48}
                  height={48}
                  className="size-12 shrink-0 object-contain"
                />
                <div className="text-[11px] leading-tight">
                  <p className="font-bold text-slate-900 uppercase">
                    República Bolivariana de Venezuela · MPPE
                  </p>
                  <p className="font-bold text-[#102a68] uppercase">
                    Escuela Técnica Comercial &ldquo;Andrés Bello&rdquo;
                  </p>
                  <p className="font-semibold text-slate-700 uppercase">
                    Coordinación de Control de Estudios y Evaluación
                  </p>
                  <p className="mt-0.5 text-xs font-bold tracking-wide text-slate-950 uppercase">
                    Ficha Académica
                  </p>
                </div>
              </div>

              <div className="text-right text-[11px] font-medium text-slate-700 tabular-nums">
                <p>{todayDisplay}</p>
                <p className="text-[10px] text-slate-500">
                  DEA {general.deaCode}
                </p>
              </div>
            </header>

            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1.5 border-b border-slate-300 pb-3 text-[11px] sm:grid-cols-2">
              <div className="flex gap-2">
                <dt className="font-bold text-slate-900 uppercase">Cédula:</dt>
                <dd className="tabular-nums">{general.cedulaDisplay}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="font-bold text-slate-900 uppercase">Nombre:</dt>
                <dd className="font-medium">{general.formalFullName}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="font-bold text-slate-900 uppercase">Plantel:</dt>
                <dd>Unare II, Puerto Ordaz</dd>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                <span className="flex gap-1.5">
                  <span className="font-bold text-slate-900 uppercase">
                    Expediente:
                  </span>
                  <span className="tabular-nums">{general.expedienteCode}</span>
                </span>
                <span className="flex gap-1.5">
                  <span className="font-bold text-slate-900 uppercase">
                    Nivel:
                  </span>
                  <span>
                    {general.gradeYear
                      ? `${general.gradeYear}.º Año${general.sectionLetter ? ` · Sec. ${general.sectionLetter}` : ""}`
                      : "—"}
                  </span>
                </span>
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <dt className="font-bold text-slate-900 uppercase">Mención:</dt>
                <dd>
                  {general.mencionName
                    ? `${general.mencionName}${general.mencionSpecialty ? ` (${general.mencionSpecialty})` : ""}`
                    : "Sin mención asignada"}
                </dd>
              </div>
            </dl>

            {fichaAcademica.sections.length === 0 ? (
              <div className="my-8 rounded-lg border border-dashed border-slate-300 py-8 text-center text-xs text-slate-600">
                Aún no existen calificaciones definitivas registradas en tu
                expediente para mostrar en la Ficha Académica.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b-2 border-dashed border-slate-800 text-[10px] font-bold text-slate-900 uppercase">
                      <th className="py-1.5 pr-2 text-left">Período</th>
                      <th className="px-2 py-1.5 text-left">Código</th>
                      <th className="px-2 py-1.5 text-left">
                        Área de Formación
                      </th>
                      <th className="px-2 py-1.5 text-center">Horas</th>
                      <th className="px-2 py-1.5 text-left">
                        Calificación (Letras)
                      </th>
                      <th className="py-1.5 pl-2 text-right">Números</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fichaAcademica.sections.map((section) => (
                      <React.Fragment key={section.key}>
                        {section.rows.map((row, rowIdx) => (
                          <tr
                            key={row.key}
                            className="border-b border-slate-100 last:border-0"
                          >
                            <td className="py-1 pr-2 align-top font-semibold whitespace-nowrap text-slate-800 tabular-nums">
                              {rowIdx === 0 ? (
                                <div>
                                  <span>{section.periodLabel}</span>
                                  <span className="block text-[9.5px] font-normal text-slate-500">
                                    {section.gradeYearLabel}
                                  </span>
                                </div>
                              ) : null}
                            </td>
                            <td className="px-2 py-1 align-top font-mono text-[10.5px] text-slate-700">
                              {row.subjectCode}
                            </td>
                            <td className="px-2 py-1 align-top font-medium text-slate-900 uppercase">
                              {row.subjectName}
                            </td>
                            <td className="px-2 py-1 text-center align-top whitespace-nowrap text-slate-700 tabular-nums">
                              {row.workloadLabel}
                            </td>
                            <td className="px-2 py-1 align-top font-medium text-slate-800">
                              {row.gradeInWords}
                            </td>
                            <td className="py-1 pl-2 text-right align-top font-bold text-slate-950 tabular-nums">
                              {row.gradeNumberLabel}
                            </td>
                          </tr>
                        ))}

                        <tr className="border-t border-b-2 border-dashed border-slate-700 bg-slate-50/70">
                          <td
                            colSpan={6}
                            className="py-1.5 text-right text-[10.5px] font-bold text-slate-900 tabular-nums"
                          >
                            ÁREAS APROBADAS: {section.approvedCount} /{" "}
                            {section.totalCount}
                            {section.periodAverage !== null
                              ? `   ·   PROMEDIO DEL PERÍODO: ${formatPromedioDisplay(section.periodAverage)}`
                              : ""}
                          </td>
                        </tr>
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <section
              aria-label="Totales e índices acumulados"
              className="mt-6 max-w-md space-y-1 text-[11px]"
            >
              <div className="flex items-baseline justify-between gap-4 border-b border-dotted border-slate-300 py-0.5">
                <span className="font-bold text-slate-900 uppercase">
                  Total Áreas Cursadas
                </span>
                <span className="font-semibold tabular-nums">
                  {fichaAcademica.totalTakenCount}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-dotted border-slate-300 py-0.5">
                <span className="font-bold text-slate-900 uppercase">
                  Total Áreas Aprobadas
                </span>
                <span className="font-semibold tabular-nums">
                  {fichaAcademica.totalApprovedCount}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-dotted border-slate-300 py-0.5">
                <span className="font-bold text-slate-900 uppercase">
                  Promedio General Acumulado
                </span>
                <span className="font-bold text-[#102a68] tabular-nums">
                  {fichaAcademica.overallAverage !== null
                    ? `${formatPromedioDisplay(fichaAcademica.overallAverage)} / 20`
                    : "—"}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-dotted border-slate-300 py-0.5">
                <span className="font-bold text-slate-900 uppercase">
                  Promedio de la Mención (Núcleo Técnico)
                </span>
                <span className="font-semibold tabular-nums">
                  {fichaAcademica.technicalCoreAverage !== null
                    ? `${formatPromedioDisplay(fichaAcademica.technicalCoreAverage)} / 20`
                    : "—"}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-b border-dotted border-slate-300 py-0.5">
                <span className="font-bold text-slate-900 uppercase">
                  Índice de Eficiencia (*)
                </span>
                <span className="font-semibold tabular-nums">
                  {fichaAcademica.efficiencyIndex !== null
                    ? fichaAcademica.efficiencyIndex.toFixed(2)
                    : "—"}
                </span>
              </div>
              <p className="pt-1.5 text-[10px] text-slate-600">
                (*) Índice de Eficiencia = Total Áreas Aprobadas / Total Áreas
                Cursadas
              </p>
            </section>

            <footer className="mt-8 border-t border-slate-400 pt-2.5 text-[10px] leading-relaxed text-slate-600">
              <p className="font-semibold text-slate-800">
                Documento informativo de consulta personal — Sin validez de
                Certificación Oficial.
              </p>
              <p>
                Escuela Técnica Comercial &ldquo;Andrés Bello&rdquo; · Av.
                Guarapiche, Sector II de Unare II, Puerto Ordaz, Estado Bolívar
                · Código DEA {general.deaCode}.
              </p>
            </footer>
          </article>
        </div>
      </DialogContent>
    </Dialog>
  );
}
