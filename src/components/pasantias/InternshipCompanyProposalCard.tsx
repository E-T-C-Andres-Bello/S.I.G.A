"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Loader2,
  PencilLine,
  Send,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitInternshipCompanyProposalAction } from "@/features/pasantias/student-internship-actions";
import type {
  InternshipCompanyItem,
  InternshipCompanyProposalItem,
} from "@/features/pasantias/student-internship-data";
import {
  INTERNSHIP_PROPOSAL_STATUS_LABELS,
  INTERNSHIP_SECTOR_LABELS,
  INTERNSHIP_SECTORS,
  type InternshipSector,
} from "@/lib/validators/pasantias";

function formatDateVe(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dt);
}

function getProposalBadgeClass(
  status: InternshipCompanyProposalItem["status"]
) {
  switch (status) {
    case "approved":
      return "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
    case "changes_requested":
      return "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300";
    case "rejected":
      return "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300";
    default:
      return "border-primary/35 bg-primary/10 text-primary dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-200";
  }
}

function inferDefaultSector(mencionCode: string | null): InternshipSector {
  const code = (mencionCode ?? "").toUpperCase();
  if (code.includes("ADU")) return "aduanas";
  if (code.includes("TUR")) return "turismo";
  return "telematica";
}

export function InternshipCompanyProposalCard({
  companies,
  proposals,
  studentMencionCode,
  onOpenDirectory,
  onOpenGuides,
}: {
  companies: InternshipCompanyItem[];
  proposals: InternshipCompanyProposalItem[];
  studentMencionCode: string | null;
  onOpenDirectory: () => void;
  onOpenGuides: () => void;
}) {
  const router = useRouter();
  const openProposal =
    proposals.find(
      (p) => p.status === "pending_review" || p.status === "changes_requested"
    ) ?? null;
  const pastProposals = proposals.filter((p) => p.id !== openProposal?.id);

  const [editing, setEditing] = React.useState(!openProposal);

  React.useEffect(() => {
    setEditing(!openProposal);
  }, [openProposal]);

  const [mode, setMode] = React.useState<"custom" | "directory">(
    openProposal?.existingCompanyId ? "directory" : "custom"
  );
  const [existingCompanyId, setExistingCompanyId] = React.useState<string>(
    openProposal?.existingCompanyId ?? companies[0]?.id ?? ""
  );
  const [companyBusinessName, setCompanyBusinessName] = React.useState(
    openProposal?.companyBusinessName ?? ""
  );
  const [companyRif, setCompanyRif] = React.useState(
    openProposal?.companyRif ?? ""
  );
  const [companySector, setCompanySector] = React.useState<InternshipSector>(
    openProposal?.companySector ?? inferDefaultSector(studentMencionCode)
  );
  const [companyParishZone, setCompanyParishZone] = React.useState(
    openProposal?.companyParishZone ?? ""
  );
  const [companyAddress, setCompanyAddress] = React.useState(
    openProposal?.companyAddress ?? ""
  );
  const [companyContactName, setCompanyContactName] = React.useState(
    openProposal?.companyContactName ?? ""
  );
  const [companyContactEmail, setCompanyContactEmail] = React.useState(
    openProposal?.companyContactEmail ?? ""
  );
  const [companyContactPhone, setCompanyContactPhone] = React.useState(
    openProposal?.companyContactPhone ?? ""
  );
  const [departmentName, setDepartmentName] = React.useState(
    openProposal?.departmentName ?? ""
  );
  const [companyTutorName, setCompanyTutorName] = React.useState(
    openProposal?.companyTutorName ?? ""
  );
  const [companyTutorRole, setCompanyTutorRole] = React.useState(
    openProposal?.companyTutorRole ?? ""
  );
  const [companyTutorEmail, setCompanyTutorEmail] = React.useState(
    openProposal?.companyTutorEmail ?? ""
  );
  const [companyTutorPhone, setCompanyTutorPhone] = React.useState(
    openProposal?.companyTutorPhone ?? ""
  );
  const [proposedStartDate, setProposedStartDate] = React.useState(
    openProposal?.proposedStartDate ?? ""
  );
  const [proposedEndDate, setProposedEndDate] = React.useState(
    openProposal?.proposedEndDate ?? ""
  );
  const [studentNotes, setStudentNotes] = React.useState(
    openProposal?.studentNotes ?? ""
  );

  const [submitting, setSubmitting] = React.useState(false);
  const submittingRef = React.useRef(false);

  const selectedDirectoryCompany = React.useMemo(
    () => companies.find((c) => c.id === existingCompanyId) ?? null,
    [companies, existingCompanyId]
  );

  const hydrateFromOpenProposal = React.useCallback(() => {
    if (!openProposal) return;
    setMode(openProposal.existingCompanyId ? "directory" : "custom");
    setExistingCompanyId(
      openProposal.existingCompanyId ?? companies[0]?.id ?? ""
    );
    setCompanyBusinessName(openProposal.companyBusinessName);
    setCompanyRif(openProposal.companyRif);
    setCompanySector(openProposal.companySector);
    setCompanyParishZone(openProposal.companyParishZone);
    setCompanyAddress(openProposal.companyAddress);
    setCompanyContactName(openProposal.companyContactName);
    setCompanyContactEmail(openProposal.companyContactEmail ?? "");
    setCompanyContactPhone(openProposal.companyContactPhone ?? "");
    setDepartmentName(openProposal.departmentName);
    setCompanyTutorName(openProposal.companyTutorName);
    setCompanyTutorRole(openProposal.companyTutorRole ?? "");
    setCompanyTutorEmail(openProposal.companyTutorEmail ?? "");
    setCompanyTutorPhone(openProposal.companyTutorPhone ?? "");
    setProposedStartDate(openProposal.proposedStartDate);
    setProposedEndDate(openProposal.proposedEndDate);
    setStudentNotes(openProposal.studentNotes ?? "");
    setEditing(true);
  }, [companies, openProposal]);

  const handleSubmit = React.useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);

      try {
        const res = await submitInternshipCompanyProposalAction({
          mode,
          existingCompanyId: mode === "directory" ? existingCompanyId || null : null,
          companyBusinessName,
          companyRif,
          companySector,
          companyParishZone,
          companyAddress,
          companyContactName,
          companyContactEmail,
          companyContactPhone,
          departmentName,
          companyTutorName,
          companyTutorRole,
          companyTutorEmail,
          companyTutorPhone,
          proposedStartDate,
          proposedEndDate,
          studentNotes,
        });

        if (!res.ok) {
          toast.error(res.message);
          return;
        }

        toast.success(
          res.data.isUpdate
            ? "Postulación actualizada y reenviada a Coordinación de Pasantías."
            : "Postulación enviada. Coordinación de Pasantías recibió la notificación para revisarla."
        );
        setEditing(false);
        router.refresh();
      } catch {
        toast.error("No se pudo enviar la postulación. Intenta nuevamente.");
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [
      companyAddress,
      companyBusinessName,
      companyContactEmail,
      companyContactName,
      companyContactPhone,
      companyParishZone,
      companyRif,
      companySector,
      companyTutorEmail,
      companyTutorName,
      companyTutorPhone,
      companyTutorRole,
      departmentName,
      existingCompanyId,
      mode,
      proposedEndDate,
      proposedStartDate,
      router,
      studentNotes,
    ]
  );

  return (
    <div className="space-y-5">
      {/* Estado actual cuando ya existe una postulación abierta */}
      {openProposal && !editing ? (
        <section className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={cn(
                    "rounded-full px-3 py-0.5 text-[11px] font-semibold",
                    getProposalBadgeClass(openProposal.status)
                  )}
                >
                  {openProposal.status === "changes_requested" ? (
                    <AlertCircle
                      className="mr-1 size-3"
                      aria-hidden="true"
                    />
                  ) : (
                    <Clock3 className="mr-1 size-3" aria-hidden="true" />
                  )}
                  {INTERNSHIP_PROPOSAL_STATUS_LABELS[openProposal.status] ??
                    openProposal.status}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  Actualizada el {formatDateVe(openProposal.updatedAt)}
                </span>
              </div>

              <h2 className="mt-2.5 text-lg font-semibold tracking-tight text-foreground">
                {openProposal.companyBusinessName}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                RIF {openProposal.companyRif} ·{" "}
                {INTERNSHIP_SECTOR_LABELS[openProposal.companySector]} ·{" "}
                {openProposal.companyParishZone}
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-fit rounded-full"
              onClick={hydrateFromOpenProposal}
            >
              <PencilLine className="size-3.5" aria-hidden="true" />
              <span>Editar postulación</span>
            </Button>
          </div>

          {openProposal.adminFeedback ? (
            <div className="mt-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-foreground">
              <p className="font-semibold text-amber-800 dark:text-amber-300">
                Observaciones de Coordinación de Pasantías
              </p>
              <p className="mt-1 leading-relaxed">{openProposal.adminFeedback}</p>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs text-foreground/90">
              Tu postulación ya fue notificada a la Coordinación de Pasantías y
              Dirección. Al ser aprobada se formalizará tu empresa, se asignará
              tu tutor académico y se habilitará tu bitácora semanal de 1440 h.
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="siga-glass-inner rounded-2xl border p-3.5 text-xs">
              <p className="text-[10.5px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                Área / Departamento
              </p>
              <p className="mt-1 font-semibold text-foreground">
                {openProposal.departmentName}
              </p>
              <p className="mt-1 text-muted-foreground">
                {openProposal.companyAddress}
              </p>
            </div>

            <div className="siga-glass-inner rounded-2xl border p-3.5 text-xs">
              <p className="text-[10.5px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                Tutor Empresarial
              </p>
              <p className="mt-1 font-semibold text-foreground">
                {openProposal.companyTutorName}
              </p>
              {openProposal.companyTutorRole ? (
                <p className="text-muted-foreground">
                  {openProposal.companyTutorRole}
                </p>
              ) : null}
              {openProposal.companyTutorEmail ? (
                <p className="mt-1 truncate text-muted-foreground">
                  {openProposal.companyTutorEmail}
                </p>
              ) : null}
              {openProposal.companyTutorPhone ? (
                <p className="tabular-nums text-muted-foreground">
                  {openProposal.companyTutorPhone}
                </p>
              ) : null}
            </div>

            <div className="siga-glass-inner rounded-2xl border p-3.5 text-xs">
              <p className="text-[10.5px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                Período tentativo
              </p>
              <p className="mt-1 flex items-center gap-1.5 font-semibold tabular-nums text-foreground">
                <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
                {formatDateVe(openProposal.proposedStartDate)} –{" "}
                {formatDateVe(openProposal.proposedEndDate)}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                <UserRound className="size-3.5 shrink-0" aria-hidden="true" />
                Contacto: {openProposal.companyContactName}
              </p>
            </div>
          </div>

          {openProposal.studentNotes ? (
            <p className="mt-3 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">
                Notas enviadas:{" "}
              </span>
              {openProposal.studentNotes}
            </p>
          ) : null}
        </section>
      ) : (
        /* Formulario para postular empresa (nueva o del directorio) */
        <section className="siga-glass-surface rounded-[24px] border p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Building2
                  className="size-5 text-primary dark:text-sky-300"
                  aria-hidden="true"
                />
                <h2 className="text-lg font-semibold tracking-tight text-foreground">
                  {openProposal
                    ? "Actualizar postulación de empresa"
                    : "Postular empresa para tu Práctica Profesional"}
                </h2>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Registra los datos de la empresa donde realizarás tus 1440 horas
                (una que conseguiste por tu cuenta o una del directorio
                conveniado). La solicitud llegará directamente a Coordinación de
                Pasantías para su aprobación y asignación de tutor académico.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {openProposal ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="rounded-full text-xs"
                  onClick={() => setEditing(false)}
                >
                  Cancelar edición
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-full text-xs"
                    onClick={onOpenDirectory}
                  >
                    Ver directorio
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-full text-xs"
                    onClick={onOpenGuides}
                  >
                    Descargar planilla PDF
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Selector de modalidad: empresa nueva vs directorio */}
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode("custom")}
              className={cn(
                "cursor-pointer rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
                mode === "custom"
                  ? "border-primary/40 bg-primary text-primary-foreground"
                  : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
              )}
            >
              Registrar empresa nueva que conseguí
            </button>
            {companies.length > 0 ? (
              <button
                type="button"
                onClick={() => setMode("directory")}
                className={cn(
                  "cursor-pointer rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
                  mode === "directory"
                    ? "border-primary/40 bg-primary text-primary-foreground"
                    : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
                )}
              >
                Elegir del directorio conveniado ({companies.length})
              </button>
            ) : null}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-6">
            {/* Bloque 1: Datos de la Empresa */}
            <div className="space-y-4">
              <h3 className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                1. Datos de la empresa receptora
              </h3>

              {mode === "directory" ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="dir-company-select" className="text-xs">
                      Empresa conveniada *
                    </Label>
                    <select
                      id="dir-company-select"
                      required
                      disabled={submitting}
                      value={existingCompanyId}
                      onChange={(e) => setExistingCompanyId(e.target.value)}
                      className="h-10 w-full rounded-xl border border-input bg-background/80 px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <option value="">Selecciona una empresa...</option>
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.businessName} · RIF {c.rif} ({c.parishZone})
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedDirectoryCompany ? (
                    <div className="siga-glass-inner rounded-2xl border p-3.5 text-xs text-muted-foreground">
                      <p className="font-semibold text-foreground">
                        {selectedDirectoryCompany.businessName} · RIF{" "}
                        {selectedDirectoryCompany.rif}
                      </p>
                      <p className="mt-1">
                        {
                          INTERNSHIP_SECTOR_LABELS[
                            selectedDirectoryCompany.sector
                          ]
                        }{" "}
                        · {selectedDirectoryCompany.parishZone} —{" "}
                        {selectedDirectoryCompany.address}
                      </p>
                      <p className="mt-1">
                        Contacto: {selectedDirectoryCompany.contactName}
                        {selectedDirectoryCompany.contactEmail
                          ? ` (${selectedDirectoryCompany.contactEmail})`
                          : ""}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                    <Label htmlFor="prop-business-name" className="text-xs">
                      Razón social / Nombre de la empresa *
                    </Label>
                    <Input
                      id="prop-business-name"
                      required
                      disabled={submitting}
                      value={companyBusinessName}
                      onChange={(e) => setCompanyBusinessName(e.target.value)}
                      placeholder="Ej. Soluciones Tecnológicas Guayana, C.A."
                      className="h-10 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prop-rif" className="text-xs">
                      RIF de la empresa *
                    </Label>
                    <Input
                      id="prop-rif"
                      required
                      disabled={submitting}
                      value={companyRif}
                      onChange={(e) => setCompanyRif(e.target.value)}
                      placeholder="Ej. J-304567890"
                      className="h-10 rounded-xl uppercase"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prop-sector" className="text-xs">
                      Sector productivo *
                    </Label>
                    <select
                      id="prop-sector"
                      required
                      disabled={submitting}
                      value={companySector}
                      onChange={(e) =>
                        setCompanySector(e.target.value as InternshipSector)
                      }
                      className="h-10 w-full rounded-xl border border-input bg-background/80 px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      {INTERNSHIP_SECTORS.map((sec) => (
                        <option key={sec} value={sec}>
                          {INTERNSHIP_SECTOR_LABELS[sec]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prop-zone" className="text-xs">
                      Parroquia / Zona *
                    </Label>
                    <Input
                      id="prop-zone"
                      required
                      disabled={submitting}
                      value={companyParishZone}
                      onChange={(e) => setCompanyParishZone(e.target.value)}
                      placeholder="Ej. Unare II / Alta Vista / Zona Industrial Matanzas"
                      className="h-10 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="prop-address" className="text-xs">
                      Dirección física completa *
                    </Label>
                    <Input
                      id="prop-address"
                      required
                      disabled={submitting}
                      value={companyAddress}
                      onChange={(e) => setCompanyAddress(e.target.value)}
                      placeholder="Av., calle, edificio o centro empresarial, Ciudad Guayana, Estado Bolívar"
                      className="h-10 rounded-xl"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prop-contact-name" className="text-xs">
                      Persona de contacto (RRHH o Gerencia) *
                    </Label>
                    <Input
                      id="prop-contact-name"
                      required
                      disabled={submitting}
                      value={companyContactName}
                      onChange={(e) => setCompanyContactName(e.target.value)}
                      placeholder="Nombre y apellido"
                      className="h-10 rounded-xl"
                    />
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="prop-contact-email" className="text-xs">
                        Correo de contacto
                      </Label>
                      <Input
                        id="prop-contact-email"
                        type="email"
                        disabled={submitting}
                        value={companyContactEmail}
                        onChange={(e) => setCompanyContactEmail(e.target.value)}
                        placeholder="rrhh@empresa.com"
                        className="h-10 rounded-xl"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="prop-contact-phone" className="text-xs">
                        Teléfono de contacto
                      </Label>
                      <Input
                        id="prop-contact-phone"
                        type="tel"
                        disabled={submitting}
                        value={companyContactPhone}
                        onChange={(e) => setCompanyContactPhone(e.target.value)}
                        placeholder="0286-0000000 / 0414-..."
                        className="h-10 rounded-xl"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bloque 2: Departamento, Tutor Empresarial y Fechas */}
            <div className="space-y-4 border-t border-border/60 pt-5">
              <h3 className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                2. Área de trabajo, tutor empresarial y fechas tentativas
              </h3>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="prop-dept" className="text-xs">
                    Departamento o área donde harás pasantías *
                  </Label>
                  <Input
                    id="prop-dept"
                    required
                    disabled={submitting}
                    value={departmentName}
                    onChange={(e) => setDepartmentName(e.target.value)}
                    placeholder="Ej. Soporte Técnico y Redes / Operaciones Aduaneras"
                    className="h-10 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prop-tutor-name" className="text-xs">
                    Nombre del Tutor Empresarial *
                  </Label>
                  <Input
                    id="prop-tutor-name"
                    required
                    disabled={submitting}
                    value={companyTutorName}
                    onChange={(e) => setCompanyTutorName(e.target.value)}
                    placeholder="Ing. / Lic. Nombre y Apellido"
                    className="h-10 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prop-tutor-role" className="text-xs">
                    Cargo del Tutor Empresarial
                  </Label>
                  <Input
                    id="prop-tutor-role"
                    disabled={submitting}
                    value={companyTutorRole}
                    onChange={(e) => setCompanyTutorRole(e.target.value)}
                    placeholder="Ej. Jefe de Tecnología / Coordinador de Operaciones"
                    className="h-10 rounded-xl"
                  />
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="prop-tutor-email" className="text-xs">
                      Correo del Tutor Empresarial
                    </Label>
                    <Input
                      id="prop-tutor-email"
                      type="email"
                      disabled={submitting}
                      value={companyTutorEmail}
                      onChange={(e) => setCompanyTutorEmail(e.target.value)}
                      placeholder="tutor@empresa.com"
                      className="h-10 rounded-xl"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prop-tutor-phone" className="text-xs">
                      Teléfono del Tutor
                    </Label>
                    <Input
                      id="prop-tutor-phone"
                      type="tel"
                      disabled={submitting}
                      value={companyTutorPhone}
                      onChange={(e) => setCompanyTutorPhone(e.target.value)}
                      placeholder="0414-0000000"
                      className="h-10 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prop-start" className="text-xs">
                    Fecha tentativa de inicio *
                  </Label>
                  <Input
                    id="prop-start"
                    type="date"
                    required
                    disabled={submitting}
                    value={proposedStartDate}
                    onChange={(e) => setProposedStartDate(e.target.value)}
                    className="h-10 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="prop-end" className="text-xs">
                    Fecha tentativa de culminación *
                  </Label>
                  <Input
                    id="prop-end"
                    type="date"
                    required
                    disabled={submitting}
                    value={proposedEndDate}
                    onChange={(e) => setProposedEndDate(e.target.value)}
                    className="h-10 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="prop-notes" className="text-xs">
                    Observaciones o información adicional (opcional)
                  </Label>
                  <Textarea
                    id="prop-notes"
                    rows={3}
                    maxLength={800}
                    disabled={submitting}
                    value={studentNotes}
                    onChange={(e) => setStudentNotes(e.target.value)}
                    placeholder="Indica si ya tienes carta de aceptación física, horario acordado (ej. lunes a viernes 8:00 a. m. a 4:00 p. m.) o algún dato útil para Coordinación..."
                    className="rounded-xl text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
              <p className="text-xs text-muted-foreground">
                Al enviar, Coordinación de Pasantías y Dirección recibirán el
                aviso en S.I.G.A. para validar tu solicitud.
              </p>
              <Button
                type="submit"
                disabled={submitting}
                className="rounded-full px-5"
              >
                {submitting ? (
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Send className="size-4" aria-hidden="true" />
                )}
                <span>
                  {openProposal
                    ? "Guardar y reenviar a Coordinación"
                    : "Enviar postulación a Coordinación"}
                </span>
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* Historial de postulaciones anteriores (si existieran) */}
      {pastProposals.length > 0 ? (
        <section className="siga-glass-surface rounded-[24px] border p-5">
          <h3 className="text-sm font-semibold text-foreground">
            Historial de postulaciones anteriores ({pastProposals.length})
          </h3>
          <div className="mt-3 space-y-2.5">
            {pastProposals.map((item) => (
              <div
                key={item.id}
                className="siga-glass-inner flex flex-col gap-1.5 rounded-2xl border p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">
                    {item.companyBusinessName} (RIF {item.companyRif})
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[10.5px]",
                      getProposalBadgeClass(item.status)
                    )}
                  >
                    {item.status === "approved" ? (
                      <CheckCircle2
                        className="mr-1 size-3"
                        aria-hidden="true"
                      />
                    ) : null}
                    {INTERNSHIP_PROPOSAL_STATUS_LABELS[item.status] ??
                      item.status}
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  Dpto. {item.departmentName} · Tutor: {item.companyTutorName} ·{" "}
                  Enviada el {formatDateVe(item.createdAt)}
                </p>
                {item.adminFeedback ? (
                  <p className="text-foreground/90">
                    <span className="font-semibold">Respuesta: </span>
                    {item.adminFeedback}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
