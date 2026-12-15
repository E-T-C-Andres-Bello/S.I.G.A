"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Plus,
  Send,
  Trash2,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { ROLE_HOME_PATH, ROLE_LABELS } from "@/components/dashboard/DashboardSidebar";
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
import { Textarea } from "@/components/ui/textarea";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import {
  createMentionLabScenarioAction,
  deleteMentionLabScenarioAction,
  evaluateMentionLabSubmissionAction,
  submitMentionLabAttemptAction,
} from "@/features/aula-virtual/mention-labs-actions";
import type { MentionLabWorkspaceData } from "@/features/aula-virtual/mention-labs-service";
import {
  LAB_TOOL_TYPE_LABELS,
  type LabToolType,
} from "@/features/menciones/coordinacion-schemas";
import type { InstitutionalRoleCode } from "@/lib/auth/roles-catalog";
import { cn } from "@/lib/utils";

interface MentionLabWorkspaceViewProps {
  data: MentionLabWorkspaceData;
  primaryRole: InstitutionalRoleCode;
}

function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}

function computeIpv4Cidr(ipStr: string, prefixNum: number): string | null {
  const parts = ipStr.trim().split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  const prefix = Math.max(1, Math.min(32, Math.trunc(prefixNum)));
  const ipInt =
    (((nums[0] << 24) | (nums[1] << 16) | (nums[2] << 8) | nums[3]) >>> 0);
  const maskInt = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const netInt = (ipInt & maskInt) >>> 0;
  const bcastInt = (netInt | (~maskInt >>> 0)) >>> 0;
  const toDots = (v: number) =>
    `${(v >>> 24) & 255}.${(v >>> 16) & 255}.${(v >>> 8) & 255}.${v & 255}`;
  const usable = prefix >= 31 ? (prefix === 32 ? 1 : 2) : Math.pow(2, 32 - prefix) - 2;
  return `Red: ${toDots(netInt)}/${prefix} | Máscara: ${toDots(maskInt)} | Broadcast: ${toDots(bcastInt)} | Hosts utilizables: ${usable}`;
}

export function MentionLabWorkspaceView({
  data,
  primaryRole,
}: MentionLabWorkspaceViewProps) {
  const router = useRouter();
  const submitLockRef = useRef(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [selectedTool, setSelectedTool] = useState<LabToolType | "all">("all");

  // Teacher scenario creation form
  const [newTool, setNewTool] = useState<LabToolType>(data.allowedTools[0]);
  const [newGrade, setNewGrade] = useState("4");
  const [newTitle, setNewTitle] = useState("");
  const [newInstructions, setNewInstructions] = useState("");
  const [newEvalItemId, setNewEvalItemId] = useState("");

  // Student practice answer per scenario
  const [studentAnswers, setStudentAnswers] = useState<
    Record<string, { answer: string; notes: string }>
  >({});

  // Teacher evaluation draft per submission
  const [evalDrafts, setEvalDrafts] = useState<
    Record<string, { score: string; feedback: string }>
  >({});

  // Interactive Lab Tool Calculators (Telemática IPv4 / Aduanas CIF-FOB)
  const [cidrIp, setCidrIp] = useState("192.168.10.14");
  const [cidrPrefix, setCidrPrefix] = useState("26");
  const [fobVal, setFobVal] = useState("1200");
  const [freightVal, setFreightVal] = useState("180");
  const [insurVal, setInsurVal] = useState("24");
  const [tariffPct, setTariffPct] = useState("12");

  const cidrSummary = computeIpv4Cidr(cidrIp, Number(cidrPrefix) || 24);
  const cifTotal =
    (Number(fobVal) || 0) + (Number(freightVal) || 0) + (Number(insurVal) || 0);
  const tariffTotal = cifTotal * ((Number(tariffPct) || 0) / 100);

  const returnHref = ROLE_HOME_PATH[primaryRole] ?? "/docente";

  async function runLocked<T>(key: string, fn: () => Promise<T>): Promise<T | null> {
    if (submitLockRef.current) return null;
    submitLockRef.current = true;
    setBusyKey(key);
    try {
      return await fn();
    } finally {
      submitLockRef.current = false;
      setBusyKey(null);
    }
  }

  const filteredScenarios =
    selectedTool === "all"
      ? data.scenarios
      : data.scenarios.filter((s) => s.toolType === selectedTool);

  async function handleCreateScenario(e: React.FormEvent) {
    e.preventDefault();
    if (!data.mencionId) {
      toast.error("Mención no configurada en el catálogo actual.");
      return;
    }
    await runLocked("create-scenario", async () => {
      const res = await createMentionLabScenarioAction({
        slug: data.slug,
        mencionId: data.mencionId as string,
        gradeYear: Number(newGrade) || 4,
        toolType: newTool,
        title: newTitle,
        instructions: newInstructions,
        isBaseCatalog: false,
        evaluationItemId: newEvalItemId || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setNewTitle("");
      setNewInstructions("");
      setNewEvalItemId("");
      toast.success(res.message ?? "Escenario publicado.");
      router.refresh();
    });
  }

  async function handleStudentSubmit(scenarioId: string) {
    const draft = studentAnswers[scenarioId] ?? { answer: "", notes: "" };
    await runLocked(`submit-${scenarioId}`, async () => {
      const res = await submitMentionLabAttemptAction({
        slug: data.slug,
        scenarioId,
        answerText: draft.answer,
        toolNotes: draft.notes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setStudentAnswers((prev) => ({
        ...prev,
        [scenarioId]: { answer: "", notes: "" },
      }));
      toast.success(res.message ?? "Práctica enviada.");
      router.refresh();
    });
  }

  async function handleEvaluateSubmission(
    submissionId: string,
    enrollmentId: string,
    evaluationItemId: string | null,
    currentScore: number | null,
    currentFeedback: string | null
  ) {
    const draft = evalDrafts[submissionId] ?? {
      score: currentScore !== null ? String(currentScore) : "",
      feedback: currentFeedback ?? "",
    };
    const numeric = Number(draft.score);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > 20) {
      toast.error("Ingresa una calificación válida entre 0 y 20 puntos.");
      return;
    }
    await runLocked(`eval-${submissionId}`, async () => {
      const res = await evaluateMentionLabSubmissionAction({
        slug: data.slug,
        submissionId,
        enrollmentId,
        teacherScore: numeric,
        feedback: draft.feedback,
        evaluationItemId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message ?? "Calificación guardada.");
      router.refresh();
    });
  }

  return (
    <div className="siga-app-shell min-h-screen w-full bg-background text-foreground transition-colors duration-300">
      <header className="sticky top-0 z-40 px-4 pt-3 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-full border border-border bg-card px-3 py-2 shadow-[var(--fy-shadow)] sm:px-4">
          <div className="flex items-center gap-2">
            <Link
              href="/aula-virtual?seccion=labs"
              className="siga-ghost siga-focus inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Campus Virtual</span>
            </Link>
            {data.canManage ? (
              <div className="hidden items-center gap-1 sm:flex">
                {(["telematica", "aduanas", "turismo"] as const).map((slugItem) => (
                  <Link
                    key={slugItem}
                    href={`/aula-virtual/${slugItem}`}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors",
                      data.slug === slugItem
                        ? "bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {slugItem === "telematica"
                      ? "Telemática"
                      : slugItem === "aduanas"
                        ? "Aduanas"
                        : "Turismo"}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle className="siga-focus size-9 cursor-pointer border-border bg-muted text-foreground hover:bg-card" />
            <Link
              href={returnHref}
              className="siga-focus inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-muted px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-card"
            >
              <span className="hidden sm:inline">
                S.I.G.A. ({ROLE_LABELS[primaryRole]})
              </span>
              <span className="sm:hidden">S.I.G.A.</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8">
        <div className="space-y-5 rounded-[26px] bg-muted p-4 sm:p-6">
          {/* Cabecera */}
          <section className="siga-hero overflow-hidden rounded-[22px] p-6 sm:p-8">
            <div className="relative z-10">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="rounded-full border-white/25 bg-white/15 text-white">
                  Mención {data.mencionName}
                </Badge>
                <Badge className="rounded-full border-white/20 bg-black/20 text-white/90">
                  {data.canManage
                    ? "Gestión y Evaluación Docente"
                    : "Entorno Práctico Estudiantil"}
                </Badge>
              </div>
              <h1 className="mt-3 text-2xl font-semibold tracking-[-0.025em] text-white sm:text-3xl">
                {data.title}
              </h1>
              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-white/85 sm:text-sm">
                {data.subtitle}
              </p>
            </div>
          </section>

          {/* Filtros de Herramienta */}
          <div className="flex flex-wrap items-center gap-2 rounded-[18px] bg-card p-3 shadow-[var(--fy-shadow)]">
            <button
              type="button"
              onClick={() => setSelectedTool("all")}
              className={cn(
                "siga-focus cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                selectedTool === "all"
                  ? "siga-primary font-semibold"
                  : "text-muted-foreground hover:bg-muted"
              )}
            >
              Todas las herramientas ({data.scenarios.length})
            </button>
            {data.allowedTools.map((tool) => (
              <button
                key={tool}
                type="button"
                onClick={() => setSelectedTool(tool)}
                className={cn(
                  "siga-focus cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                  selectedTool === tool
                    ? "siga-primary font-semibold"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                {LAB_TOOL_TYPE_LABELS[tool]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            {/* Columna Izquierda: Escenarios Prácticos + Formulario Docente */}
            <div className="space-y-5 lg:col-span-7">
              {data.slug === "telematica" ? (
                <section className="space-y-2.5 rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
                  <h2 className="text-xs font-semibold text-foreground">
                    Simulador Rápido · Calculadora de Subredes IPv4 / CIDR
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={cidrIp}
                      onChange={(e) => setCidrIp(e.target.value)}
                      placeholder="192.168.10.14"
                      aria-label="Dirección IPv4"
                      className="h-8 w-44 rounded-xl bg-muted font-mono text-xs"
                    />
                    <span className="text-xs font-semibold text-muted-foreground">/</span>
                    <Input
                      type="number"
                      min={1}
                      max={32}
                      value={cidrPrefix}
                      onChange={(e) => setCidrPrefix(e.target.value)}
                      aria-label="Prefijo CIDR"
                      className="h-8 w-20 rounded-xl bg-muted font-mono text-xs tabular-nums"
                    />
                  </div>
                  <p className="rounded-xl bg-muted px-3 py-2 font-mono text-[11px] text-foreground">
                    {cidrSummary ?? "Ingresa una IPv4 válida (ej. 192.168.10.14) y prefijo 1–32."}
                  </p>
                </section>
              ) : null}

              {data.slug === "aduanas" ? (
                <section className="space-y-2.5 rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)]">
                  <h2 className="text-xs font-semibold text-foreground">
                    Simulador Rápido · Liquidación Aduanera CIF / FOB y Arancel
                  </h2>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[10px] text-muted-foreground">FOB (USD)</label>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={fobVal}
                        onChange={(e) => setFobVal(e.target.value)}
                        className="h-8 rounded-xl bg-muted text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-muted-foreground">Flete (USD)</label>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={freightVal}
                        onChange={(e) => setFreightVal(e.target.value)}
                        className="h-8 rounded-xl bg-muted text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-muted-foreground">Seguro (USD)</label>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={insurVal}
                        onChange={(e) => setInsurVal(e.target.value)}
                        className="h-8 rounded-xl bg-muted text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-muted-foreground">Alícuota %</label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={tariffPct}
                        onChange={(e) => setTariffPct(e.target.value)}
                        className="h-8 rounded-xl bg-muted text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <p className="rounded-xl bg-muted px-3 py-2 text-xs tabular-nums text-foreground">
                    Valor CIF: <strong>${cifTotal.toFixed(2)}</strong> · Arancel estimado: <strong>${tariffTotal.toFixed(2)}</strong> · Base + Arancel: <strong>${(cifTotal + tariffTotal).toFixed(2)}</strong>
                  </p>
                </section>
              ) : null}
              {data.canManage ? (
                <form
                  onSubmit={handleCreateScenario}
                  className="space-y-3 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]"
                >
                  <div className="flex items-center gap-2">
                    <Wrench className="size-4 text-[var(--fy-text)]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-foreground">
                      Publicar Nuevo Escenario Práctico
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <select
                      value={newTool}
                      onChange={(e) => setNewTool(e.target.value as LabToolType)}
                      aria-label="Herramienta de mención"
                      className="siga-focus h-9 rounded-xl border border-border bg-muted px-2.5 text-xs text-foreground sm:col-span-2"
                    >
                      {data.allowedTools.map((tool) => (
                        <option key={tool} value={tool}>
                          {LAB_TOOL_TYPE_LABELS[tool]}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newGrade}
                      onChange={(e) => setNewGrade(e.target.value)}
                      aria-label="Año técnico"
                      className="siga-focus h-9 rounded-xl border border-border bg-muted px-2.5 text-xs text-foreground"
                    >
                      {[1, 2, 3, 4, 5, 6].map((g) => (
                        <option key={g} value={g}>
                          {g}.º Año
                        </option>
                      ))}
                    </select>
                  </div>

                  <Input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Título del caso o práctica de laboratorio"
                    required
                    minLength={4}
                    className="h-9 rounded-xl bg-muted text-xs"
                  />

                  <Textarea
                    rows={3}
                    value={newInstructions}
                    onChange={(e) => setNewInstructions(e.target.value)}
                    placeholder="Consigna técnica, datos de entrada y resultado esperado..."
                    required
                    minLength={10}
                    className="rounded-xl bg-muted text-xs"
                  />

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      value={newEvalItemId}
                      onChange={(e) => setNewEvalItemId(e.target.value)}
                      aria-label="Vincular con planilla de notas"
                      className="siga-focus h-9 flex-1 rounded-xl border border-border bg-muted px-2.5 text-xs text-foreground"
                    >
                      <option value="">
                        Vincular calificación directa a planilla (opcional)
                      </option>
                      {data.evaluationItems.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.label}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyKey === "create-scenario"}
                      className="siga-primary h-9 shrink-0 rounded-full border-0 px-5 text-xs font-semibold"
                    >
                      <Plus className="mr-1.5 size-3.5" aria-hidden="true" />
                      Publicar Escenario
                    </Button>
                  </div>
                </form>
              ) : null}

              <section className="space-y-3 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)]">
                <h2 className="text-sm font-semibold text-foreground">
                  Escenarios y Prácticas Activas
                </h2>

                {filteredScenarios.length === 0 ? (
                  <Empty className="rounded-[16px] border border-dashed border-border bg-muted/40 py-10">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Cpu aria-hidden="true" />
                      </EmptyMedia>
                      <EmptyTitle className="text-sm">
                        Sin escenarios configurados en este filtro
                      </EmptyTitle>
                      <EmptyDescription className="text-xs">
                        {data.canManage
                          ? "Publica el primer ejercicio técnico para tus estudiantes."
                          : "Tu docente aún no ha publicado prácticas en esta herramienta."}
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="space-y-3">
                    {filteredScenarios.map((sc) => {
                      const draft = studentAnswers[sc.id] ?? {
                        answer: "",
                        notes: "",
                      };
                      return (
                        <article
                          key={sc.id}
                          className="rounded-[16px] border border-border bg-muted/35 p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge className="rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)] text-[10px]">
                                  {LAB_TOOL_TYPE_LABELS[sc.toolType]}
                                </Badge>
                                <Badge variant="outline" className="rounded-full text-[10px]">
                                  {sc.gradeYear}.º Año
                                </Badge>
                                {sc.evaluationItemLabel ? (
                                  <Badge variant="secondary" className="rounded-full text-[10px]">
                                    Planilla: {sc.evaluationItemLabel}
                                  </Badge>
                                ) : null}
                              </div>
                              <h3 className="mt-2 text-sm font-semibold text-foreground">
                                {sc.title}
                              </h3>
                            </div>

                            {data.canManage ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  runLocked(`del-sc-${sc.id}`, async () => {
                                    const res = await deleteMentionLabScenarioAction({
                                      slug: data.slug,
                                      scenarioId: sc.id,
                                    });
                                    if (res.ok) {
                                      toast.success(res.message ?? "Eliminado.");
                                      router.refresh();
                                    } else {
                                      toast.error(res.error);
                                    }
                                  })
                                }
                                className="h-7 rounded-full px-2 text-destructive hover:bg-destructive/10"
                                aria-label="Eliminar escenario"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            ) : null}
                          </div>

                          <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-foreground">
                            {sc.instructions}
                          </p>

                          {data.roleMode === "student" && data.studentEnrollmentId ? (
                            <div className="mt-3 space-y-2 border-t border-border pt-3">
                              <Textarea
                                rows={3}
                                value={draft.answer}
                                onChange={(e) =>
                                  setStudentAnswers((prev) => ({
                                    ...prev,
                                    [sc.id]: { ...draft, answer: e.target.value },
                                  }))
                                }
                                placeholder="Escribe aquí tu resolución técnica (consulta SQL, subredes, cálculo CIF/FOB o itinerario)..."
                                className="rounded-xl bg-card text-xs"
                              />
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <Input
                                  value={draft.notes}
                                  onChange={(e) =>
                                    setStudentAnswers((prev) => ({
                                      ...prev,
                                      [sc.id]: { ...draft, notes: e.target.value },
                                    }))
                                  }
                                  placeholder="Observaciones o supuestos técnicos (opcional)"
                                  className="h-9 rounded-xl bg-card text-xs"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={
                                    busyKey === `submit-${sc.id}` ||
                                    draft.answer.trim().length < 5
                                  }
                                  onClick={() => handleStudentSubmit(sc.id)}
                                  className="siga-primary h-9 shrink-0 rounded-full border-0 px-4 text-xs font-semibold"
                                >
                                  <Send className="mr-1.5 size-3.5" aria-hidden="true" />
                                  Enviar Práctica
                                </Button>
                              </div>
                            </div>
                          ) : null}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Columna Derecha: Entregas y Evaluación */}
            <aside className="space-y-4 rounded-[20px] bg-card p-5 shadow-[var(--fy-shadow)] lg:col-span-5">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                <h2 className="text-sm font-semibold text-foreground">
                  {data.canManage
                    ? "Ejecuciones Estudiantiles por Revisar"
                    : "Mis Ejecuciones Enviadas"}
                </h2>
                <Badge variant="outline" className="rounded-full text-[11px] tabular-nums">
                  {data.submissions.length}
                </Badge>
              </div>

              {data.submissions.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {data.canManage
                    ? "Aún no hay prácticas enviadas para esta mención."
                    : "Cuando envíes una práctica, aquí verás tu historial y la retroalimentación docente."}
                </p>
              ) : (
                <div className="space-y-3">
                  {data.submissions.map((sub) => {
                    const ed = evalDrafts[sub.id] ?? {
                      score:
                        sub.teacherScore !== null ? String(sub.teacherScore) : "",
                      feedback: sub.feedback ?? "",
                    };
                    return (
                      <div
                        key={sub.id}
                        className="space-y-2 rounded-[16px] border border-border bg-muted/35 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-foreground">
                              {sub.studentName} · {sub.sectionLabel}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {sub.scenarioTitle} · {formatShortDate(sub.submittedAt)}
                            </p>
                          </div>
                          {sub.teacherScore !== null ? (
                            <Badge className="rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)] text-xs tabular-nums">
                              <CheckCircle2 className="mr-1 size-3" aria-hidden="true" />
                              {sub.teacherScore.toFixed(1)} / 20
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="rounded-full text-[10px]">
                              Pendiente
                            </Badge>
                          )}
                        </div>

                        <p className="rounded-xl bg-card p-2.5 text-xs whitespace-pre-wrap text-foreground">
                          {sub.summaryText}
                        </p>

                        {sub.feedback && !data.canManage ? (
                          <p className="text-xs text-muted-foreground">
                            <span className="font-semibold text-foreground">
                              Retroalimentación:
                            </span>{" "}
                            {sub.feedback}
                          </p>
                        ) : null}

                        {data.canManage ? (
                          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-12">
                            <Input
                              type="number"
                              step="0.5"
                              min={0}
                              max={20}
                              value={ed.score}
                              onChange={(e) =>
                                setEvalDrafts((prev) => ({
                                  ...prev,
                                  [sub.id]: { ...ed, score: e.target.value },
                                }))
                              }
                              placeholder="0–20"
                              className="h-8 rounded-xl bg-card text-xs tabular-nums sm:col-span-3"
                            />
                            <Input
                              value={ed.feedback}
                              onChange={(e) =>
                                setEvalDrafts((prev) => ({
                                  ...prev,
                                  [sub.id]: { ...ed, feedback: e.target.value },
                                }))
                              }
                              placeholder="Observación técnica..."
                              className="h-8 rounded-xl bg-card text-xs sm:col-span-6"
                            />
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyKey === `eval-${sub.id}`}
                              onClick={() =>
                                handleEvaluateSubmission(
                                  sub.id,
                                  sub.enrollmentId,
                                  sub.evaluationItemId,
                                  sub.teacherScore,
                                  sub.feedback
                                )
                              }
                              className="siga-primary h-8 rounded-full border-0 text-xs sm:col-span-3"
                            >
                              Calificar
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
