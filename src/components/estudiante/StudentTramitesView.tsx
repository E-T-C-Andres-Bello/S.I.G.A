"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  ImageIcon,
  Receipt,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  cancelStudentRequestAction,
  createStudentRequestAction,
} from "@/features/estudiante/student-actions";
import type {
  StudentOfficialDocumentItem,
  StudentRequestItem,
  StudentTramitesData,
} from "@/features/estudiante/tramites-data";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { compressImageToWebpClient } from "@/lib/storage/media-optimizer";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import {
  OFFICIAL_DOCUMENT_TYPE_LABELS,
  STUDENT_REQUEST_COOLDOWN_DAYS,
  STUDENT_REQUEST_LABELS,
  STUDENT_REQUEST_STATUS_LABELS,
  evaluateStudentRequestCooldown,
  getAvailableStudentRequestTypes,
  studentRequestCreateSchema,
  type StudentRequestStatus,
  type StudentRequestType,
} from "@/lib/validators/student-portal";
import {
  MAX_TRAMITE_RECEIPT_BYTES,
  TRAMITE_PAYMENT_METHOD_LABELS,
  TRAMITE_PAYMENT_STATUS_LABELS,
  VENEZUELAN_BANKS,
  formatBsAmount,
  getCaracasTodayIsoDate,
  type StudentSelectablePaymentMethod,
  type TramitePaymentMethod,
  type TramitePaymentStatus,
} from "@/lib/validators/tramites-aranceles";

export interface StudentTramitesViewProps {
  profile: DashboardUserProfile;
  initialData: StudentTramitesData;
  /** Cuando se renderiza dentro de una pestaña de `/estudiante`, omite el encabezado independiente. */
  embedded?: boolean;
  /** Muestra enlace "Volver al inicio estudiantil" cuando no se accede desde el sidebar principal. */
  showBackLink?: boolean;
  /** Preselección opcional de trámite al navegar desde una asignatura. */
  initialRequestType?: StudentRequestType;
  /** Detalle prellenado opcional cuando proviene de una revisión de asignatura. */
  initialRequestReason?: string;
}

function formatCaracasDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(dt);
}

function formatCaracasDateOnly(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    dateStyle: "long",
  }).format(dt);
}

function getStatusBadgeVariant(
  status: StudentRequestStatus
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "approved" || status === "delivered") return "default";
  if (status === "rejected") return "destructive";
  if (status === "in_review") return "secondary";
  return "outline";
}

function getPaymentStatusBadgeClasses(status: TramitePaymentStatus): string {
  if (status === "verified" || status === "exonerated") {
    return "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
  }
  if (status === "pending_verification" || status === "pending_cashier") {
    return "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300";
  }
  if (status === "rejected") {
    return "border-destructive/40 bg-destructive/10 text-destructive";
  }
  return "";
}

/**
 * Trámites Express del estudiante: creación idempotente, reporte de arancel
 * y comprobante privado, seguimiento en tiempo real y descarga client-side de
 * documentos oficiales en PDF con código QR.
 */
export function StudentTramitesView({
  profile,
  initialData,
  embedded = false,
  showBackLink = true,
  initialRequestType,
  initialRequestReason,
}: StudentTramitesViewProps) {
  const router = useRouter();
  const [requests, setRequests] = React.useState<StudentRequestItem[]>(
    initialData.requests
  );
  const officialDocs = initialData.officialDocuments;
  const feeConfigs = initialData.feeConfigs;
  const paymentSettings = initialData.paymentSettings;

  React.useEffect(() => {
    setRequests(initialData.requests);
  }, [initialData.requests]);

  const availableRequestTypes = React.useMemo(
    () => getAvailableStudentRequestTypes(profile.accessTier),
    [profile.accessTier]
  );

  const [requestType, setRequestType] = React.useState<StudentRequestType>(
    () =>
      initialRequestType && availableRequestTypes.includes(initialRequestType)
        ? initialRequestType
        : (availableRequestTypes[0] ?? "constancia_estudio")
  );
  const [reason, setReason] = React.useState(() => initialRequestReason ?? "");

  // Campos de arancel y pago
  const todayIso = React.useMemo(() => getCaracasTodayIsoDate(), []);
  const [paymentMethod, setPaymentMethod] =
    React.useState<StudentSelectablePaymentMethod>("pago_movil");
  const [paymentBank, setPaymentBank] = React.useState<string>("");
  const [paymentReference, setPaymentReference] = React.useState("");
  const [paymentDate, setPaymentDate] = React.useState<string>(() => todayIso);
  const [paymentNote, setPaymentNote] = React.useState("");
  const [receiptKey, setReceiptKey] = React.useState<string | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = React.useState<
    string | null
  >(null);
  const [receiptSizeKb, setReceiptSizeKb] = React.useState<number | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = React.useState(false);

  const [previewReceiptRequestId, setPreviewReceiptRequestId] = React.useState<
    string | null
  >(null);

  const receiptInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    return () => {
      if (receiptPreviewUrl) {
        URL.revokeObjectURL(receiptPreviewUrl);
      }
    };
  }, [receiptPreviewUrl]);

  React.useEffect(() => {
    if (
      initialRequestType &&
      availableRequestTypes.includes(initialRequestType)
    ) {
      setRequestType(initialRequestType);
    }
    if (initialRequestReason !== undefined) {
      setReason(initialRequestReason);
    }
  }, [availableRequestTypes, initialRequestReason, initialRequestType]);

  React.useEffect(() => {
    setRequestType((prev) =>
      availableRequestTypes.includes(prev)
        ? prev
        : (availableRequestTypes[0] ?? "constancia_estudio")
    );
  }, [availableRequestTypes]);

  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [cancelTarget, setCancelTarget] =
    React.useState<StudentRequestItem | null>(null);
  const [cancelling, setCancelling] = React.useState(false);
  const [downloadingDocId, setDownloadingDocId] = React.useState<string | null>(
    null
  );

  const submitLockRef = React.useRef(false);
  const cancelLockRef = React.useRef(false);
  const downloadLockRef = React.useRef(false);
  const uploadLockRef = React.useRef(false);
  const pendingClientRequestIdRef = React.useRef<string | null>(null);

  const hasOpenRequests = React.useMemo(
    () =>
      requests.some(
        (r) => r.status === "pending" || r.status === "in_review"
      ),
    [requests]
  );

  // Refresco periódico discreto únicamente mientras existan trámites en curso y la pestaña esté visible
  React.useEffect(() => {
    if (!hasOpenRequests) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [hasOpenRequests, router]);

  const feeByType = React.useMemo(() => {
    const map = new Map<
      StudentRequestType,
      { amountBs: number; isActive: boolean; notes: string | null }
    >();
    for (const cfg of feeConfigs) {
      map.set(cfg.requestType, {
        amountBs: cfg.amountBs,
        isActive: cfg.isActive,
        notes: cfg.notes,
      });
    }
    return map;
  }, [feeConfigs]);

  const activeFeeConfig = feeByType.get(requestType) ?? null;
  const effectiveFeeBs =
    activeFeeConfig && activeFeeConfig.isActive ? activeFeeConfig.amountBs : 0;
  const requiresFee = effectiveFeeBs > 0;

  const hasElectronicPaymentDetails = Boolean(
    paymentSettings.pagoMovilBank ||
      paymentSettings.pagoMovilPhone ||
      paymentSettings.pagoMovilRifOrCi ||
      paymentSettings.transferAccountNumber
  );

  const clearReceiptAttachment = React.useCallback(() => {
    if (receiptPreviewUrl) {
      URL.revokeObjectURL(receiptPreviewUrl);
    }
    setReceiptPreviewUrl(null);
    setReceiptKey(null);
    setReceiptSizeKb(null);
    if (receiptInputRef.current) {
      receiptInputRef.current.value = "";
    }
  }, [receiptPreviewUrl]);

  const handleCopyPagoMovil = async () => {
    const lines = [
      paymentSettings.accountHolderName
        ? `Titular: ${paymentSettings.accountHolderName}`
        : null,
      paymentSettings.pagoMovilBank
        ? `Banco: ${paymentSettings.pagoMovilBank}`
        : null,
      paymentSettings.pagoMovilPhone
        ? `Teléfono: ${paymentSettings.pagoMovilPhone}`
        : null,
      paymentSettings.pagoMovilRifOrCi
        ? `RIF / Cédula: ${paymentSettings.pagoMovilRifOrCi}`
        : null,
      paymentSettings.transferAccountNumber
        ? `Cuenta bancaria: ${paymentSettings.transferAccountNumber}`
        : null,
      `Monto: ${formatBsAmount(effectiveFeeBs)}`,
    ].filter(Boolean);

    if (lines.length === 0) return;
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("Datos de pago institucionales copiados al portapapeles.");
    } catch {
      toast.error("No se pudo copiar automáticamente. Selecciona el texto.");
    }
  };

  const handleReceiptFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file || uploadLockRef.current) return;

    uploadLockRef.current = true;
    setUploadingReceipt(true);
    setFormError(null);

    try {
      const compressed = await compressImageToWebpClient(file, {
        maxWidth: 1280,
        maxHeight: 1600,
        quality: 0.82,
        maxOutputBytes: MAX_TRAMITE_RECEIPT_BYTES,
      });

      if (compressed.compressedBytes > MAX_TRAMITE_RECEIPT_BYTES) {
        toast.error(
          "La captura sigue superando los 512 KB incluso comprimida. Recórtala o usa otra imagen."
        );
        return;
      }

      const body = new FormData();
      body.append("file", compressed.file);

      const response = await fetch("/api/tramites/comprobante", {
        method: "POST",
        body,
      });
      const json = (await response.json().catch(() => null)) as
        | { ok: true; receiptKey: string }
        | { ok: false; message?: string }
        | null;

      if (!response.ok || !json || !json.ok) {
        const errMsg =
          (json && !json.ok && json.message) ||
          "No se pudo subir el comprobante. Puedes enviar el trámite con el número de referencia.";
        toast.error(errMsg);
        return;
      }

      if (receiptPreviewUrl) {
        URL.revokeObjectURL(receiptPreviewUrl);
      }
      setReceiptPreviewUrl(URL.createObjectURL(compressed.blob));
      setReceiptKey(json.receiptKey);
      setReceiptSizeKb(Math.max(1, Math.round(compressed.compressedBytes / 1024)));
      toast.success("Comprobante adjuntado de forma privada.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo procesar la imagen del comprobante."
      );
    } finally {
      setUploadingReceipt(false);
      uploadLockRef.current = false;
      if (receiptInputRef.current) {
        receiptInputRef.current.value = "";
      }
    }
  };

  const handleCreateRequest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitLockRef.current || uploadingReceipt) return;

    const clientRequestId =
      pendingClientRequestIdRef.current ?? crypto.randomUUID();
    pendingClientRequestIdRef.current = clientRequestId;

    const isElectronicPayment =
      requiresFee &&
      (paymentMethod === "pago_movil" || paymentMethod === "transferencia");

    const parsed = studentRequestCreateSchema.safeParse({
      requestType,
      reason: reason.trim() || undefined,
      clientRequestId,
      paymentMethod: requiresFee ? paymentMethod : "exempt",
      paymentBank: isElectronicPayment ? paymentBank : undefined,
      paymentReference: isElectronicPayment ? paymentReference : undefined,
      paymentDate: isElectronicPayment ? paymentDate : undefined,
      paymentReceiptKey:
        isElectronicPayment && receiptKey ? receiptKey : undefined,
      paymentNote:
        requiresFee &&
        (paymentMethod === "exoneracion" || paymentMethod === "taquilla")
          ? paymentNote.trim() || undefined
          : undefined,
    });

    if (!parsed.success) {
      setFormError(
        parsed.error.issues[0]?.message ?? "Verifica los campos del trámite."
      );
      return;
    }

    submitLockRef.current = true;
    setFormError(null);
    setSubmitting(true);

    try {
      const result = await createStudentRequestAction(parsed.data);
      if (!result.ok) {
        setFormError(result.message);
        toast.error(result.message);
        return;
      }

      pendingClientRequestIdRef.current = null;
      const nowIso = new Date().toISOString();
      const resolvedMethod = (result.data.paymentMethod ||
        (requiresFee ? paymentMethod : "exempt")) as TramitePaymentMethod;
      const resolvedStatus = (result.data.paymentStatus ||
        (requiresFee
          ? paymentMethod === "taquilla"
            ? "pending_cashier"
            : "pending_verification"
          : "not_required")) as TramitePaymentStatus;

      const newReq: StudentRequestItem = {
        id: result.data.requestId || clientRequestId,
        requestType: parsed.data.requestType,
        reason: parsed.data.reason ?? null,
        resolutionNote: null,
        status: "pending",
        slaEnteredAt: nowIso,
        resolvedAt: null,
        officialDocumentId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        feeAmountBs: result.data.feeAmountBs ?? effectiveFeeBs,
        paymentMethod: resolvedMethod,
        paymentStatus: resolvedStatus,
        paymentBank: parsed.data.paymentBank ?? null,
        paymentReference: parsed.data.paymentReference ?? null,
        paymentDate: parsed.data.paymentDate ?? null,
        hasPaymentReceipt: Boolean(parsed.data.paymentReceiptKey),
        paymentNote: parsed.data.paymentNote ?? null,
      };

      setRequests((prev) =>
        prev.some((r) => r.id === newReq.id) ? prev : [newReq, ...prev]
      );
      setReason("");
      setPaymentBank("");
      setPaymentReference("");
      setPaymentDate(todayIso);
      setPaymentNote("");
      clearReceiptAttachment();
      toast.success("Solicitud registrada en Secretaría.");
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || cancelLockRef.current) return;
    cancelLockRef.current = true;
    setCancelling(true);

    try {
      const result = await cancelStudentRequestAction(cancelTarget.id);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setRequests((prev) => prev.filter((item) => item.id !== cancelTarget.id));
      setCancelTarget(null);
      toast.success("Solicitud pendiente cancelada.");
    } finally {
      setCancelling(false);
      cancelLockRef.current = false;
    }
  };

  const handleDownloadPdf = async (doc: StudentOfficialDocumentItem) => {
    if (downloadLockRef.current) return;
    downloadLockRef.current = true;
    setDownloadingDocId(doc.id);

    try {
      const { downloadOfficialDocumentPdf } = await import(
        "@/components/pdf/OfficialDocumentPdf"
      );
      await downloadOfficialDocumentPdf(doc, {
        fullName: `${profile.firstName} ${profile.lastName}`,
        cedulaDisplay: formatVenezuelanCedulaDisplay(profile.cedula),
        institutionalEmail: profile.institutionalEmail,
        mencionName: initialData.enrollment?.mencionName ?? null,
        gradeYear: initialData.enrollment?.gradeYear ?? null,
        sectionLetter: initialData.enrollment?.sectionLetter ?? null,
        schoolYearName: initialData.enrollment?.schoolYearName ?? null,
      });
      toast.success("Documento PDF generado en tu navegador.");
    } catch {
      toast.error("No se pudo generar el archivo PDF en este momento.");
    } finally {
      setDownloadingDocId(null);
      downloadLockRef.current = false;
    }
  };

  const enrollment = initialData.enrollment;
  const officialDocIds = React.useMemo(
    () => new Set(officialDocs.map((doc) => doc.id)),
    [officialDocs]
  );

  const requestByDocumentId = React.useMemo(() => {
    const map = new Map<string, StudentRequestItem>();
    for (const req of requests) {
      if (req.officialDocumentId) {
        map.set(req.officialDocumentId, req);
      }
    }
    return map;
  }, [requests]);

  // Evita duplicar visualmente solicitudes aprobadas/entregadas que ya aparecen
  // arriba en "Documentos Oficiales Listos para Descargar".
  const trackingRequests = React.useMemo(
    () =>
      requests.filter((req) => {
        const hasReadyDocument =
          (req.status === "approved" || req.status === "delivered") &&
          Boolean(
            req.officialDocumentId && officialDocIds.has(req.officialDocumentId)
          );
        return !hasReadyDocument;
      }),
    [officialDocIds, requests]
  );

  const activePendingRequest = React.useMemo(
    () =>
      requests.find(
        (r) =>
          r.requestType === requestType &&
          (r.status === "pending" || r.status === "in_review")
      ) ?? null,
    [requestType, requests]
  );

  const cooldownStatus = React.useMemo(
    () =>
      evaluateStudentRequestCooldown({
        requestType,
        requests,
        officialDocuments: officialDocs,
      }),
    [officialDocs, requestType, requests]
  );

  const formFieldsDisabled =
    cooldownStatus.blocked || Boolean(activePendingRequest) || submitting;

  return (
    <div className="font-hero flex flex-col gap-5 pb-8">
      {embedded ? (
        <div className="siga-glass-surface flex flex-col justify-between gap-3 rounded-[28px] border p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <h2 className="text-base leading-snug font-semibold tracking-[-0.02em] text-foreground">
              Trámites Express y Constancias
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Solicita constancias o revisiones a Control de Estudios, reporta
              el arancel si aplica y descarga tus PDFs oficiales con código QR.
            </p>
          </div>

          {enrollment ? (
            <Badge variant="secondary" className="w-fit rounded-full px-3 py-1">
              {enrollment.gradeYear}.º Año ·{" "}
              {enrollment.mencionName ?? "Mención"} · Sec.{" "}
              {enrollment.sectionLetter ?? "—"}
            </Badge>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            {showBackLink ? (
              <Link
                href="/estudiante"
                className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Volver al inicio estudiantil
              </Link>
            ) : null}
            <h1 className="text-[1.75rem] leading-tight font-normal tracking-[-0.03em] text-foreground sm:text-[2.15rem]">
              Trámites Express y Constancias
            </h1>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Solicita constancias o revisiones a Control de Estudios, reporta
              el arancel si aplica y descarga tus PDFs oficiales verificables
              con QR.
            </p>
          </div>

          {enrollment ? (
            <Badge variant="secondary" className="w-fit rounded-full px-3 py-1">
              {enrollment.gradeYear}.º Año ·{" "}
              {enrollment.mencionName ?? "Mención"} · Sec.{" "}
              {enrollment.sectionLetter ?? "—"}
            </Badge>
          ) : null}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Columna izquierda: Nueva Solicitud */}
        <Card className="siga-glass-surface rounded-[28px] lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Nueva Solicitud</CardTitle>
            <CardDescription>
              Envía tu requerimiento directo a la cola de Secretaría sin hacer
              filas presenciales.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateRequest} noValidate>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="request-type-select">
                    Tipo de trámite
                  </FieldLabel>
                  <Select
                    value={requestType}
                    onValueChange={(val) => {
                      setRequestType(val as StudentRequestType);
                      setFormError(null);
                    }}
                  >
                    <SelectTrigger
                      id="request-type-select"
                      className="siga-glass-inner w-full rounded-xl"
                    >
                      <SelectValue placeholder="Selecciona un trámite" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {availableRequestTypes.map((typeKey) => {
                          const cfg = feeByType.get(typeKey);
                          const amt = cfg && cfg.isActive ? cfg.amountBs : 0;
                          return (
                            <SelectItem key={typeKey} value={typeKey}>
                              {STUDENT_REQUEST_LABELS[typeKey]} ·{" "}
                              {amt > 0 ? formatBsAmount(amt) : "Gratuito"}
                            </SelectItem>
                          );
                        })}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                {cooldownStatus.blocked ? (
                  <Alert>
                    <AlertCircle aria-hidden="true" />
                    <AlertTitle>
                      Límite de {STUDENT_REQUEST_COOLDOWN_DAYS} días vigente
                    </AlertTitle>
                    <AlertDescription>
                      Ya cuentas con una{" "}
                      <strong>{STUDENT_REQUEST_LABELS[requestType]}</strong>{" "}
                      emitida recientemente. Podrás solicitar una nueva en{" "}
                      <strong>
                        {cooldownStatus.remainingDays} día(s)
                      </strong>
                      {cooldownStatus.nextAvailableAt
                        ? ` (a partir del ${formatCaracasDateOnly(cooldownStatus.nextAvailableAt)})`
                        : ""}
                      . Mientras tanto, puedes descargar tu documento vigente en
                      la sección superior.
                    </AlertDescription>
                  </Alert>
                ) : activePendingRequest ? (
                  activePendingRequest.paymentStatus ===
                  "pending_verification" ? (
                    <Alert>
                      <Clock aria-hidden="true" />
                      <AlertTitle>
                        {activePendingRequest.paymentMethod === "exoneracion"
                          ? "Solicitud de exoneración enviada"
                          : "Pago enviado — en verificación"}
                      </AlertTitle>
                      <AlertDescription>
                        {activePendingRequest.paymentMethod === "exoneracion" ? (
                          <>
                            Ya enviaste tu solicitud de exoneración para{" "}
                            <strong>
                              {STUDENT_REQUEST_LABELS[requestType]}
                            </strong>
                            . Control de Estudios evaluará tu caso y podrás
                            seguir el estado en Seguimiento de Solicitudes.
                          </>
                        ) : (
                          <>
                            Ya enviaste el pago de tu{" "}
                            <strong>
                              {STUDENT_REQUEST_LABELS[requestType]}
                            </strong>
                            {activePendingRequest.paymentReference ? (
                              <>
                                {" "}
                                (Ref.{" "}
                                <span className="font-mono font-medium">
                                  {activePendingRequest.paymentReference}
                                </span>
                                )
                              </>
                            ) : null}
                            . Control de Estudios está verificando el arancel
                            para emitir tu documento; puedes consultar el avance
                            en Seguimiento de Solicitudes.
                          </>
                        )}
                      </AlertDescription>
                    </Alert>
                  ) : activePendingRequest.paymentStatus ===
                    "pending_cashier" ? (
                    <Alert>
                      <Receipt aria-hidden="true" />
                      <AlertTitle>
                        Solicitud registrada — pendiente en taquilla
                      </AlertTitle>
                      <AlertDescription>
                        Ya registraste tu solicitud de{" "}
                        <strong>{STUDENT_REQUEST_LABELS[requestType]}</strong>{" "}
                        para pago presencial. Acude a Control de Estudios para
                        confirmar el arancel y retirar tu documento.
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <Alert>
                      <Clock aria-hidden="true" />
                      <AlertTitle>Solicitud en curso</AlertTitle>
                      <AlertDescription>
                        Ya tienes una solicitud activa de{" "}
                        <strong>{STUDENT_REQUEST_LABELS[requestType]}</strong>{" "}
                        en Control de Estudios. Puedes consultar su estado en
                        Seguimiento de Solicitudes.
                      </AlertDescription>
                    </Alert>
                  )
                ) : (
                  <>
                    {/* Tarjeta de arancel vigente y datos de pago */}
                    <div className="siga-glass-inner flex flex-col gap-2.5 rounded-2xl border p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                          <Banknote
                            className="size-4 text-primary"
                            aria-hidden="true"
                          />
                          Arancel administrativo
                        </span>
                        <Badge
                          variant={requiresFee ? "default" : "secondary"}
                          className="tabular-nums"
                        >
                          {requiresFee
                            ? formatBsAmount(effectiveFeeBs)
                            : "Gratuito"}
                        </Badge>
                      </div>

                      {activeFeeConfig?.notes ? (
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                          {activeFeeConfig.notes}
                        </p>
                      ) : null}

                      {requiresFee ? (
                        <div className="flex flex-col gap-2">
                          {hasElectronicPaymentDetails ? (
                            <div className="flex flex-col gap-1.5 rounded-xl border border-border/60 bg-background/60 p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-foreground">
                                  Datos oficiales para pagar el arancel
                                </span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => void handleCopyPagoMovil()}
                                  className="h-7 rounded-lg px-2 text-[11px]"
                                >
                                  <Copy
                                    data-icon="inline-start"
                                    aria-hidden="true"
                                  />
                                  Copiar
                                </Button>
                              </div>
                              <dl className="grid grid-cols-1 gap-1.5 text-[11px] text-foreground/90 sm:grid-cols-2">
                                {paymentSettings.pagoMovilBank ? (
                                  <div>
                                    <dt className="text-muted-foreground">
                                      Banco
                                    </dt>
                                    <dd className="font-medium">
                                      {paymentSettings.pagoMovilBank}
                                    </dd>
                                  </div>
                                ) : null}
                                {paymentSettings.pagoMovilPhone ? (
                                  <div>
                                    <dt className="text-muted-foreground">
                                      Teléfono (Pago Móvil)
                                    </dt>
                                    <dd className="font-mono font-medium">
                                      {paymentSettings.pagoMovilPhone}
                                    </dd>
                                  </div>
                                ) : null}
                                {paymentSettings.pagoMovilRifOrCi ? (
                                  <div>
                                    <dt className="text-muted-foreground">
                                      RIF / Cédula
                                    </dt>
                                    <dd className="font-mono font-medium">
                                      {paymentSettings.pagoMovilRifOrCi}
                                    </dd>
                                  </div>
                                ) : null}
                                {paymentSettings.accountHolderName ? (
                                  <div>
                                    <dt className="text-muted-foreground">
                                      Titular
                                    </dt>
                                    <dd className="font-medium">
                                      {paymentSettings.accountHolderName}
                                    </dd>
                                  </div>
                                ) : null}
                                {paymentSettings.transferAccountNumber ? (
                                  <div className="sm:col-span-2">
                                    <dt className="text-muted-foreground">
                                      Cuenta para transferencia
                                    </dt>
                                    <dd className="font-mono font-medium">
                                      {paymentSettings.transferAccountNumber}
                                    </dd>
                                  </div>
                                ) : null}
                              </dl>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1 rounded-xl border border-border/60 bg-background/60 p-3 text-[11px] text-muted-foreground">
                              {paymentSettings.accountHolderName ? (
                                <p className="font-medium text-foreground">
                                  {paymentSettings.accountHolderName}
                                </p>
                              ) : null}
                              <p className="leading-relaxed">
                                Los datos de Pago Móvil y transferencia bancaria
                                aparecerán aquí apenas Control de Estudios o
                                Dirección los publique. Mientras tanto, puedes
                                seleccionar{" "}
                                <strong>Pago presencial en taquilla</strong>
                                {paymentSettings.allowExonerationRequest
                                  ? " o solicitar exoneración"
                                  : ""}
                                .
                              </p>
                            </div>
                          )}

                          {paymentSettings.cashierInstructions ? (
                            <p className="text-[11px] leading-relaxed text-muted-foreground">
                              <strong className="font-medium text-foreground">
                                Taquilla presencial:
                              </strong>{" "}
                              {paymentSettings.cashierInstructions}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {/* Bloque de modalidad de pago cuando el trámite tiene arancel > 0 */}
                    {requiresFee ? (
                  <>
                    <Field>
                      <FieldLabel htmlFor="payment-method-select">
                        Modalidad de pago
                      </FieldLabel>
                      <Select
                        value={paymentMethod}
                        onValueChange={(val) => {
                          setPaymentMethod(
                            val as StudentSelectablePaymentMethod
                          );
                          setFormError(null);
                        }}
                        disabled={formFieldsDisabled}
                      >
                        <SelectTrigger
                          id="payment-method-select"
                          className="siga-glass-inner w-full rounded-xl"
                        >
                          <SelectValue placeholder="Selecciona cómo cubrir el arancel" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="pago_movil">
                              {TRAMITE_PAYMENT_METHOD_LABELS.pago_movil}
                            </SelectItem>
                            <SelectItem value="transferencia">
                              {TRAMITE_PAYMENT_METHOD_LABELS.transferencia}
                            </SelectItem>
                            <SelectItem value="taquilla">
                              {TRAMITE_PAYMENT_METHOD_LABELS.taquilla}
                            </SelectItem>
                            {paymentSettings.allowExonerationRequest ? (
                              <SelectItem value="exoneracion">
                                {TRAMITE_PAYMENT_METHOD_LABELS.exoneracion}{" "}
                                (caso social)
                              </SelectItem>
                            ) : null}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>

                    {paymentMethod === "pago_movil" ||
                    paymentMethod === "transferencia" ? (
                      <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-background/40 p-3.5">
                        <Field>
                          <FieldLabel htmlFor="payment-bank-select">
                            Banco emisor (obligatorio)
                          </FieldLabel>
                          <Select
                            value={paymentBank}
                            onValueChange={(val) => {
                              setPaymentBank(val);
                              if (formError) setFormError(null);
                            }}
                            disabled={formFieldsDisabled}
                          >
                            <SelectTrigger
                              id="payment-bank-select"
                              className="siga-glass-inner w-full rounded-xl"
                            >
                              <SelectValue placeholder="Selecciona tu banco" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                {VENEZUELAN_BANKS.map((bank) => (
                                  <SelectItem key={bank} value={bank}>
                                    {bank}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </Field>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="payment-ref-input">
                              N.º de referencia (obligatorio)
                            </FieldLabel>
                            <Input
                              id="payment-ref-input"
                              value={paymentReference}
                              onChange={(e) => {
                                setPaymentReference(e.target.value);
                                if (formError) setFormError(null);
                              }}
                              placeholder="Ej. 00123456"
                              maxLength={16}
                              disabled={formFieldsDisabled}
                              className="siga-glass-inner rounded-xl font-mono"
                            />
                          </Field>

                          <Field>
                            <FieldLabel htmlFor="payment-date-input">
                              Fecha del pago (obligatorio)
                            </FieldLabel>
                            <Input
                              id="payment-date-input"
                              type="date"
                              value={paymentDate}
                              max={todayIso}
                              onChange={(e) => {
                                setPaymentDate(e.target.value);
                                if (formError) setFormError(null);
                              }}
                              disabled={formFieldsDisabled}
                              className="siga-glass-inner rounded-xl"
                            />
                          </Field>
                        </div>

                        <Field>
                          <FieldLabel htmlFor="payment-receipt-input">
                            Captura del comprobante (opcional)
                          </FieldLabel>
                          <input
                            ref={receiptInputRef}
                            id="payment-receipt-input"
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/avif"
                            onChange={(e) => void handleReceiptFileSelected(e)}
                            disabled={formFieldsDisabled || uploadingReceipt}
                            className="sr-only"
                          />

                          {receiptKey && receiptPreviewUrl ? (
                            <div className="flex items-center justify-between gap-3 rounded-xl border bg-background/70 p-2.5">
                              <div className="flex min-w-0 items-center gap-2.5">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={receiptPreviewUrl}
                                  alt="Vista previa del comprobante de pago"
                                  loading="lazy"
                                  decoding="async"
                                  className="size-12 shrink-0 rounded-lg border object-cover"
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-foreground">
                                    Comprobante privado listo
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    Imagen optimizada
                                    {receiptSizeKb ? ` · ${receiptSizeKb} KB` : ""}
                                  </p>
                                </div>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={clearReceiptAttachment}
                                disabled={formFieldsDisabled}
                                aria-label="Quitar comprobante adjunto"
                                className="shrink-0 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive"
                              >
                                <X className="size-4" aria-hidden="true" />
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={formFieldsDisabled || uploadingReceipt}
                              onClick={() => receiptInputRef.current?.click()}
                              className="w-full rounded-xl"
                            >
                              {uploadingReceipt ? (
                                <>
                                  <Spinner data-icon="inline-start" />
                                  Optimizando y subiendo captura...
                                </>
                              ) : (
                                <>
                                  <Upload data-icon="inline-start" />
                                  Adjuntar captura del pago (opcional)
                                </>
                              )}
                            </Button>
                          )}
                          <FieldDescription>
                            Se comprime automáticamente y queda resguardada de
                            forma privada solo para Control de Estudios.
                          </FieldDescription>
                        </Field>
                      </div>
                    ) : null}

                    {paymentMethod === "taquilla" ? (
                      <Alert>
                        <Receipt aria-hidden="true" />
                        <AlertTitle>Pago presencial en Secretaría</AlertTitle>
                        <AlertDescription>
                          {paymentSettings.cashierInstructions ??
                            "Tu solicitud quedará registrada como pendiente de pago en taquilla. Acude a Control de Estudios con tu código de trámite para confirmar el arancel y retirar tu constancia."}
                        </AlertDescription>
                      </Alert>
                    ) : null}

                    {paymentMethod === "exoneracion" ? (
                      <Field>
                        <FieldLabel htmlFor="payment-exoneration-note">
                          Justificación de exoneración (obligatorio)
                        </FieldLabel>
                        <Textarea
                          id="payment-exoneration-note"
                          rows={3}
                          value={paymentNote}
                          onChange={(e) => {
                            setPaymentNote(e.target.value);
                            if (formError) setFormError(null);
                          }}
                          placeholder="Explica brevemente tu situación o el motivo por el cual solicitas la exoneración del arancel..."
                          disabled={formFieldsDisabled}
                          className="siga-glass-inner rounded-xl"
                        />
                        <FieldDescription>
                          Mínimo 10 caracteres. Control de Estudios o Dirección
                          evaluará tu solicitud de exoneración.
                        </FieldDescription>
                      </Field>
                    ) : null}
                  </>
                ) : null}

                    <Field data-invalid={Boolean(formError) || undefined}>
                      <FieldLabel htmlFor="request-reason-input">
                        Detalle o justificación{" "}
                        {requestType === "revision_notas"
                          ? "(obligatorio)"
                          : "(opcional)"}
                      </FieldLabel>
                      <Textarea
                        id="request-reason-input"
                        rows={3}
                        value={reason}
                        onChange={(e) => {
                          setReason(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder={
                          requestType === "revision_notas"
                            ? "Indica asignatura, momento pedagógico y evaluación a revisar..."
                            : "Ej. Requerida para trámite de beca o pasantías..."
                        }
                        aria-invalid={Boolean(formError) || undefined}
                        className="siga-glass-inner rounded-xl"
                      />
                      <FieldDescription>
                        Máximo 600 caracteres. Las constancias y solvencias
                        pueden solicitarse una vez cada 30 días.
                      </FieldDescription>
                      {formError ? <FieldError>{formError}</FieldError> : null}
                    </Field>

                    <Button
                      type="submit"
                      disabled={submitting || uploadingReceipt || !enrollment}
                      className="w-full rounded-xl"
                    >
                      {submitting ? (
                        <>
                          <Spinner data-icon="inline-start" />
                          Enviando solicitud...
                        </>
                      ) : !enrollment ? (
                        "Requiere matrícula activa"
                      ) : (
                        <>
                          <Send data-icon="inline-start" />
                          Enviar solicitud a Secretaría
                        </>
                      )}
                    </Button>
                  </>
                )}
              </FieldGroup>
            </form>
          </CardContent>
        </Card>

        {/* Columna derecha: Seguimiento en tiempo real + Documentos Emitidos */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {/* Documentos Oficiales Emitidos */}
          <Card className="siga-glass-surface rounded-[28px]">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Documentos Oficiales Listos para Descargar
                  </CardTitle>
                  <CardDescription>
                    PDFs generados en tu navegador con código QR anti-forjamiento
                    verificable en el portal público de validación.
                  </CardDescription>
                </div>
                <Badge variant="secondary" className="tabular-nums">
                  {officialDocs.length} emitido(s)
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              {officialDocs.length === 0 ? (
                <Empty className="siga-glass-inner rounded-2xl border border-dashed py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <FileCheck2 aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle className="text-base">
                      Sin documentos oficiales emitidos todavía
                    </EmptyTitle>
                    <EmptyDescription>
                      Cuando Control de Estudios apruebe una constancia,
                      solvencia o boletín, aparecerá aquí listo para descargar
                      en PDF.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {officialDocs.map((doc) => {
                    const isDownloading = downloadingDocId === doc.id;
                    const docLabel =
                      OFFICIAL_DOCUMENT_TYPE_LABELS[doc.documentType] ??
                      doc.documentType;
                    const linkedRequest = requestByDocumentId.get(doc.id);

                    return (
                      <div
                        key={doc.id}
                        className="siga-glass-inner flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {docLabel}
                            </span>
                            <Badge
                              variant={
                                doc.status === "valid"
                                  ? "default"
                                  : "destructive"
                              }
                            >
                              {doc.status === "valid" ? "Válido" : "Revocado"}
                            </Badge>
                            {linkedRequest?.status === "delivered" ? (
                              <Badge variant="secondary">Entregado</Badge>
                            ) : null}
                            {linkedRequest && linkedRequest.feeAmountBs > 0 ? (
                              <Badge
                                variant="outline"
                                className={getPaymentStatusBadgeClasses(
                                  linkedRequest.paymentStatus
                                )}
                              >
                                {
                                  TRAMITE_PAYMENT_STATUS_LABELS[
                                    linkedRequest.paymentStatus
                                  ]
                                }
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Código:{" "}
                            <span className="font-mono font-medium text-foreground">
                              {doc.verificationCode}
                            </span>{" "}
                            · Emitido el {formatCaracasDate(doc.issuedAt)}
                          </p>
                          {linkedRequest?.resolutionNote ? (
                            <p className="mt-1.5 rounded-xl border border-border/60 bg-background/60 px-3 py-1.5 text-xs text-foreground">
                              <strong className="font-semibold">
                                Observación de Control de Estudios:
                              </strong>{" "}
                              {linkedRequest.resolutionNote}
                            </p>
                          ) : null}
                          {doc.status === "revoked" && doc.revocationReason ? (
                            <p className="mt-1 text-xs text-destructive">
                              Motivo de anulación: {doc.revocationReason}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button asChild size="sm" variant="outline">
                            <Link
                              href={`/verificar?code=${encodeURIComponent(doc.verificationCode)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink data-icon="inline-start" />
                              Verificar
                            </Link>
                          </Button>
                          {doc.status === "valid" ? (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isDownloading}
                              onClick={() => void handleDownloadPdf(doc)}
                            >
                              {isDownloading ? (
                                <>
                                  <Spinner data-icon="inline-start" />
                                  Generando...
                                </>
                              ) : (
                                <>
                                  <Download data-icon="inline-start" />
                                  PDF
                                </>
                              )}
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Historial de Solicitudes */}
          <Card className="siga-glass-surface rounded-[28px]">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Seguimiento de Solicitudes
                  </CardTitle>
                  <CardDescription>
                    Trámites pendientes, en revisión u observados. Al aprobarse
                    una constancia o solvencia, pasa automáticamente a la
                    sección superior para descarga.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="tabular-nums">
                  {trackingRequests.length} en seguimiento
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              {trackingRequests.length === 0 ? (
                <Empty className="siga-glass-inner rounded-2xl border border-dashed py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <FileText aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle className="text-base">
                      {officialDocs.length > 0
                        ? "No tienes solicitudes pendientes en seguimiento"
                        : "No has enviado solicitudes aún"}
                    </EmptyTitle>
                    <EmptyDescription>
                      {officialDocs.length > 0
                        ? "Tus constancias y solvencias aprobadas ya se encuentran disponibles arriba en Documentos Oficiales."
                        : "Usa el formulario de la izquierda para solicitar tu constancia de estudio, inscripción o solvencia."}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {trackingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="siga-glass-inner flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-foreground sm:text-sm">
                            {STUDENT_REQUEST_LABELS[req.requestType] ??
                              req.requestType}
                          </span>
                          <Badge variant={getStatusBadgeVariant(req.status)}>
                            {req.status === "approved" ||
                            req.status === "delivered" ? (
                              <CheckCircle2
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            ) : (
                              <Clock
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            )}
                            {STUDENT_REQUEST_STATUS_LABELS[req.status] ??
                              req.status}
                          </Badge>
                          {req.feeAmountBs > 0 ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                "tabular-nums",
                                getPaymentStatusBadgeClasses(req.paymentStatus)
                              )}
                            >
                              {formatBsAmount(req.feeAmountBs)} ·{" "}
                              {TRAMITE_PAYMENT_STATUS_LABELS[req.paymentStatus]}
                            </Badge>
                          ) : null}
                        </div>

                        {req.feeAmountBs > 0 ? (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                            <span>
                              {TRAMITE_PAYMENT_METHOD_LABELS[req.paymentMethod]}
                            </span>
                            {req.paymentBank ? (
                              <span>· {req.paymentBank}</span>
                            ) : null}
                            {req.paymentReference ? (
                              <span className="font-mono font-medium text-foreground">
                                · Ref. {req.paymentReference}
                              </span>
                            ) : null}
                            {req.paymentDate ? (
                              <span>· Fecha {req.paymentDate}</span>
                            ) : null}
                            {req.hasPaymentReceipt ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewReceiptRequestId(req.id)
                                }
                                className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline"
                              >
                                <ImageIcon
                                  className="size-3"
                                  aria-hidden="true"
                                />
                                Ver comprobante
                              </button>
                            ) : null}
                          </div>
                        ) : null}

                        {req.reason ? (
                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            {req.reason}
                          </p>
                        ) : null}

                        {req.resolutionNote ? (
                          <p className="mt-1.5 rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-xs text-foreground">
                            <strong className="font-semibold">
                              Respuesta de Control de Estudios:
                            </strong>{" "}
                            {req.resolutionNote}
                          </p>
                        ) : null}

                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Ingresada el {formatCaracasDate(req.createdAt)}
                          {req.resolvedAt
                            ? ` · Atendida el ${formatCaracasDate(req.resolvedAt)}`
                            : ""}
                        </p>
                      </div>

                      {req.status === "pending" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setCancelTarget(req)}
                          className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 data-icon="inline-start" />
                          Cancelar
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Confirmación de cancelación */}
      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open && !cancelling) setCancelTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar solicitud pendiente</DialogTitle>
            <DialogDescription>
              ¿Seguro que deseas retirar tu solicitud de{" "}
              <strong>
                {cancelTarget
                  ? STUDENT_REQUEST_LABELS[cancelTarget.requestType]
                  : ""}
              </strong>
              ? Esta acción solo aplica mientras no haya entrado en revisión.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={cancelling}
              onClick={() => setCancelTarget(null)}
            >
              Mantener solicitud
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={cancelling}
              onClick={() => void handleConfirmCancel()}
            >
              {cancelling ? (
                <>
                  <Spinner data-icon="inline-start" />
                  Cancelando...
                </>
              ) : (
                "Sí, cancelar"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Visor privado de comprobante propio */}
      <Dialog
        open={Boolean(previewReceiptRequestId)}
        onOpenChange={(open) => {
          if (!open) setPreviewReceiptRequestId(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Comprobante de pago adjunto</DialogTitle>
            <DialogDescription>
              Archivo privado visible únicamente para ti y el personal de
              Control de Estudios.
            </DialogDescription>
          </DialogHeader>
          {previewReceiptRequestId ? (
            <div className="flex justify-center overflow-hidden rounded-2xl border bg-muted/20 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/tramites/comprobante?requestId=${encodeURIComponent(previewReceiptRequestId)}`}
                alt="Comprobante de pago del trámite"
                loading="lazy"
                decoding="async"
                className="max-h-[65vh] w-auto rounded-xl object-contain"
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewReceiptRequestId(null)}
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
