"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  CheckSquare,
  Loader2,
  ScanLine,
  Search,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  batchPromoteStudentsAction,
  enrollStudentAction,
  toggleStudentAccessTierAction,
} from "@/features/control-estudios/core-actions";
import type {
  ControlEstudiosInscripcionesData,
  OcrExtractedResult,
} from "@/features/control-estudios/core-schemas";

const ACCESS_TIER_LABELS: Record<string, string> = {
  provisional_cedula: "Provisional (Cédula)",
  verified_workspace: "Workspace (@etcandresbello.org)",
  suspended: "Suspendido",
};

export function ControlEstudiosInscripcionesView({
  data,
  embedded = false,
}: {
  data: ControlEstudiosInscripcionesData;
  embedded?: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"inscribir" | "nomina" | "prosecucion">(
    "inscribir"
  );
  const submitLockRef = React.useRef(false);
  const [busy, setBusy] = React.useState(false);

  // Inscripción + OCR
  const [sectionId, setSectionId] = React.useState(data.sections[0]?.id ?? "");
  const [cedula, setCedula] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [birthDate, setBirthDate] = React.useState("");
  const [enrollmentType, setEnrollmentType] = React.useState<
    "regular" | "new_entry" | "transfer_equivalence"
  >("new_entry");
  const [emergencyName, setEmergencyName] = React.useState("");
  const [emergencyPhone, setEmergencyPhone] = React.useState("");
  const [emergencyRelation, setEmergencyRelation] = React.useState("");
  const [ocrKind, setOcrKind] = React.useState<
    "cedula" | "partida_nacimiento" | "boletin_previo"
  >("cedula");
  const [ocrScanning, setOcrScanning] = React.useState(false);
  const [ocrMeta, setOcrMeta] = React.useState<Record<string, unknown>>({});

  // Nómina
  const [search, setSearch] = React.useState("");

  // Prosecución por lotes
  const [sourceSecId, setSourceSecId] = React.useState(
    data.sections[0]?.id ?? ""
  );
  const [targetSecId, setTargetSecId] = React.useState(
    data.sections[1]?.id ?? data.sections[0]?.id ?? ""
  );
  const [graduateMode, setGraduateMode] = React.useState(false);
  const [selectedEnrollmentIds, setSelectedEnrollmentIds] = React.useState<
    string[]
  >([]);

  const handleOcrFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || ocrScanning) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Selecciona una imagen JPG, PNG o WebP.");
      return;
    }

    setOcrScanning(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
        reader.readAsDataURL(file);
      });

      const res = await fetch("/api/ai/control-estudios/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type,
          documentKind: ocrKind,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body?.error ?? "No se pudo leer el recaudo.");
        return;
      }

      const ext = body.extracted as OcrExtractedResult;
      if (ext.firstName) setFirstName(ext.firstName);
      if (ext.lastName) setLastName(ext.lastName);
      if (ext.cedula) setCedula(ext.cedula);
      if (ext.birthDate) setBirthDate(ext.birthDate);
      setOcrMeta({
        documentKind: ocrKind,
        previousGradeYear: ext.previousGradeYear ?? null,
        notesSummary: ext.notesSummary ?? null,
        scannedAt: new Date().toISOString(),
      });
      toast.success("Datos extraídos del recaudo. Verifica antes de guardar.");
    } catch {
      toast.error("Error al procesar la imagen del documento.");
    } finally {
      setOcrScanning(false);
      e.target.value = "";
    }
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.activeSchoolYear || submitLockRef.current) return;
    submitLockRef.current = true;
    setBusy(true);
    try {
      const res = await enrollStudentAction({
        schoolYearId: data.activeSchoolYear.id,
        sectionId,
        cedula,
        firstName,
        lastName,
        birthDate: birthDate || null,
        enrollmentType,
        emergencyContactName: emergencyName,
        emergencyContactPhone: emergencyPhone,
        emergencyContactRelationship: emergencyRelation,
        ocrMetadata: ocrMeta,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setCedula("");
      setFirstName("");
      setLastName("");
      setBirthDate("");
      setEmergencyName("");
      setEmergencyPhone("");
      setEmergencyRelation("");
      setOcrMeta({});
      toast.success(
        "Estudiante inscrito con acceso provisional por cédula habilitado."
      );
      router.refresh();
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const handleAccessTier = async (
    studentUserId: string,
    accessTier: "provisional_cedula" | "verified_workspace" | "suspended"
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await toggleStudentAccessTierAction({
        studentUserId,
        accessTier,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Acceso estudiantil actualizado.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const sourceStudents = React.useMemo(
    () =>
      data.students.filter(
        (s) => s.sectionId === sourceSecId && s.enrollmentStatus === "active"
      ),
    [data.students, sourceSecId]
  );

  React.useEffect(() => {
    setSelectedEnrollmentIds(sourceStudents.map((s) => s.enrollmentId));
  }, [sourceStudents]);

  const handleBatchPromote = async () => {
    if (!data.activeSchoolYear || selectedEnrollmentIds.length === 0 || busy) {
      return;
    }
    setBusy(true);
    try {
      const res = await batchPromoteStudentsAction({
        sourceSectionId: sourceSecId,
        targetSchoolYearId: data.activeSchoolYear.id,
        targetSectionId: graduateMode ? null : targetSecId,
        enrollmentIds: selectedEnrollmentIds,
        graduateMode,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(
        `Prosecución completada: ${res.data?.processedCount ?? 0} procesado(s), ${res.data?.skippedCount ?? 0} omitido(s).`
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredRoster = React.useMemo(() => {
    if (!q) return data.students;
    return data.students.filter((s) =>
      `${s.fullName} ${s.cedula} ${s.sectionLabel}`.toLowerCase().includes(q)
    );
  }, [data.students, q]);

  return (
    <div className="font-hero flex flex-col gap-5 pb-10">
      {!embedded && (
        <header className="siga-glass-surface flex flex-col gap-3 rounded-[26px] border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium text-primary dark:text-[#7dd3fc]">
              <UserPlus className="size-3.5" />
              Control de Estudios · Matrícula y Prosecución
            </span>
            <h1 className="mt-1 text-xl font-medium tracking-tight text-foreground sm:text-2xl">
              Inscripciones, Escáner IA OCR y Prosecución Anual
            </h1>
          </div>
          {data.activeSchoolYear && (
            <span className="siga-glass-pill rounded-full border px-3.5 py-1.5 text-xs font-medium text-foreground">
              Período: {data.activeSchoolYear.name}
            </span>
          )}
        </header>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "inscribir", label: "Inscribir + Escáner OCR", icon: UserPlus },
            { key: "nomina", label: `Nómina y Acceso (${data.students.length})`, icon: ShieldCheck },
            { key: "prosecucion", label: "Prosecución por Lotes", icon: ArrowRightLeft },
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
                  : "siga-glass-pill text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: INSCRIPCIÓN + OCR */}
      {tab === "inscribir" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="siga-glass-surface rounded-[26px] border p-5 sm:p-6 lg:col-span-4">
            <div className="flex items-center gap-2">
              <ScanLine className="size-4 text-primary" />
              <h2 className="text-base font-medium text-foreground">
                Escáner IA OCR de Recaudos
              </h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Digitaliza cédula, partida de nacimiento o boletín previo para
              prellenar automáticamente el formulario.
            </p>

            <div className="mt-4 space-y-3">
              <select
                value={ocrKind}
                onChange={(e) =>
                  setOcrKind(
                    e.target.value as
                      | "cedula"
                      | "partida_nacimiento"
                      | "boletin_previo"
                  )
                }
                className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
              >
                <option value="cedula">Cédula de Identidad</option>
                <option value="partida_nacimiento">Partida de Nacimiento</option>
                <option value="boletin_previo">Boletín / Certificación Previa</option>
              </select>

              <label className="siga-glass-inner flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed p-6 text-center transition hover:border-primary/50">
                {ocrScanning ? (
                  <Loader2 className="size-6 animate-spin text-primary" />
                ) : (
                  <ScanLine className="size-6 text-primary" />
                )}
                <span className="text-xs font-medium text-foreground">
                  {ocrScanning
                    ? "Analizando documento..."
                    : "Subir foto o captura del documento"}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  JPG, PNG o WebP
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleOcrFile}
                  disabled={ocrScanning}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <form
            onSubmit={handleEnroll}
            className="siga-glass-surface space-y-4 rounded-[26px] border p-5 sm:p-6 lg:col-span-8"
          >
            <h2 className="text-base font-medium text-foreground">
              Ficha de Inscripción Estudiantil
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Sección destino
                </label>
                <select
                  required
                  value={sectionId}
                  onChange={(e) => setSectionId(e.target.value)}
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  {data.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.gradeYear}.º &quot;{s.sectionLetter}&quot; · {s.mencionName} ({s.enrolledCount}/{s.capacity})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Modalidad de ingreso
                </label>
                <select
                  value={enrollmentType}
                  onChange={(e) =>
                    setEnrollmentType(
                      e.target.value as
                        | "regular"
                        | "new_entry"
                        | "transfer_equivalence"
                    )
                  }
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  <option value="new_entry">Nuevo ingreso</option>
                  <option value="regular">Regular</option>
                  <option value="transfer_equivalence">
                    Traslado / Equivalencia
                  </option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Cédula
                </label>
                <input
                  required
                  placeholder="V12345678"
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value)}
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Nombres
                </label>
                <input
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Apellidos
                </label>
                <input
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Nacimiento
                </label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                placeholder="Contacto de emergencia / Representante"
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
                className="siga-glass-inner h-9 rounded-xl border px-3 text-xs outline-none"
              />
              <input
                placeholder="Teléfono emergencia"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                className="siga-glass-inner h-9 rounded-xl border px-3 text-xs outline-none"
              />
              <input
                placeholder="Parentesco (Madre, Padre...)"
                value={emergencyRelation}
                onChange={(e) => setEmergencyRelation(e.target.value)}
                className="siga-glass-inner h-9 rounded-xl border px-3 text-xs outline-none"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={busy || !data.activeSchoolYear || !sectionId}
                className="inline-flex h-9 items-center gap-2 rounded-full bg-primary px-5 text-xs font-medium text-primary-foreground disabled:opacity-50"
              >
                {busy && <Loader2 className="size-3.5 animate-spin" />}
                <span>Registrar inscripción</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: NÓMINA Y ACCESO PROVISIONAL */}
      {tab === "nomina" && (
        <div className="siga-glass-surface rounded-[26px] border p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-medium text-foreground">
                Nómina Estudiantil y Acceso Provisional
              </h2>
              <p className="text-xs text-muted-foreground">
                Habilita o suspende el acceso provisional por cédula mientras el
                estudiante activa su cuenta institucional.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, cédula..."
                className="siga-glass-inner h-9 w-full rounded-full border pr-3 pl-8 text-xs outline-none"
              />
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Estudiante</th>
                  <th className="py-2 pr-4 font-medium">Cédula</th>
                  <th className="py-2 pr-4 font-medium">Sección</th>
                  <th className="py-2 pr-4 font-medium">Acceso</th>
                  <th className="py-2 font-medium text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredRoster.map((st) => (
                  <tr key={st.enrollmentId}>
                    <td className="py-2.5 pr-4 font-medium text-foreground">
                      {st.fullName}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-foreground">
                      {st.cedula}
                    </td>
                    <td className="py-2.5 pr-4 text-muted-foreground">
                      {st.sectionLabel}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="siga-glass-inner rounded-full border px-2.5 py-0.5 text-[11px]">
                        {ACCESS_TIER_LABELS[st.accessTier] ?? st.accessTier}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      {st.accessTier === "suspended" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleAccessTier(
                              st.studentUserId,
                              "provisional_cedula"
                            )
                          }
                          className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-medium text-white"
                        >
                          Habilitar provisional
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleAccessTier(st.studentUserId, "suspended")
                          }
                          className="rounded-full border border-border/70 px-3 py-1 text-[11px] font-medium text-muted-foreground hover:text-rose-500"
                        >
                          Suspender
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PROSECUCIÓN POR LOTES */}
      {tab === "prosecucion" && (
        <div className="siga-glass-surface space-y-4 rounded-[26px] border p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Sección origen
                </label>
                <select
                  value={sourceSecId}
                  onChange={(e) => setSourceSecId(e.target.value)}
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none"
                >
                  {data.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.gradeYear}.º &quot;{s.sectionLetter}&quot; · {s.mencionName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Sección destino
                </label>
                <select
                  disabled={graduateMode}
                  value={targetSecId}
                  onChange={(e) => setTargetSecId(e.target.value)}
                  className="siga-glass-inner h-9 w-full rounded-xl border px-3 text-xs outline-none disabled:opacity-50"
                >
                  {data.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.gradeYear}.º &quot;{s.sectionLetter}&quot; · {s.mencionName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="siga-glass-inner inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs">
              <input
                type="checkbox"
                checked={graduateMode}
                onChange={(e) => setGraduateMode(e.target.checked)}
                className="accent-primary"
              />
              <span>Egreso (6.º Año)</span>
            </label>

            <button
              type="button"
              disabled={busy || selectedEnrollmentIds.length === 0}
              onClick={handleBatchPromote}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground disabled:opacity-50"
            >
              <CheckSquare className="size-3.5" />
              <span>Procesar ({selectedEnrollmentIds.length})</span>
            </button>
          </div>

          {sourceStudents.length === 0 ? (
            <div className="siga-glass-inner rounded-2xl border border-dashed p-6 text-center text-xs text-muted-foreground">
              No hay estudiantes activos en la sección origen seleccionada.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {sourceStudents.map((st) => {
                const checked = selectedEnrollmentIds.includes(st.enrollmentId);
                return (
                  <label
                    key={st.enrollmentId}
                    className="siga-glass-inner flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedEnrollmentIds((prev) =>
                          e.target.checked
                            ? [...prev, st.enrollmentId]
                            : prev.filter((id) => id !== st.enrollmentId)
                        )
                      }
                      className="accent-primary"
                    />
                    <span className="truncate font-medium text-foreground">
                      {st.fullName}
                    </span>
                    <span className="ml-auto text-[11px] text-muted-foreground">
                      {st.cedula}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

