"use client";

import * as React from "react";
import {
  BookOpen,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Palette,
  Phone,
  Search,
  UserRound,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import type {
  InternshipBrandAssetItem,
  InternshipCompanyItem,
  StudentInternshipPortalData,
} from "@/features/pasantias/student-internship-data";
import {
  INTERNSHIP_SECTOR_LABELS,
  INTERNSHIP_SECTORS,
  type InternshipPdfTemplateKey,
  type InternshipSector,
} from "@/lib/validators/pasantias";

const BRAND_CATEGORY_LABELS: Record<
  InternshipBrandAssetItem["assetCategory"],
  string
> = {
  institucion: 'E.T.C. "Andrés Bello"',
  ministerio: "Ministerio de Educación (MPPE)",
  sistema: "Identidad Digital",
};

/* ==================== TAB 3: DIRECTORIO DE EMPRESAS ==================== */

export function InternshipCompaniesDirectoryTab({
  companies,
  studentMencionCode,
}: {
  companies: InternshipCompanyItem[];
  studentMencionCode: string | null;
}) {
  const [search, setSearch] = React.useState("");
  const [sectorFilter, setSectorFilter] = React.useState<
    InternshipSector | "all"
  >("all");
  const [zoneFilter, setZoneFilter] = React.useState<string>("all");

  const availableZones = React.useMemo(() => {
    const zones = new Set<string>();
    for (const c of companies) {
      if (c.parishZone.trim()) zones.add(c.parishZone.trim());
    }
    return Array.from(zones).sort((a, b) => a.localeCompare(b, "es"));
  }, [companies]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (sectorFilter !== "all" && c.sector !== sectorFilter) return false;
      if (zoneFilter !== "all" && c.parishZone !== zoneFilter) return false;
      if (!q) return true;
      return (
        c.businessName.toLowerCase().includes(q) ||
        c.rif.toLowerCase().includes(q) ||
        c.parishZone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q)
      );
    });
  }, [companies, search, sectorFilter, zoneFilter]);

  const totalOpenSlots = React.useMemo(
    () => filtered.reduce((acc, c) => acc + Math.max(0, c.availableSlots), 0),
    [filtered]
  );

  const recommendedSector: InternshipSector | null = React.useMemo(() => {
    const code = (studentMencionCode ?? "").toUpperCase();
    if (code.includes("TEL")) return "telematica";
    if (code.includes("ADU")) return "aduanas";
    if (code.includes("TUR")) return "turismo";
    return null;
  }, [studentMencionCode]);

  return (
    <div className="space-y-5">
      <div className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Directorio de Empresas Receptoras · Ciudad Guayana
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Organizaciones conveniadas con la Coordinación de Pasantías para
              prácticas profesionales en Puerto Ordaz y San Félix.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge
              variant="outline"
              className="rounded-full border-primary/30 bg-primary/10 px-3 py-1 text-primary dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200"
            >
              {filtered.length}{" "}
              {filtered.length === 1 ? "empresa" : "empresas"}
            </Badge>
            <Badge
              variant="outline"
              className="rounded-full border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-emerald-700 dark:text-emerald-300"
            >
              {totalOpenSlots} cupos disponibles
            </Badge>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre de empresa, RIF, parroquia o contacto..."
              aria-label="Buscar empresa en el directorio"
              className="h-10 rounded-full pl-10"
            />
          </div>

          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            aria-label="Filtrar por parroquia o zona"
            className="h-10 rounded-full border border-input bg-background/80 px-4 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <option value="all">Todas las zonas ({availableZones.length})</option>
            {availableZones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSectorFilter("all")}
            className={cn(
              "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              sectorFilter === "all"
                ? "border-primary/40 bg-primary text-primary-foreground"
                : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
            )}
          >
            Todos los sectores
          </button>
          {INTERNSHIP_SECTORS.map((sector) => (
            <button
              key={sector}
              type="button"
              onClick={() => setSectorFilter(sector)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                sectorFilter === sector
                  ? "border-primary/40 bg-primary text-primary-foreground"
                  : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
              )}
            >
              {INTERNSHIP_SECTOR_LABELS[sector]}
              {recommendedSector === sector ? " · Tu mención" : ""}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="siga-glass-surface rounded-[24px] border p-8">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Building2 className="size-5" aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No se encontraron empresas con ese filtro</EmptyTitle>
              <EmptyDescription>
                {companies.length === 0
                  ? "Aún no hay empresas registradas en el directorio institucional. Consulta con la Coordinación de Pasantías."
                  : "Prueba limpiando la búsqueda o seleccionando otro sector o zona de Ciudad Guayana."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((company) => (
            <article
              key={company.id}
              className="siga-glass-surface flex flex-col justify-between gap-4 rounded-[22px] border p-5 transition-colors hover:border-primary/35"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold leading-snug text-foreground">
                      {company.businessName}
                    </h3>
                    <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                      RIF {company.rif}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-0.5 text-[11px]",
                      company.availableSlots > 0
                        ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "border-border/70 bg-muted/60 text-muted-foreground"
                    )}
                  >
                    {company.availableSlots > 0
                      ? `${company.availableSlots} ${
                          company.availableSlots === 1 ? "cupo" : "cupos"
                        }`
                      : "Sin cupos"}
                  </Badge>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className="rounded-full border-primary/25 bg-primary/8 text-[11px] text-primary dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200"
                  >
                    {INTERNSHIP_SECTOR_LABELS[company.sector]}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    {company.parishZone}
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  {company.address}
                </p>
              </div>

              <div className="space-y-1.5 border-t border-border/60 pt-3 text-xs text-muted-foreground">
                <p className="flex items-center gap-2 text-foreground/90">
                  <UserRound
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium">
                    {company.contactName}
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {company.contactEmail ? (
                    <a
                      href={`mailto:${company.contactEmail}`}
                      className="inline-flex items-center gap-1.5 hover:text-primary dark:hover:text-sky-300"
                    >
                      <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{company.contactEmail}</span>
                    </a>
                  ) : null}
                  {company.contactPhone ? (
                    <a
                      href={`tel:${company.contactPhone.replace(/\s+/g, "")}`}
                      className="inline-flex items-center gap-1.5 tabular-nums hover:text-primary dark:hover:text-sky-300"
                    >
                      <Phone className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>{company.contactPhone}</span>
                    </a>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

/* ==================== TAB 4: MANUALES, FORMATOS Y GUÍAS ==================== */

export function InternshipGuidesAndFormatsTab({
  data,
}: {
  data: StudentInternshipPortalData;
}) {
  const { resources } = data;
  const [downloadingKey, setDownloadingKey] =
    React.useState<InternshipPdfTemplateKey | null>(null);

  const manuals = React.useMemo(
    () => resources.filter((r) => r.resourceKind === "manual"),
    [resources]
  );
  const formats = React.useMemo(
    () => resources.filter((r) => r.resourceKind === "format_template"),
    [resources]
  );

  const handleDownloadPdfTemplate = React.useCallback(
    async (templateKey: InternshipPdfTemplateKey, title: string) => {
      if (downloadingKey) return;
      setDownloadingKey(templateKey);
      try {
        const { downloadInternshipFormatPdf } = await import(
          "@/components/pdf/InternshipFormatsPdf"
        );
        await downloadInternshipFormatPdf(templateKey, data);
        toast.success(`Formato "${title}" descargado en PDF.`);
      } catch {
        toast.error("No se pudo generar el PDF del formato. Intenta nuevamente.");
      } finally {
        setDownloadingKey(null);
      }
    },
    [data, downloadingKey]
  );

  if (manuals.length === 0 && formats.length === 0) {
    return (
      <div className="siga-glass-surface rounded-[24px] border p-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookOpen className="size-5" aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Catálogo de guías y formatos en preparación</EmptyTitle>
            <EmptyDescription>
              Aún no hay manuales o plantillas publicadas por la Coordinación de
              Pasantías.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Manuales Oficiales y Formatos Pre-llenados */}
      <section className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Manuales Oficiales y Formatos Descargables
          </h2>
          <p className="text-sm text-muted-foreground">
            Descarga las 14 Normas Oficiales de la E.T.C. &ldquo;Andrés
            Bello&rdquo; y genera tus plantillas pre-llenadas con tus datos
            estudiantiles listos para consignar.
          </p>
        </div>

        {manuals.length > 0 ? (
          <div className="mt-5 grid gap-3.5 md:grid-cols-2">
            {manuals.map((manual) => (
              <div
                key={manual.id}
                className="siga-glass-inner flex flex-col justify-between gap-4 rounded-2xl border p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className="rounded-full border-primary/30 bg-primary/10 text-[11px] text-primary dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200"
                    >
                      {manual.isOfficialInstitution
                        ? 'Oficial E.T.C. "Andrés Bello"'
                        : "Manual Complementario"}
                    </Badge>
                    {manual.subtitle ? (
                      <span className="text-xs text-muted-foreground">
                        {manual.subtitle}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-foreground">
                    {manual.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {manual.summary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {manual.fileUrl ? (
                    <Button asChild size="sm" className="rounded-full">
                      <a
                        href={manual.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                      >
                        <Download className="size-3.5" aria-hidden="true" />
                        <span>Descargar PDF original</span>
                      </a>
                    </Button>
                  ) : null}
                  {manual.pdfTemplateKey ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={manual.fileUrl ? "outline" : "default"}
                      className="rounded-full"
                      disabled={downloadingKey !== null}
                      onClick={() =>
                        handleDownloadPdfTemplate(
                          manual.pdfTemplateKey!,
                          manual.title
                        )
                      }
                    >
                      {downloadingKey === manual.pdfTemplateKey ? (
                        <Loader2
                          className="size-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <FileDown className="size-3.5" aria-hidden="true" />
                      )}
                      <span>Generar Manual PDF</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {formats.length > 0 ? (
          <div className="mt-5">
            <h3 className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              Formatos institucionales pre-llenados
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {formats.map((fmt) => {
                const isBusy =
                  fmt.pdfTemplateKey !== null &&
                  downloadingKey === fmt.pdfTemplateKey;
                return (
                  <div
                    key={fmt.id}
                    className="siga-glass-inner flex flex-col justify-between gap-3 rounded-2xl border p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-primary dark:text-sky-300">
                        <FileText className="size-4 shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold">
                          {fmt.subtitle ?? "Plantilla oficial"}
                        </span>
                      </div>
                      <h4 className="mt-1.5 text-sm font-semibold leading-snug text-foreground">
                        {fmt.title}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {fmt.summary}
                      </p>
                    </div>

                    {fmt.pdfTemplateKey ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full rounded-full"
                        disabled={downloadingKey !== null}
                        onClick={() =>
                          handleDownloadPdfTemplate(
                            fmt.pdfTemplateKey!,
                            fmt.title
                          )
                        }
                      >
                        {isBusy ? (
                          <Loader2
                            className="size-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <FileDown className="size-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isBusy ? "Generando PDF..." : "Descargar PDF"}
                        </span>
                      </Button>
                    ) : fmt.fileUrl ? (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="w-full rounded-full"
                      >
                        <a
                          href={fmt.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink
                            className="size-3.5"
                            aria-hidden="true"
                          />
                          <span>Abrir formato</span>
                        </a>
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

/* ==================== TAB 5: LOGOS Y LINEAMIENTOS DE MARCA ==================== */

export function InternshipBrandGuidelinesTab({
  brandAssets,
}: {
  brandAssets: InternshipBrandAssetItem[];
}) {
  const [copiedHex, setCopiedHex] = React.useState<string | null>(null);

  const handleCopyHex = React.useCallback(async (hex: string, name: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      toast.success(`Color ${name} (${hex}) copiado al portapapeles.`);
      window.setTimeout(() => {
        setCopiedHex((prev) => (prev === hex ? null : prev));
      }, 1800);
    } catch {
      toast.error("No se pudo copiar el código de color.");
    }
  }, []);

  if (brandAssets.length === 0) {
    return (
      <div className="siga-glass-surface rounded-[24px] border p-8">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Palette className="size-5" aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Lineamientos de marca no disponibles</EmptyTitle>
            <EmptyDescription>
              Aún no se han cargado los logotipos oficiales en el catálogo de
              identidad institucional.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Logotipos Oficiales y Lineamientos de Uso (Brand Guidelines)
          </h2>
          <p className="text-sm text-muted-foreground">
            Descarga los emblemas autorizados de la E.T.C. &ldquo;Andrés
            Bello&rdquo; y del Ministerio del Poder Popular para la Educación
            (MPPE) para tu carátula, portada y láminas de defensa, respetando su
            proporción y colores originales.
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {brandAssets.map((asset) => {
          const filename = `${asset.slug}.${asset.fileFormat.toLowerCase()}`;
          return (
            <article
              key={asset.id}
              className="siga-glass-surface flex flex-col justify-between gap-5 rounded-[24px] border p-5"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Badge
                      variant="outline"
                      className="rounded-full border-primary/30 bg-primary/10 text-[11px] text-primary dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200"
                    >
                      {BRAND_CATEGORY_LABELS[asset.assetCategory]}
                    </Badge>
                    <h3 className="mt-2 text-base font-semibold text-foreground">
                      {asset.variantLabel}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {asset.entityName}
                    </p>
                  </div>
                  <Badge
                    variant="secondary"
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  >
                    {asset.fileFormat}
                  </Badge>
                </div>

                {/* Marco de previsualización limpio sobre fondo claro neutro */}
                <div className="flex h-36 items-center justify-center rounded-2xl border border-border/70 bg-white/95 p-5 shadow-inner dark:bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset.fileUrl}
                    alt={`${asset.entityName} — ${asset.variantLabel}`}
                    className="max-h-24 max-w-full object-contain"
                  />
                </div>

                <div className="space-y-2 text-xs">
                  <p className="text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      Ubicación sugerida:{" "}
                    </span>
                    {asset.recommendedPlacement}
                  </p>
                  {asset.typographyNotes ? (
                    <p className="text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        Tipografía y membrete:{" "}
                      </span>
                      {asset.typographyNotes}
                    </p>
                  ) : null}
                </div>

                {/* Paleta de colores con copia rápida */}
                {asset.palette.length > 0 ? (
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                      Paleta oficial (clic para copiar HEX)
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {asset.palette.map((swatch) => {
                        const isCopied = copiedHex === swatch.hex;
                        return (
                          <button
                            key={`${asset.id}-${swatch.hex}`}
                            type="button"
                            onClick={() =>
                              handleCopyHex(swatch.hex, swatch.name)
                            }
                            title={`${swatch.name} — ${swatch.usage}`}
                            className="siga-glass-inner inline-flex cursor-pointer items-center gap-2 rounded-full border px-2.5 py-1 text-xs transition-colors hover:border-primary/45"
                          >
                            <span
                              aria-hidden="true"
                              className="size-3.5 shrink-0 rounded-full border border-black/15"
                              style={{ backgroundColor: swatch.hex }}
                            />
                            <span className="font-medium text-foreground">
                              {swatch.name}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {swatch.hex}
                            </span>
                            {isCopied ? (
                              <Check
                                className="size-3 text-emerald-600"
                                aria-hidden="true"
                              />
                            ) : (
                              <Copy
                                className="size-3 text-muted-foreground"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {/* Do's y Don'ts */}
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-3.5">
                    <p className="text-[11px] font-semibold tracking-[0.12em] text-emerald-700 uppercase dark:text-emerald-300">
                      Uso correcto
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-foreground/90">
                      {asset.usageDos.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <CheckCircle2
                            className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-rose-500/25 bg-rose-500/8 p-3.5">
                    <p className="text-[11px] font-semibold tracking-[0.12em] text-rose-700 uppercase dark:text-rose-300">
                      Qué evitar
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-foreground/90">
                      {asset.usageDonts.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <XCircle
                            className="mt-0.5 size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end border-t border-border/60 pt-3">
                <Button asChild size="sm" className="rounded-full">
                  <a href={asset.fileUrl} download={filename}>
                    <Download className="size-3.5" aria-hidden="true" />
                    <span>Descargar logotipo ({asset.fileFormat})</span>
                  </a>
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
