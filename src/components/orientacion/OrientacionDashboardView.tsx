"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BellRing,
  Eye,
  FileLock2,
  HeartHandshake,
  Loader2,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { CountUp } from "@/components/dashboard/AppPrimitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  addOrientationFollowupAction,
  createOrientationRecordAction,
  readConfidentialNotesAction,
  resolveOrientationReferralAction,
  sendStudentCitationAction,
} from "@/features/orientacion/actions";
import {
  RECORD_CATEGORIES,
  RECORD_CATEGORY_LABELS,
  RECORD_STATUS_LABELS,
  RISK_LEVEL_LABELS,
  type AdminOrientationReferralItem,
  type OrientacionDashboardData,
  type OrientationRecordCategory,
  type OrientationRecordSummary,
} from "@/features/orientacion/schemas";

type OrientacionTab = "expedientes" | "derivaciones" | "citaciones";

export function OrientacionDashboardView({
  data,
  todayIso,
}: {
  data: OrientacionDashboardData;
  todayIso: string;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<OrientacionTab>("expedientes");
  const [search, setSearch] = React.useState("");
  const [riskFilter, setRiskFilter] = React.useState<
    "all" | "low" | "medium" | "high"
  >("all");
  const [busy, setBusy] = React.useState(false);

  // Modal nuevo expediente
  const [newOpen, setNewOpen] = React.useState(false);
  const [studentId, setStudentId] = React.useState(
    data.students[0]?.studentUserId ?? ""
  );
  const [caseCode, setCaseCode] = React.useState("");
  const [category, setCategory] = React.useState<OrientationRecordCategory>(
    "seguimiento_psicopedagogico"
  );
  const [riskLevel, setRiskLevel] = React.useState<"low" | "medium" | "high">(
    "low"
  );
  const [summary, setSummary] = React.useState("");
  const [confidentialNotes, setConfidentialNotes] = React.useState("");
  const [pendingReferralId, setPendingReferralId] = React.useState<
    string | null
  >(null);

  // Modal detalle de expediente + descifrado bajo demanda
  const [selectedRecord, setSelectedRecord] =
    React.useState<OrientationRecordSummary | null>(null);
  const [decryptedNotes, setDecryptedNotes] = React.useState<string | null>(
    null
  );
  const [decrypting, setDecrypting] = React.useState(false);
  const [notesLoaded, setNotesLoaded] = React.useState(false);
  const [followupObs, setFollowupObs] = React.useState("");
  const [followupAgreements, setFollowupAgreements] = React.useState("");
  const [followupNextDate, setFollowupNextDate] = React.useState("");
  const [followupStatus, setFollowupStatus] = React.useState<
    "open" | "monitoring" | "closed"
  >("monitoring");

  // Citación interna
  const [citStudentId, setCitStudentId] = React.useState(
    data.students[0]?.studentUserId ?? ""
  );
  const [citTitle, setCitTitle] = React.useState(
    "Citación al Departamento de Orientación"
  );
  const [citBody, setCitBody] = React.useState("");

  const handleOpenNewModal = (
    prefillSummary?: string,
    opts?: {
      studentUserId?: string;
      riskLevel?: "low" | "medium" | "high";
      referralId?: string;
    }
  ) => {
    setCaseCode(`ORI-${Date.now().toString().slice(-6)}`);
    if (prefillSummary) setSummary(prefillSummary);
    if (opts?.studentUserId) setStudentId(opts.studentUserId);
    if (opts?.riskLevel) setRiskLevel(opts.riskLevel);
    setPendingReferralId(opts?.referralId ?? null);
    setNewOpen(true);
  };

  const handleOpenFromAdminReferral = (ar: AdminOrientationReferralItem) => {
    handleOpenNewModal(ar.reason, {
      studentUserId: ar.studentUserId,
      riskLevel: ar.riskLevel,
      referralId: ar.id,
    });
  };

  const handleDismissAdminReferral = async (referralId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await resolveOrientationReferralAction({
        referralId,
        status: "dismissed",
        orientationRecordId: null,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Derivación archivada.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.activeSchoolYearId || !studentId || busy) return;
    setBusy(true);
    try {
      const res = await createOrientationRecordAction({
        studentUserId: studentId,
        schoolYearId: data.activeSchoolYearId,
        caseCode,
        recordCategory: category,
        summary,
        confidentialNotes,
        riskLevel,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      if (pendingReferralId) {
        await resolveOrientationReferralAction({
          referralId: pendingReferralId,
          status: "accepted",
          orientationRecordId: res.data?.recordId || null,
        });
        setPendingReferralId(null);
      }
      setNewOpen(false);
      setSummary("");
      setConfidentialNotes("");
      toast.success("Expediente confidencial guardado y cifrado.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleOpenRecordDetail = (rec: OrientationRecordSummary) => {
    setSelectedRecord(rec);
    setDecryptedNotes(null);
    setNotesLoaded(false);
    setFollowupStatus(rec.status);
  };

  const handleDecryptNotes = async () => {
    if (!selectedRecord || decrypting) return;
    setDecrypting(true);
    try {
      const res = await readConfidentialNotesAction(selectedRecord.id);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setDecryptedNotes(res.data?.confidentialNotes ?? null);
      setNotesLoaded(true);
    } finally {
      setDecrypting(false);
    }
  };

  const handleAddFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord || busy) return;
    setBusy(true);
    try {
      const res = await addOrientationFollowupAction({
        orientationRecordId: selectedRecord.id,
        sessionDate: todayIso,
        observations: followupObs,
        agreements: followupAgreements,
        nextReviewDate: followupNextDate || null,
        newStatus: followupStatus,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setFollowupObs("");
      setFollowupAgreements("");
      setFollowupNextDate("");
      toast.success("Sesión de seguimiento registrada.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSendCitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!citStudentId || busy) return;
    setBusy(true);
    try {
      const res = await sendStudentCitationAction({
        studentUserId: citStudentId,
        title: citTitle,
        body: citBody,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setCitBody("");
      toast.success("Citación enviada a la bandeja del estudiante.");
    } finally {
      setBusy(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredRecords = React.useMemo(() => {
    return data.records.filter((r) => {
      if (riskFilter !== "all" && r.riskLevel !== riskFilter) return false;
      if (q) {
        const hay = `${r.studentName} ${r.cedula} ${r.caseCode} ${r.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.records, riskFilter, q]);

  const pendingAdminReferralsCount = React.useMemo(
    () => data.adminReferrals.filter((r) => r.status === "pending").length,
    [data.adminReferrals]
  );

  const selectedCitationStudent = React.useMemo(
    () => data.students.find((s) => s.studentUserId === citStudentId) ?? null,
    [data.students, citStudentId]
  );

  const recordFollowups = React.useMemo(() => {
    if (!selectedRecord) return [];
    return data.followups.filter(
      (f) => f.orientationRecordId === selectedRecord.id
    );
  }, [data.followups, selectedRecord]);

  return (
    <div className="font-hero flex flex-col gap-5 pb-10">
      {/* Cabecera confidencial */}
      <header className="siga-surface flex flex-col gap-4 rounded-[26px] border p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <FileLock2 className="size-3.5" />
              Confidencialidad Reforzada · Acceso exclusivo Orientación y Dirección
            </span>
          </div>
          <h1 className="mt-1 text-xl font-medium tracking-tight text-foreground sm:text-2xl">
            Orientación y Psicopedagogía
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Resguardo cifrado de actas de compromiso, acuerdos de convivencia y
            derivaciones escolares.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleOpenNewModal()}
          disabled={!data.activeSchoolYearId || data.students.length === 0}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground shadow-xs hover:bg-primary/90 disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          <span>Nuevo expediente</span>
        </button>
      </header>

      {/* Indicadores */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] text-muted-foreground">
              Expedientes totales
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              <CountUp value={data.records.length} />
            </p>
          </div>
          <HeartHandshake className="size-5 text-primary" />
        </div>
        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] text-muted-foreground">
              Casos activos / seguimiento
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-foreground">
              <CountUp
                value={data.records.filter((r) => r.status !== "closed").length}
              />
            </p>
          </div>
          <ShieldCheck className="size-5 text-emerald-500" />
        </div>
        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] text-muted-foreground">Riesgo alto</p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-rose-500">
              <CountUp
                value={data.records.filter((r) => r.riskLevel === "high").length}
              />
            </p>
          </div>
          <AlertTriangle className="size-5 text-rose-500" />
        </div>
        <div className="siga-surface flex items-center justify-between rounded-2xl border px-4 py-3.5">
          <div>
            <p className="text-[11px] text-muted-foreground">
              Derivaciones pendientes
            </p>
            <p className="font-kpi-num mt-1 text-2xl font-light text-amber-500">
              <CountUp
                value={data.referrals.length + pendingAdminReferralsCount}
              />
            </p>
          </div>
          <BellRing className="size-5 text-amber-500" />
        </div>
      </section>

      {/* Pestañas + Buscador */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              {
                key: "expedientes",
                label: `Expedientes (${filteredRecords.length})`,
                icon: FileLock2,
              },
              {
                key: "derivaciones",
                label: `Derivaciones (${data.referrals.length + pendingAdminReferralsCount})`,
                icon: AlertTriangle,
              },
              {
                key: "citaciones",
                label: "Citaciones Internas",
                icon: Send,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition",
                  tab === t.key
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "siga-pill text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar estudiante o código..."
            className="siga-subsurface h-9 w-full rounded-full border pr-3 pl-8 text-xs outline-none"
          />
        </div>
      </div>

      {/* TAB 1: EXPEDIENTES */}
      {tab === "expedientes" && (
        <div className="siga-surface space-y-4 rounded-[26px] border p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-medium text-foreground">
              Expedientes Confidenciales
            </h2>
            <div className="flex gap-1.5">
              {(["all", "high", "medium", "low"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setRiskFilter(lvl)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition",
                    riskFilter === lvl
                      ? "bg-primary text-primary-foreground"
                      : "siga-subsurface border text-muted-foreground hover:text-foreground"
                  )}
                >
                  {lvl === "all" ? "Todos" : RISK_LEVEL_LABELS[lvl]}
                </button>
              ))}
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="siga-subsurface rounded-2xl border border-dashed p-8 text-center text-xs text-muted-foreground">
              No hay expedientes confidenciales registrados para este filtro.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredRecords.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => handleOpenRecordDetail(rec)}
                  className="siga-subsurface flex flex-col gap-2 rounded-2xl border p-4 text-left transition hover:border-primary/40"
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-primary dark:text-[#7dd3fc]">
                        {rec.caseCode} ·{" "}
                        {RECORD_CATEGORY_LABELS[rec.recordCategory]}
                      </span>
                      <h3 className="mt-0.5 text-sm font-medium text-foreground">
                        {rec.studentName}
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        C.I. {rec.cedula} · {rec.followupsCount} seguimiento(s)
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                        rec.riskLevel === "high"
                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                          : rec.riskLevel === "medium"
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                      )}
                    >
                      Riesgo {RISK_LEVEL_LABELS[rec.riskLevel]}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {rec.summary}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DERIVACIONES DE AULA Y ANALÍTICA BI */}
      {tab === "derivaciones" && (
        <div className="space-y-4">
          <div className="siga-surface space-y-3 rounded-[26px] border p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-medium text-foreground">
                  Derivaciones desde Analítica BI y Coordinaciones
                </h2>
                <p className="text-xs text-muted-foreground">
                  Casos remitidos por Dirección, Control de Estudios o
                  Coordinación Académica por alerta temprana.
                </p>
              </div>
              <span className="rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                {pendingAdminReferralsCount} pendiente(s)
              </span>
            </div>

            {data.adminReferrals.length === 0 ? (
              <div className="siga-subsurface rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                No se han recibido derivaciones administrativas o de analítica.
              </div>
            ) : (
              data.adminReferrals.map((ar) => (
                <div
                  key={ar.id}
                  className="siga-subsurface flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-semibold text-foreground">
                        {ar.studentName} · C.I. {ar.cedula}
                      </p>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {ar.sectionLabel}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          ar.riskLevel === "high"
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                            : ar.riskLevel === "medium"
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                              : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                        )}
                      >
                        Riesgo {RISK_LEVEL_LABELS[ar.riskLevel]}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-medium",
                          ar.status === "pending"
                            ? "bg-primary/15 text-primary dark:text-[#7dd3fc]"
                            : ar.status === "accepted"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                              : "bg-muted text-muted-foreground"
                        )}
                      >
                        {ar.status === "pending"
                          ? "Pendiente"
                          : ar.status === "accepted"
                            ? "Expediente abierto"
                            : "Archivada"}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Remitido por {ar.referredByName} ·{" "}
                      {new Date(ar.createdAt).toLocaleDateString("es-VE")}
                    </p>
                    <p className="text-xs text-foreground">{ar.reason}</p>
                  </div>

                  {ar.status === "pending" && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleOpenFromAdminReferral(ar)}
                        className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                      >
                        Abrir expediente
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDismissAdminReferral(ar.id)}
                        className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
                      >
                        Archivar
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="siga-surface space-y-3 rounded-[26px] border p-5 sm:p-6">
            <h2 className="text-base font-medium text-foreground">
              Derivaciones desde Diario de Clases
            </h2>
            {data.referrals.length === 0 ? (
              <div className="siga-subsurface rounded-2xl border border-dashed p-8 text-center text-xs text-muted-foreground">
                No hay derivaciones docentes pendientes de revisión.
              </div>
            ) : (
              data.referrals.map((ref) => (
                <div
                  key={ref.id}
                  className="siga-subsurface flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      {ref.subjectName} · {ref.sectionLabel} ({ref.entryDate})
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Docente: {ref.teacherName} · Tema: {ref.topicCovered}
                    </p>
                    {ref.classroomIncidents && (
                      <p className="mt-1 text-xs text-foreground">
                        {ref.classroomIncidents}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenNewModal(
                        ref.classroomIncidents ??
                          `Derivación docente (${ref.subjectName})`
                      )
                    }
                    className="shrink-0 rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    Abrir expediente
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CITACIONES INTERNAS */}
      {tab === "citaciones" && (
        <form
          onSubmit={handleSendCitation}
          className="siga-surface max-w-2xl space-y-4 rounded-[26px] border p-5 sm:p-6"
        >
          <div>
            <h2 className="text-base font-medium text-foreground">
              Emitir Citación Interna Estudiantil
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Envía un aviso formal a la bandeja del estudiante sin exponer
              notas ni detalles confidenciales del expediente.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Estudiante
            </label>
            <select
              required
              value={citStudentId}
              onChange={(e) => setCitStudentId(e.target.value)}
              className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
            >
              {data.students.map((st) => (
                <option key={st.studentUserId} value={st.studentUserId}>
                  {st.fullName} ({st.cedula}) · {st.sectionLabel}
                </option>
              ))}
            </select>
          </div>

          {selectedCitationStudent && (
            <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <Phone className="size-3.5 text-primary" />
                <span>Representante / Contacto de Emergencia</span>
              </div>
              {selectedCitationStudent.emergencyContactName ||
              selectedCitationStudent.emergencyContactPhone ? (
                <p className="mt-1 text-muted-foreground">
                  {selectedCitationStudent.emergencyContactName ??
                    "Contacto registrado"}
                  {selectedCitationStudent.emergencyContactRelationship
                    ? ` (${selectedCitationStudent.emergencyContactRelationship})`
                    : ""}
                  {selectedCitationStudent.emergencyContactPhone
                    ? ` · Tel.: ${selectedCitationStudent.emergencyContactPhone}`
                    : ""}
                </p>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  Sin teléfono de representante registrado aún en la ficha de
                  matrícula.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Asunto
            </label>
            <input
              required
              value={citTitle}
              onChange={(e) => setCitTitle(e.target.value)}
              className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Mensaje (día, hora y oficina de atención)
            </label>
            <textarea
              required
              rows={3}
              value={citBody}
              onChange={(e) => setCitBody(e.target.value)}
              placeholder="Ej. Se agradece asistir al Departamento de Orientación el martes a las 9:00 a.m."
              className="siga-subsurface w-full rounded-xl border p-3 text-xs outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={busy || !citStudentId}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-medium text-primary-foreground disabled:opacity-50"
          >
            <Send className="size-3.5" />
            <span>Enviar citación</span>
          </button>
        </form>
      )}

      {/* MODAL NUEVO EXPEDIENTE */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="siga-surface max-w-xl rounded-[20px] border p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-medium">
              Nuevo Expediente Confidencial
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Las notas confidenciales se cifran en base de datos y solo son
              legibles por Orientación y Dirección.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateRecord} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Estudiante
                </label>
                <select
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  {data.students.map((st) => (
                    <option key={st.studentUserId} value={st.studentUserId}>
                      {st.fullName} ({st.cedula})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Código de caso
                </label>
                <input
                  required
                  value={caseCode}
                  onChange={(e) => setCaseCode(e.target.value.toUpperCase())}
                  className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs uppercase outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as OrientationRecordCategory)
                  }
                  className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  {RECORD_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {RECORD_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Nivel de riesgo
                </label>
                <select
                  value={riskLevel}
                  onChange={(e) =>
                    setRiskLevel(e.target.value as "low" | "medium" | "high")
                  }
                  className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  <option value="low">Bajo</option>
                  <option value="medium">Medio</option>
                  <option value="high">Alto</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Resumen del motivo
              </label>
              <input
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="siga-subsurface h-9 w-full rounded-xl border px-3 text-xs outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Notas confidenciales (cifradas)
              </label>
              <textarea
                rows={4}
                value={confidentialNotes}
                onChange={(e) => setConfidentialNotes(e.target.value)}
                className="siga-subsurface w-full rounded-xl border p-3 text-xs outline-none"
              />
            </div>

            <DialogFooter>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="siga-subsurface rounded-full border px-4 py-2 text-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-medium text-primary-foreground"
              >
                {busy && <Loader2 className="size-3.5 animate-spin" />}
                <span>Guardar cifrado</span>
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL DETALLE Y SEGUIMIENTO */}
      <Dialog
        open={Boolean(selectedRecord)}
        onOpenChange={(open) => !open && setSelectedRecord(null)}
      >
        <DialogContent className="siga-surface max-h-[88vh] max-w-2xl overflow-y-auto rounded-[20px] border p-6">
          {selectedRecord && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg font-medium">
                  {selectedRecord.caseCode} · {selectedRecord.studentName}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  {RECORD_CATEGORY_LABELS[selectedRecord.recordCategory]} ·
                  Estado: {RECORD_STATUS_LABELS[selectedRecord.status]}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="rounded-2xl border border-border bg-muted/40 p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-foreground">
                    <Phone className="size-3.5 text-primary" />
                    <span>Representante / Contacto de Emergencia</span>
                  </div>
                  {selectedRecord.emergencyContactName ||
                  selectedRecord.emergencyContactPhone ? (
                    <p className="mt-1 text-muted-foreground">
                      {selectedRecord.emergencyContactName ??
                        "Contacto registrado"}
                      {selectedRecord.emergencyContactRelationship
                        ? ` (${selectedRecord.emergencyContactRelationship})`
                        : ""}
                      {selectedRecord.emergencyContactPhone
                        ? ` · Tel.: ${selectedRecord.emergencyContactPhone}`
                        : ""}
                    </p>
                  ) : (
                    <p className="mt-1 text-muted-foreground">
                      Sin teléfono de representante registrado aún en la ficha de
                      matrícula.
                    </p>
                  )}
                </div>

                <div className="siga-subsurface rounded-2xl border p-3.5 text-xs">
                  <p className="font-medium text-foreground">Resumen</p>
                  <p className="mt-1 text-muted-foreground">
                    {selectedRecord.summary}
                  </p>
                </div>

                <div className="siga-subsurface rounded-2xl border p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      Notas confidenciales cifradas
                    </span>
                    {!notesLoaded && (
                      <button
                        type="button"
                        disabled={decrypting}
                        onClick={handleDecryptNotes}
                        className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground"
                      >
                        <Eye className="size-3" />
                        <span>
                          {decrypting ? "Descifrando..." : "Ver notas"}
                        </span>
                      </button>
                    )}
                  </div>
                  {notesLoaded && (
                    <p className="mt-2 whitespace-pre-wrap text-foreground">
                      {decryptedNotes || "Sin notas confidenciales registradas."}
                    </p>
                  )}
                </div>

                <form
                  onSubmit={handleAddFollowup}
                  className="siga-subsurface space-y-3 rounded-2xl border p-4"
                >
                  <p className="text-xs font-medium text-foreground">
                    Registrar sesión de seguimiento
                  </p>
                  <textarea
                    required
                    rows={2}
                    placeholder="Observaciones de la entrevista o evolución..."
                    value={followupObs}
                    onChange={(e) => setFollowupObs(e.target.value)}
                    className="siga-subsurface w-full rounded-xl border p-2.5 text-xs outline-none"
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      placeholder="Acuerdos / compromisos"
                      value={followupAgreements}
                      onChange={(e) => setFollowupAgreements(e.target.value)}
                      className="siga-subsurface h-8 rounded-xl border px-2.5 text-xs outline-none"
                    />
                    <input
                      type="date"
                      value={followupNextDate}
                      onChange={(e) => setFollowupNextDate(e.target.value)}
                      className="siga-subsurface h-8 rounded-xl border px-2.5 text-xs outline-none"
                    />
                    <select
                      value={followupStatus}
                      onChange={(e) =>
                        setFollowupStatus(
                          e.target.value as "open" | "monitoring" | "closed"
                        )
                      }
                      className="siga-subsurface h-8 rounded-xl border px-2.5 text-xs outline-none"
                    >
                      <option value="open">Abierto</option>
                      <option value="monitoring">En seguimiento</option>
                      <option value="closed">Cerrado</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    Guardar seguimiento
                  </button>
                </form>

                {recordFollowups.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">
                      Historial de sesiones ({recordFollowups.length})
                    </p>
                    {recordFollowups.map((f) => (
                      <div
                        key={f.id}
                        className="siga-subsurface rounded-xl border p-3 text-xs"
                      >
                        <div className="flex justify-between text-[11px] text-muted-foreground">
                          <span>{f.sessionDate}</span>
                          <span>{f.recordedByName}</span>
                        </div>
                        <p className="mt-1 text-foreground">{f.observations}</p>
                        {f.agreements && (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Acuerdos: {f.agreements}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

