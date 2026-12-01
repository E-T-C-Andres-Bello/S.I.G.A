"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileCheck2,
  GraduationCap,
  Link2,
  Loader2,
  QrCode,
  Search,
  Sparkles,
  Users,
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
import {
  createCompanyAction,
  createDirectPlacementAction,
  emitInternshipDocumentAction,
  generateMagicLinkAction,
  reviewProposalAction,
  toggleCompanyActiveAction,
} from "@/features/pasantias/coordinacion-actions";
import {
  COMPANY_SECTORS,
  COMPANY_SECTOR_LABELS,
  PLACEMENT_STATUS_LABELS,
  PROPOSAL_STATUS_LABELS,
  type CompanySector,
  type InternshipPlacementItem,
  type PasantiasCoordinacionData,
} from "@/features/pasantias/coordinacion-schemas";

type PasantiasTab = "pasantes" | "propuestas" | "empresas" | "documentos";

function computeMatchScore(
  mencionCode: string,
  companySector: CompanySector,
  slots: number
): number {
  const m = mencionCode.toUpperCase();
  let score = 55;
  if (
    (m.includes("TELEM") && companySector === "telematica") ||
    (m.includes("ADUANA") && companySector === "aduanas") ||
    (m.includes("TURIS") && companySector === "turismo")
  ) {
    score = 94;
  } else if (companySector === "administracion") {
    score = 78;
  }
  if (slots > 1) score = Math.min(99, score + 3);
  return score;
}

export function PasantiasCoordinacionView({
  data,
}: {
  data: PasantiasCoordinacionData;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<PasantiasTab>("pasantes");
  const [sectorFilter, setSectorFilter] = React.useState<"all" | CompanySector>(
    "all"
  );
  const [search, setSearch] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  // Modal Nueva Empresa
  const [companyOpen, setCompanyOpen] = React.useState(false);
  const [rif, setRif] = React.useState("");
  const [businessName, setBusinessName] = React.useState("");
  const [sector, setSector] = React.useState<CompanySector>("telematica");
  const [parishZone, setParishZone] = React.useState("Unare II, Puerto Ordaz");
  const [address, setAddress] = React.useState("");
  const [contactName, setContactName] = React.useState("");
  const [contactEmail, setContactEmail] = React.useState("");
  const [contactPhone, setContactPhone] = React.useState("");
  const [availableSlots, setAvailableSlots] = React.useState(2);

  // Modal Matchmaking / Asignación Directa
  const [matchOpen, setMatchOpen] = React.useState(false);
  const [matchEnrollmentId, setMatchEnrollmentId] = React.useState(
    data.unplacedStudents[0]?.enrollmentId ?? ""
  );
  const [matchCompanyId, setMatchCompanyId] = React.useState(
    data.companies[0]?.id ?? ""
  );
  const [matchTutorId, setMatchTutorId] = React.useState(
    data.tutors[0]?.id ?? ""
  );
  const [matchCompanyTutor, setMatchCompanyTutor] = React.useState("");
  const [matchCompanyTutorEmail, setMatchCompanyTutorEmail] =
    React.useState("");
  const [matchStart, setMatchStart] = React.useState("");
  const [matchEnd, setMatchEnd] = React.useState("");

  // Modal Magic Link
  const [magicTarget, setMagicTarget] =
    React.useState<InternshipPlacementItem | null>(null);
  const [magicEmail, setMagicEmail] = React.useState("");
  const [generatedUrl, setGeneratedUrl] = React.useState<string | null>(null);

  // Tutores seleccionados por propuesta
  const [proposalTutors, setProposalTutors] = React.useState<
    Record<string, string>
  >({});

  const selectedUnplaced = React.useMemo(
    () =>
      data.unplacedStudents.find((u) => u.enrollmentId === matchEnrollmentId) ??
      null,
    [data.unplacedStudents, matchEnrollmentId]
  );

  const rankedCompanies = React.useMemo(() => {
    return data.companies
      .filter((c) => c.isActive)
      .map((c) => ({
        ...c,
        score: selectedUnplaced
          ? computeMatchScore(
              selectedUnplaced.mencionCode,
              c.sector,
              c.availableSlots
            )
          : 75,
      }))
      .sort((a, b) => b.score - a.score);
  }, [data.companies, selectedUnplaced]);

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await createCompanyAction({
        rif,
        businessName,
        sector,
        parishZone,
        address,
        contactName,
        contactEmail,
        contactPhone,
        availableSlots,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setCompanyOpen(false);
      setRif("");
      setBusinessName("");
      setAddress("");
      setContactName("");
      setContactEmail("");
      setContactPhone("");
      toast.success("Empresa receptora registrada en el directorio.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCompany = async (companyId: string, isActive: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await toggleCompanyActiveAction({ companyId, isActive });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(isActive ? "Empresa activada." : "Empresa desactivada.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleReviewProposal = async (
    proposalId: string,
    decision: "approved" | "changes_requested" | "rejected"
  ) => {
    if (busy) return;
    const tutorId =
      proposalTutors[proposalId] ?? data.tutors[0]?.id ?? null;
    if (decision === "approved" && !tutorId) {
      toast.error("Selecciona un tutor académico para aprobar.");
      return;
    }
    setBusy(true);
    try {
      const res = await reviewProposalAction({
        proposalId,
        decision,
        academicTutorUserId: tutorId,
        aiMatchScore: 90,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(
        decision === "approved"
          ? "Propuesta aprobada y pasantía formalizada."
          : "Propuesta actualizada."
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDirectPlacement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const chosen = rankedCompanies.find((c) => c.id === matchCompanyId);
    setBusy(true);
    try {
      const res = await createDirectPlacementAction({
        enrollmentId: matchEnrollmentId,
        companyId: matchCompanyId,
        academicTutorUserId: matchTutorId,
        companyTutorName: matchCompanyTutor,
        companyTutorEmail: matchCompanyTutorEmail,
        startDate: matchStart,
        endDate: matchEnd,
        aiMatchScore: chosen?.score ?? 85,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setMatchOpen(false);
      setMatchCompanyTutor("");
      setMatchCompanyTutorEmail("");
      toast.success("Pasante ubicado con éxito.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleEmitDoc = async (
    placementId: string,
    documentType: "carta_postulacion_pasantia" | "carta_aceptacion_pasantia"
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await emitInternshipDocumentAction({
        placementId,
        documentType,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(
        `Carta emitida (${res.data?.verificationCode}). Verificable con QR.`
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!magicTarget || busy) return;
    setBusy(true);
    try {
      const res = await generateMagicLinkAction({
        placementId: magicTarget.id,
        tutorEmail: magicEmail,
        daysValid: 7,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      const fullUrl = `${window.location.origin}${res.data?.path ?? ""}`;
      setGeneratedUrl(fullUrl);
      toast.success("Enlace único de evaluación generado (válido por 7 días).");
    } finally {
      setBusy(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredCompanies = React.useMemo(() => {
    return data.companies.filter((c) => {
      if (sectorFilter !== "all" && c.sector !== sectorFilter) return false;
      if (q) {
        const hay = `${c.businessName} ${c.rif} ${c.parishZone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.companies, sectorFilter, q]);

  const filteredPlacements = React.useMemo(() => {
    return data.placements.filter((p) => {
      if (sectorFilter !== "all" && p.companySector !== sectorFilter) {
        return false;
      }
      if (q) {
        const hay = `${p.studentName} ${p.companyName} ${p.academicTutorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.placements, sectorFilter, q]);

  const pendingProposalsCount = data.proposals.filter(
    (p) => p.status === "pending_review"
  ).length;

  return (
    <div className="flex flex-col gap-5 pb-10">
      {/* Encabezado limpio estilo Fernly / Trámites */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Coordinación de Pasantías
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Vinculación empresarial de 6.º año, matchmaking inteligente, cartas
            con QR y evaluación externa
            {data.activeSchoolYearName ? ` · ${data.activeSchoolYearName}` : ""}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setCompanyOpen(true)}
            className="rounded-xl"
          >
            <Building2 className="size-4 text-primary" />
            <span>Nueva empresa</span>
          </Button>
          <Button
            type="button"
            disabled={
              data.unplacedStudents.length === 0 ||
              rankedCompanies.length === 0 ||
              data.tutors.length === 0
            }
            onClick={() => setMatchOpen(true)}
            className="rounded-xl"
          >
            <Sparkles className="size-4" />
            <span>Matchmaking y ubicar</span>
          </Button>
        </div>
      </header>

      {/* 4 Tarjetas KPI limpias */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <Card className="border-border/60 shadow-xs">
          <CardContent className="flex items-start justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Empresas aliadas
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {data.companies.filter((c) => c.isActive).length}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Directorio activo
              </p>
            </div>
            <Building2 className="size-4 text-primary" />
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-xs">
          <CardContent className="flex items-start justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Propuestas por revisar
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {pendingProposalsCount}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Postulaciones estudiantiles
              </p>
            </div>
            <ClipboardCheck className="size-4 text-amber-500" />
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-xs">
          <CardContent className="flex items-start justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Pasantes ubicados
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {data.placements.length}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {data.unplacedStudents.length} por ubicar
              </p>
            </div>
            <GraduationCap className="size-4 text-emerald-500" />
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-xs">
          <CardContent className="flex items-start justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Cartas QR emitidas
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {data.issuedDocuments.length}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Verificables en línea
              </p>
            </div>
            <QrCode className="size-4 text-sky-500" />
          </CardContent>
        </Card>
      </section>

      {/* Pestañas estilo Trámites + Filtros */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-muted/80 p-1">
          {(
            [
              {
                key: "pasantes",
                label: `Pasantes (${filteredPlacements.length})`,
                icon: Users,
              },
              {
                key: "propuestas",
                label: `Propuestas (${pendingProposalsCount})`,
                icon: ClipboardCheck,
              },
              {
                key: "empresas",
                label: `Empresas (${filteredCompanies.length})`,
                icon: Building2,
              },
              {
                key: "documentos",
                label: `Cartas QR (${data.issuedDocuments.length})`,
                icon: FileCheck2,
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

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sectorFilter}
            onChange={(e) =>
              setSectorFilter(e.target.value as "all" | CompanySector)
            }
            className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs text-foreground outline-none focus:border-primary"
          >
            <option value="all">Todos los sectores</option>
            {COMPANY_SECTORS.map((s) => (
              <option key={s} value={s}>
                {COMPANY_SECTOR_LABELS[s]}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar alumno o empresa..."
              className="h-9 rounded-xl pl-8 text-xs"
            />
          </div>
        </div>
      </div>

      {/* TAB 1: PASANTES UBICADOS */}
      {tab === "pasantes" && (
        <Card className="border-border/60 shadow-xs">
          <CardContent className="p-5 sm:p-6">
            {filteredPlacements.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/70 p-10 text-center text-sm text-muted-foreground">
                No hay pasantes ubicados registrados para este filtro.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredPlacements.map((pl) => (
                  <div
                    key={pl.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-border/60 bg-muted/30 p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-medium text-primary">
                            {pl.mencionName} ·{" "}
                            {PLACEMENT_STATUS_LABELS[pl.status] ?? pl.status}
                          </span>
                          <h3 className="mt-0.5 text-sm font-semibold text-foreground">
                            {pl.studentName}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {pl.companyName} · Tutor emp.: {pl.companyTutorName}
                          </p>
                        </div>
                        {pl.aiMatchScore !== null && (
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Match {Math.round(pl.aiMatchScore)}%
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                        <span className="rounded-lg border border-border/60 bg-background px-2.5 py-1">
                          Tutor acad.: {pl.academicTutorName}
                        </span>
                        <span className="rounded-lg border border-border/60 bg-background px-2.5 py-1">
                          Bitácoras: {pl.weeklyLogsCount}
                        </span>
                        <span className="rounded-lg border border-border/60 bg-background px-2.5 py-1">
                          Eval. Empresa:{" "}
                          {pl.companyEvalScore !== null
                            ? `${pl.companyEvalScore} pts`
                            : "Pendiente"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-border/50 pt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          handleEmitDoc(pl.id, "carta_postulacion_pasantia")
                        }
                        className="h-8 rounded-lg text-xs"
                      >
                        <QrCode className="size-3.5 text-primary" />
                        <span>Carta Postulación</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          handleEmitDoc(pl.id, "carta_aceptacion_pasantia")
                        }
                        className="h-8 rounded-lg text-xs"
                      >
                        <FileCheck2 className="size-3.5 text-emerald-600" />
                        <span>Carta Aceptación</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setMagicTarget(pl);
                          setMagicEmail(pl.companyTutorEmail ?? "");
                          setGeneratedUrl(null);
                        }}
                        className="h-8 rounded-lg text-xs"
                      >
                        <Link2 className="size-3.5" />
                        <span>Magic Link Tutor</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: PROPUESTAS DE ESTUDIANTES */}
      {tab === "propuestas" && (
        <Card className="border-border/60 shadow-xs">
          <CardContent className="p-5 sm:p-6">
            {data.proposals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/70 p-10 text-center text-sm text-muted-foreground">
                No hay propuestas de empresa enviadas por estudiantes.
              </div>
            ) : (
              <div className="space-y-3">
                {data.proposals.map((prop) => (
                  <div
                    key={prop.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-border/60 bg-muted/30 p-4 lg:flex-row lg:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">
                          {prop.studentName}
                        </span>
                        <span className="rounded-full border border-border/70 bg-background px-2.5 py-0.5 text-[11px] font-medium">
                          {prop.mencionName}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            prop.status === "approved"
                              ? "bg-emerald-500/15 text-emerald-700"
                              : prop.status === "pending_review"
                                ? "bg-amber-500/15 text-amber-700"
                                : "bg-rose-500/15 text-rose-700"
                          )}
                        >
                          {PROPOSAL_STATUS_LABELS[prop.status] ?? prop.status}
                        </span>
                      </div>
                      <p className="text-xs text-foreground">
                        Empresa: <strong>{prop.companyBusinessName}</strong> (
                        {prop.companyRif}) · {prop.companyParishZone}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Tutor empresarial: {prop.companyTutorName} · Del{" "}
                        {prop.proposedStartDate} al {prop.proposedEndDate}
                      </p>
                    </div>

                    {prop.status === "pending_review" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={
                            proposalTutors[prop.id] ?? data.tutors[0]?.id ?? ""
                          }
                          onChange={(e) =>
                            setProposalTutors((prev) => ({
                              ...prev,
                              [prop.id]: e.target.value,
                            }))
                          }
                          className="h-9 rounded-xl border border-border/70 bg-background px-3 text-xs outline-none"
                        >
                          {data.tutors.map((t) => (
                            <option key={t.id} value={t.id}>
                              Tutor: {t.fullName}
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            handleReviewProposal(prop.id, "approved")
                          }
                          className="rounded-xl"
                        >
                          Aprobar y formalizar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            handleReviewProposal(prop.id, "changes_requested")
                          }
                          className="rounded-xl"
                        >
                          Ajustes
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 3: CRM DE EMPRESAS */}
      {tab === "empresas" && (
        <Card className="border-border/60 shadow-xs">
          <CardContent className="p-5 sm:p-6">
            {filteredCompanies.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/70 p-10 text-center text-sm text-muted-foreground">
                No hay empresas registradas para este filtro.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredCompanies.map((comp) => (
                  <div
                    key={comp.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-border/60 bg-muted/30 p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full border border-border/70 bg-background px-2.5 py-0.5 text-[11px] font-medium">
                          {COMPANY_SECTOR_LABELS[comp.sector]}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            comp.isActive
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {comp.isActive ? "Activa" : "Inactiva"}
                        </span>
                      </div>
                      <h3 className="mt-2.5 text-sm font-semibold text-foreground">
                        {comp.businessName}
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        RIF {comp.rif} · {comp.parishZone}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Contacto: {comp.contactName}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-border/50 pt-3 text-xs">
                      <span className="text-muted-foreground">
                        Cupos: {comp.activePlacementsCount}/{comp.availableSlots}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          handleToggleCompany(comp.id, !comp.isActive)
                        }
                        className="h-7 rounded-lg text-[11px]"
                      >
                        {comp.isActive ? "Desactivar" : "Activar"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 4: CARTAS QR */}
      {tab === "documentos" && (
        <Card className="border-border/60 shadow-xs">
          <CardContent className="p-5 sm:p-6">
            <h2 className="text-base font-semibold text-foreground">
              Documentos de Pasantía con Verificación QR
            </h2>
            {data.issuedDocuments.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-border/70 p-8 text-center text-sm text-muted-foreground">
                Aún no se han emitido cartas de postulación o aceptación.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/60 text-muted-foreground">
                      <th className="py-2.5 pr-4 font-medium">Código QR</th>
                      <th className="py-2.5 pr-4 font-medium">Estudiante</th>
                      <th className="py-2.5 pr-4 font-medium">Documento</th>
                      <th className="py-2.5 font-medium text-right">
                        Verificar
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {data.issuedDocuments.map((d) => (
                      <tr key={d.id}>
                        <td className="py-3 pr-4 font-semibold text-primary">
                          {d.verificationCode}
                        </td>
                        <td className="py-3 pr-4 text-foreground">
                          {d.studentName}
                        </td>
                        <td className="py-3 pr-4 text-muted-foreground">
                          {d.documentType === "carta_postulacion_pasantia"
                            ? "Carta de Postulación"
                            : "Carta de Aceptación"}
                        </td>
                        <td className="py-3 text-right">
                          <Link
                            href={`/verificar?code=${encodeURIComponent(d.verificationCode)}`}
                            target="_blank"
                            className="inline-flex rounded-lg bg-primary/10 px-3 py-1 text-[11px] font-medium text-primary hover:bg-primary/20"
                          >
                            Portal público
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* MODAL NUEVA EMPRESA */}
      <Dialog open={companyOpen} onOpenChange={setCompanyOpen}>
        <DialogContent className="max-w-lg rounded-3xl border border-border/70 p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">
              Registrar Empresa Receptora
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Directorio de empresas aliadas de Ciudad Guayana.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCompany} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input
                required
                placeholder="RIF (ej. J301234567)"
                value={rif}
                onChange={(e) => setRif(e.target.value.toUpperCase())}
                className="h-9 text-xs uppercase"
              />
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value as CompanySector)}
                className="h-9 rounded-lg border border-border/70 bg-background px-3 text-xs outline-none"
              >
                {COMPANY_SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {COMPANY_SECTOR_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
            <Input
              required
              placeholder="Razón social"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="h-9 text-xs"
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                required
                placeholder="Zona (ej. Alta Vista)"
                value={parishZone}
                onChange={(e) => setParishZone(e.target.value)}
                className="h-9 text-xs"
              />
              <Input
                required
                type="number"
                min={1}
                max={50}
                placeholder="Cupos"
                value={availableSlots}
                onChange={(e) => setAvailableSlots(Number(e.target.value))}
                className="h-9 text-xs"
              />
            </div>
            <Input
              required
              placeholder="Dirección completa"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-9 text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <Input
                required
                placeholder="Contacto"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="h-9 text-xs"
              />
              <Input
                type="email"
                placeholder="Correo"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="h-9 text-xs"
              />
              <Input
                placeholder="Teléfono"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCompanyOpen(false)}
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
                <span>Guardar empresa</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL MATCHMAKING */}
      <Dialog open={matchOpen} onOpenChange={setMatchOpen}>
        <DialogContent className="max-w-lg rounded-3xl border border-border/70 p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">
              Matchmaking y Ubicación de Pasante
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Sugiere automáticamente las empresas con mayor afinidad por mención.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDirectPlacement} className="space-y-3">
            <select
              required
              value={matchEnrollmentId}
              onChange={(e) => setMatchEnrollmentId(e.target.value)}
              className="h-9 w-full rounded-lg border border-border/70 bg-background px-3 text-xs outline-none"
            >
              {data.unplacedStudents.map((u) => (
                <option key={u.enrollmentId} value={u.enrollmentId}>
                  {u.fullName} ({u.mencionName})
                </option>
              ))}
            </select>

            <select
              required
              value={matchCompanyId}
              onChange={(e) => setMatchCompanyId(e.target.value)}
              className="h-9 w-full rounded-lg border border-border/70 bg-background px-3 text-xs outline-none"
            >
              {rankedCompanies.map((c) => (
                <option key={c.id} value={c.id}>
                  [{c.score}% afinidad] {c.businessName} ·{" "}
                  {COMPANY_SECTOR_LABELS[c.sector]}
                </option>
              ))}
            </select>

            <select
              required
              value={matchTutorId}
              onChange={(e) => setMatchTutorId(e.target.value)}
              className="h-9 w-full rounded-lg border border-border/70 bg-background px-3 text-xs outline-none"
            >
              {data.tutors.map((t) => (
                <option key={t.id} value={t.id}>
                  Tutor académico: {t.fullName}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <Input
                required
                placeholder="Tutor empresarial"
                value={matchCompanyTutor}
                onChange={(e) => setMatchCompanyTutor(e.target.value)}
                className="h-9 text-xs"
              />
              <Input
                type="email"
                placeholder="Correo tutor empresarial"
                value={matchCompanyTutorEmail}
                onChange={(e) => setMatchCompanyTutorEmail(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Input
                required
                type="date"
                value={matchStart}
                onChange={(e) => setMatchStart(e.target.value)}
                className="h-9 text-xs"
              />
              <Input
                required
                type="date"
                value={matchEnd}
                onChange={(e) => setMatchEnd(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setMatchOpen(false)}
                className="rounded-xl text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={busy}
                className="rounded-xl text-xs"
              >
                Confirmar ubicación
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL MAGIC LINK */}
      <Dialog
        open={Boolean(magicTarget)}
        onOpenChange={(open) => !open && setMagicTarget(null)}
      >
        <DialogContent className="max-w-md rounded-3xl border border-border/70 p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">
              Enlace Único para Tutor Empresarial
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Permite evaluar al pasante en 2 minutos sin contraseña (1 solo uso,
              expira en 7 días).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGenerateMagicLink} className="space-y-3">
            <Input
              type="email"
              required
              placeholder="Correo del tutor empresarial"
              value={magicEmail}
              onChange={(e) => setMagicEmail(e.target.value)}
              className="h-9 text-xs"
            />
            {generatedUrl && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/40 p-3 text-xs">
                <span className="truncate text-primary">{generatedUrl}</span>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(generatedUrl);
                    toast.success("Enlace copiado al portapapeles.");
                  }}
                  className="h-7 shrink-0 rounded-lg text-[11px]"
                >
                  <Copy className="size-3" />
                  <span>Copiar</span>
                </Button>
              </div>
            )}
            <DialogFooter>
              <Button
                type="submit"
                disabled={busy}
                className="rounded-xl text-xs"
              >
                <CheckCircle2 className="size-3.5" />
                <span>Generar enlace</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
