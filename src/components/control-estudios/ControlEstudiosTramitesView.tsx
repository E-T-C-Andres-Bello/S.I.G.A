"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  Banknote,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  FileText,
  ImageIcon,
  Mail,
  Receipt,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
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
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  issueOfficialDocumentAdminAction,
  manageStudentRequestAdminAction,
  revokeOfficialDocumentAdminAction,
  saveTramiteFeeConfigAdminAction,
} from "@/features/control-estudios/tramites-admin-actions";
import type {
  AdminOfficialDocumentRow,
  AdminStudentRequestRow,
  ControlEstudiosTramitesData,
} from "@/features/control-estudios/tramites-admin-data";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";
import {
  DIRECT_ISSUE_DOCUMENT_TYPES,
  adminDirectIssueDocumentSchema,
  adminManageRequestSchema,
  adminRevokeDocumentSchema,
  canTransitionStudentRequestStatus,
  classifyRequestSla,
  formatRequestReferenceCode,
  resolveDocumentTypeForRequest,
  type AdminManageableTargetStatus,
  type DirectIssueDocumentType,
} from "@/lib/validators/control-estudios-tramites";
import {
  OFFICIAL_DOCUMENT_TYPE_LABELS,
  STUDENT_REQUEST_LABELS,
  STUDENT_REQUEST_STATUSES,
  STUDENT_REQUEST_STATUS_LABELS,
  STUDENT_REQUEST_TYPES,
  type StudentRequestStatus,
  type StudentRequestType,
} from "@/lib/validators/student-portal";
import {
  TRAMITE_PAYMENT_METHOD_LABELS,
  TRAMITE_PAYMENT_STATUS_LABELS,
  adminSaveFeeConfigSchema,
  formatBsAmount,
  requiresAdminPaymentDecision,
  type AdminPaymentDecision,
  type TramitePaymentStatus,
} from "@/lib/validators/tramites-aranceles";

export interface ControlEstudiosTramitesViewProps {
  initialData: ControlEstudiosTramitesData;
  initialTab?: "cola" | "documentos" | "aranceles";
  initialRequestId?: string | null;
  readOnly?: boolean;
}

const ENROLLMENT_STATUS_LABELS: Record<string, string> = {
  pre_enrolled: "Preinscrito",
  active: "Matrícula activa",
  promoted: "Promovido",
  repeating: "Repitiente",
  withdrawn: "Retirado",
  graduated: "Egresado",
};

function formatCaracasDateTime(iso: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    dateStyle: "medium",
    timeStyle: "short",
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

function getPaymentBadgeClasses(status: TramitePaymentStatus): string {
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

type PaymentFilterKey =
  | "all"
  | "pending_verification"
  | "pending_cashier"
  | "settled"
  | "free";

interface EditableFeeDraft {
  requestType: StudentRequestType;
  amountBs: string;
  isActive: boolean;
  notes: string;
}

export function ControlEstudiosTramitesView({
  initialData,
  initialTab = "cola",
  initialRequestId = null,
  readOnly = false,
}: ControlEstudiosTramitesViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<
    "cola" | "documentos" | "aranceles"
  >(initialTab);
  const [isRefreshing, startRefreshTransition] = React.useTransition();

  // Filtros de Cola de Trámites
  const [reqSearch, setReqSearch] = React.useState("");
  const [reqStatusFilter, setReqStatusFilter] = React.useState<
    "open" | "all" | StudentRequestStatus
  >("open");
  const [reqTypeFilter, setReqTypeFilter] = React.useState<
    "all" | StudentRequestType
  >("all");
  const [reqMencionFilter, setReqMencionFilter] = React.useState<string>("all");
  const [reqPaymentFilter, setReqPaymentFilter] =
    React.useState<PaymentFilterKey>("all");

  // Filtros de Documentos Oficiales
  const [docSearch, setDocSearch] = React.useState("");
  const [docStatusFilter, setDocStatusFilter] = React.useState<
    "all" | "valid" | "revoked"
  >("all");
  const [docTypeFilter, setDocTypeFilter] = React.useState<string>("all");

  // Diálogo de gestión de solicitud
  const [selectedRequest, setSelectedRequest] =
    React.useState<AdminStudentRequestRow | null>(() =>
      initialRequestId
        ? (initialData.requests.find((r) => r.id === initialRequestId) ?? null)
        : null
    );
  const [resolutionNote, setResolutionNote] = React.useState("");
  const [workspaceEmail, setWorkspaceEmail] = React.useState("");
  const [paymentDecision, setPaymentDecision] = React.useState<
    "" | "verified" | "exonerated"
  >("");
  const [manageError, setManageError] = React.useState<string | null>(null);
  const [managingAction, setManagingAction] =
    React.useState<AdminManageableTargetStatus | null>(null);

  // Estado del editor de Aranceles y Datos de Pago
  const [feeDrafts, setFeeDrafts] = React.useState<EditableFeeDraft[]>(() =>
    initialData.feeConfigs.map((f) => ({
      requestType: f.requestType,
      amountBs: String(f.amountBs),
      isActive: f.isActive,
      notes: f.notes ?? "",
    }))
  );
  const [pmBank, setPmBank] = React.useState(
    () => initialData.paymentSettings.pagoMovilBank ?? ""
  );
  const [pmPhone, setPmPhone] = React.useState(
    () => initialData.paymentSettings.pagoMovilPhone ?? ""
  );
  const [pmRif, setPmRif] = React.useState(
    () => initialData.paymentSettings.pagoMovilRifOrCi ?? ""
  );
  const [accountHolder, setAccountHolder] = React.useState(
    () => initialData.paymentSettings.accountHolderName ?? ""
  );
  const [transferAccount, setTransferAccount] = React.useState(
    () => initialData.paymentSettings.transferAccountNumber ?? ""
  );
  const [cashierInstructions, setCashierInstructions] = React.useState(
    () => initialData.paymentSettings.cashierInstructions ?? ""
  );
  const [allowExoneration, setAllowExoneration] = React.useState(
    () => initialData.paymentSettings.allowExonerationRequest
  );
  const [feeConfigError, setFeeConfigError] = React.useState<string | null>(
    null
  );
  const [savingFeeConfig, setSavingFeeConfig] = React.useState(false);

  // Sincronizar editor de aranceles cuando lleguen datos frescos del servidor
  React.useEffect(() => {
    setFeeDrafts(
      initialData.feeConfigs.map((f) => ({
        requestType: f.requestType,
        amountBs: String(f.amountBs),
        isActive: f.isActive,
        notes: f.notes ?? "",
      }))
    );
    setPmBank(initialData.paymentSettings.pagoMovilBank ?? "");
    setPmPhone(initialData.paymentSettings.pagoMovilPhone ?? "");
    setPmRif(initialData.paymentSettings.pagoMovilRifOrCi ?? "");
    setAccountHolder(initialData.paymentSettings.accountHolderName ?? "");
    setTransferAccount(initialData.paymentSettings.transferAccountNumber ?? "");
    setCashierInstructions(
      initialData.paymentSettings.cashierInstructions ?? ""
    );
    setAllowExoneration(initialData.paymentSettings.allowExonerationRequest);
  }, [initialData.feeConfigs, initialData.paymentSettings]);

  // Diálogo de emisión directa de oficio
  const [issueOpen, setIssueOpen] = React.useState(false);
  const [studentQuery, setStudentQuery] = React.useState("");
  const [selectedStudentId, setSelectedStudentId] = React.useState("");
  const [directDocType, setDirectDocType] =
    React.useState<DirectIssueDocumentType>("constancia_estudio");
  const [directDocNote, setDirectDocNote] = React.useState("");
  const [directIssueError, setDirectIssueError] = React.useState<string | null>(
    null
  );
  const [issuingDirect, setIssuingDirect] = React.useState(false);

  // Diálogo de revocación de documento
  const [revokeTarget, setRevokeTarget] =
    React.useState<AdminOfficialDocumentRow | null>(null);
  const [revokeReason, setRevokeReason] = React.useState("");
  const [revokeError, setRevokeError] = React.useState<string | null>(null);
  const [revoking, setRevoking] = React.useState(false);

  // Descarga PDF client-side
  const [downloadingDocId, setDownloadingDocId] = React.useState<string | null>(
    null
  );

  // Bloqueos sincrónicos anti-doble envío
  const manageLockRef = React.useRef(false);
  const directIssueLockRef = React.useRef(false);
  const revokeLockRef = React.useRef(false);
  const downloadLockRef = React.useRef(false);
  const saveFeeLockRef = React.useRef(false);

  const documentsById = React.useMemo(() => {
    const map = new Map<string, AdminOfficialDocumentRow>();
    for (const d of initialData.documents) {
      map.set(d.id, d);
    }
    return map;
  }, [initialData.documents]);

  const availableMenciones = React.useMemo(() => {
    const set = new Set<string>();
    for (const req of initialData.requests) {
      if (req.enrollment.mencionName) set.add(req.enrollment.mencionName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [initialData.requests]);

  const availableDocTypes = React.useMemo(() => {
    const set = new Set<string>(DIRECT_ISSUE_DOCUMENT_TYPES);
    for (const doc of initialData.documents) {
      set.add(doc.documentType);
    }
    return Array.from(set);
  }, [initialData.documents]);

  // Sincronizar campos del diálogo al abrir una solicitud
  React.useEffect(() => {
    if (!selectedRequest) return;
    setResolutionNote(selectedRequest.resolutionNote ?? "");
    setWorkspaceEmail(selectedRequest.student.institutionalEmail ?? "");
    setPaymentDecision(
      selectedRequest.payment.status === "verified" ||
        selectedRequest.payment.status === "exonerated"
        ? selectedRequest.payment.status
        : ""
    );
    setManageError(null);
  }, [selectedRequest]);

  // Si los datos del servidor cambian tras router.refresh(), mantener sincronizado el modal si sigue abierto
  React.useEffect(() => {
    if (!selectedRequest) return;
    const fresh = initialData.requests.find((r) => r.id === selectedRequest.id);
    if (fresh && fresh.updatedAt !== selectedRequest.updatedAt) {
      setSelectedRequest(fresh);
    }
  }, [initialData.requests, selectedRequest]);

  const filteredRequests = React.useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return initialData.requests.filter((req) => {
      if (reqStatusFilter === "open") {
        if (req.status !== "pending" && req.status !== "in_review") return false;
      } else if (reqStatusFilter !== "all" && req.status !== reqStatusFilter) {
        return false;
      }

      if (reqTypeFilter !== "all" && req.requestType !== reqTypeFilter) {
        return false;
      }

      if (
        reqMencionFilter !== "all" &&
        (req.enrollment.mencionName ?? "") !== reqMencionFilter
      ) {
        return false;
      }

      if (reqPaymentFilter === "pending_verification") {
        if (req.payment.status !== "pending_verification") return false;
      } else if (reqPaymentFilter === "pending_cashier") {
        if (req.payment.status !== "pending_cashier") return false;
      } else if (reqPaymentFilter === "settled") {
        if (
          req.payment.status !== "verified" &&
          req.payment.status !== "exonerated"
        ) {
          return false;
        }
      } else if (reqPaymentFilter === "free") {
        if (req.payment.feeAmountBs > 0) return false;
      }

      if (!q) return true;
      const refCode = formatRequestReferenceCode(req.id).toLowerCase();
      return (
        req.student.fullName.toLowerCase().includes(q) ||
        req.student.cedula.toLowerCase().includes(q) ||
        formatVenezuelanCedulaDisplay(req.student.cedula)
          .toLowerCase()
          .includes(q) ||
        refCode.includes(q) ||
        (req.officialDocumentCode ?? "").toLowerCase().includes(q) ||
        (req.payment.reference ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    initialData.requests,
    reqMencionFilter,
    reqPaymentFilter,
    reqSearch,
    reqStatusFilter,
    reqTypeFilter,
  ]);

  const filteredDocuments = React.useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return initialData.documents.filter((doc) => {
      if (docStatusFilter !== "all" && doc.status !== docStatusFilter) {
        return false;
      }
      if (docTypeFilter !== "all" && doc.documentType !== docTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        doc.verificationCode.toLowerCase().includes(q) ||
        doc.student.fullName.toLowerCase().includes(q) ||
        doc.student.cedula.toLowerCase().includes(q) ||
        formatVenezuelanCedulaDisplay(doc.student.cedula)
          .toLowerCase()
          .includes(q)
      );
    });
  }, [docSearch, docStatusFilter, docTypeFilter, initialData.documents]);

  const filteredStudentsForDirectIssue = React.useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    const list = !q
      ? initialData.studentsDirectory
      : initialData.studentsDirectory.filter(
          (s) =>
            s.fullName.toLowerCase().includes(q) ||
            s.cedula.toLowerCase().includes(q) ||
            formatVenezuelanCedulaDisplay(s.cedula).toLowerCase().includes(q)
        );
    return list.slice(0, 60);
  }, [initialData.studentsDirectory, studentQuery]);

  const handleRefresh = () => {
    startRefreshTransition(() => {
      router.refresh();
    });
  };

  const handleDownloadAdminPdf = async (doc: AdminOfficialDocumentRow) => {
    if (downloadLockRef.current) return;
    downloadLockRef.current = true;
    setDownloadingDocId(doc.id);

    try {
      const { downloadOfficialDocumentPdf } = await import(
        "@/components/pdf/OfficialDocumentPdf"
      );
      await downloadOfficialDocumentPdf(
        {
          id: doc.id,
          verificationCode: doc.verificationCode,
          documentHash: doc.documentHash,
          documentType: doc.documentType,
          status: doc.status,
          issuedAt: doc.issuedAt,
          revokedAt: doc.revokedAt,
          revocationReason: doc.revocationReason,
          payloadSnapshot: doc.payloadSnapshot,
        },
        {
          fullName: doc.student.fullName,
          cedulaDisplay: formatVenezuelanCedulaDisplay(doc.student.cedula),
          institutionalEmail: doc.student.institutionalEmail,
          mencionName: doc.student.mencionName,
          gradeYear: doc.student.gradeYear,
          sectionLetter: doc.student.sectionLetter,
          schoolYearName: doc.student.schoolYearName,
        }
      );
      toast.success(`PDF generado (${doc.verificationCode}).`);
    } catch {
      toast.error(
        "No se pudo generar el PDF en este navegador. Intenta de nuevo."
      );
    } finally {
      setDownloadingDocId(null);
      downloadLockRef.current = false;
    }
  };

  const handleManageRequest = async (nextStatus: AdminManageableTargetStatus) => {
    if (!selectedRequest || manageLockRef.current) return;

    const decisionToSend: AdminPaymentDecision | undefined =
      selectedRequest.payment.feeAmountBs > 0
        ? nextStatus === "rejected"
          ? "rejected"
          : paymentDecision || undefined
        : undefined;

    const payload = {
      requestId: selectedRequest.id,
      requestType: selectedRequest.requestType,
      nextStatus,
      resolutionNote: resolutionNote.trim() || undefined,
      institutionalEmail:
        selectedRequest.requestType === "activacion_workspace" &&
        nextStatus === "approved"
          ? workspaceEmail.trim() || undefined
          : undefined,
      issueDocument: nextStatus === "approved",
      paymentDecision: decisionToSend,
      feeAmountBs: selectedRequest.payment.feeAmountBs,
      currentPaymentStatus: selectedRequest.payment.status,
    };

    const parsed = adminManageRequestSchema.safeParse(payload);
    if (!parsed.success) {
      setManageError(
        parsed.error.issues[0]?.message ??
          "Revisa los datos antes de confirmar la acción."
      );
      return;
    }

    manageLockRef.current = true;
    setManageError(null);
    setManagingAction(nextStatus);

    try {
      const res = await manageStudentRequestAdminAction(parsed.data);
      if (!res.ok) {
        setManageError(res.message);
        toast.error(res.message);
        return;
      }

      if (res.data.officialDocument) {
        toast.success(
          `Trámite aprobado y documento emitido (${res.data.officialDocument.verificationCode}).`
        );
      } else {
        const label =
          STUDENT_REQUEST_STATUS_LABELS[
            nextStatus as StudentRequestStatus
          ] ?? nextStatus;
        toast.success(`Solicitud actualizada a «${label}».`);
      }

      setSelectedRequest(null);
      router.refresh();
    } finally {
      setManagingAction(null);
      manageLockRef.current = false;
    }
  };

  const handleDirectIssueSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (directIssueLockRef.current) return;

    const parsed = adminDirectIssueDocumentSchema.safeParse({
      studentUserId: selectedStudentId,
      documentType: directDocType,
      note: directDocNote.trim() || undefined,
    });

    if (!parsed.success) {
      setDirectIssueError(
        parsed.error.issues[0]?.message ??
          "Selecciona un estudiante y el tipo de documento."
      );
      return;
    }

    directIssueLockRef.current = true;
    setDirectIssueError(null);
    setIssuingDirect(true);

    try {
      const res = await issueOfficialDocumentAdminAction(parsed.data);
      if (!res.ok) {
        setDirectIssueError(res.message);
        toast.error(res.message);
        return;
      }

      toast.success(
        `Documento oficial emitido (${res.data.officialDocument.verificationCode}).`
      );
      setIssueOpen(false);
      setSelectedStudentId("");
      setStudentQuery("");
      setDirectDocNote("");
      setActiveTab("documentos");
      router.refresh();
    } finally {
      setIssuingDirect(false);
      directIssueLockRef.current = false;
    }
  };

  const handleConfirmRevoke = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!revokeTarget || revokeLockRef.current) return;

    const parsed = adminRevokeDocumentSchema.safeParse({
      documentId: revokeTarget.id,
      reason: revokeReason,
    });

    if (!parsed.success) {
      setRevokeError(
        parsed.error.issues[0]?.message ??
          "Indica un motivo válido de revocación."
      );
      return;
    }

    revokeLockRef.current = true;
    setRevokeError(null);
    setRevoking(true);

    try {
      const res = await revokeOfficialDocumentAdminAction(parsed.data);
      if (!res.ok) {
        setRevokeError(res.message);
        toast.error(res.message);
        return;
      }

      toast.success(
        `Documento ${revokeTarget.verificationCode} revocado correctamente.`
      );
      setRevokeTarget(null);
      setRevokeReason("");
      router.refresh();
    } finally {
      setRevoking(false);
      revokeLockRef.current = false;
    }
  };

  const handleSaveFeeConfig = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (saveFeeLockRef.current) return;

    const parsed = adminSaveFeeConfigSchema.safeParse({
      fees: feeDrafts.map((d) => ({
        requestType: d.requestType,
        amountBs: Number(d.amountBs.replace(",", ".")),
        isActive: d.isActive,
        notes: d.notes.trim() || null,
      })),
      paymentSettings: {
        pagoMovilBank: pmBank.trim() || null,
        pagoMovilPhone: pmPhone.trim() || null,
        pagoMovilRifOrCi: pmRif.trim() || null,
        accountHolderName: accountHolder.trim() || null,
        transferAccountNumber: transferAccount.trim() || null,
        cashierInstructions: cashierInstructions.trim() || null,
        allowExonerationRequest: allowExoneration,
      },
    });

    if (!parsed.success) {
      const errMsg =
        parsed.error.issues[0]?.message ??
        "Revisa los montos en Bs. y los datos de pago.";
      setFeeConfigError(errMsg);
      toast.error(errMsg);
      return;
    }

    saveFeeLockRef.current = true;
    setFeeConfigError(null);
    setSavingFeeConfig(true);

    try {
      const res = await saveTramiteFeeConfigAdminAction(parsed.data);
      if (!res.ok) {
        setFeeConfigError(res.message);
        toast.error(res.message);
        return;
      }

      toast.success("Aranceles y datos de pago actualizados.");
      router.refresh();
    } finally {
      setSavingFeeConfig(false);
      saveFeeLockRef.current = false;
    }
  };

  const linkedDocForSelected = selectedRequest?.officialDocumentId
    ? (documentsById.get(selectedRequest.officialDocumentId) ?? null)
    : null;

  const autoDocTypeForSelected = selectedRequest
    ? resolveDocumentTypeForRequest(selectedRequest.requestType)
    : null;

  const requiresPaymentDecisionForSelected = selectedRequest
    ? requiresAdminPaymentDecision({
        feeAmountBs: selectedRequest.payment.feeAmountBs,
        currentPaymentStatus: selectedRequest.payment.status,
        nextStatus: "approved",
      })
    : false;

  const approveBlockedByPayment =
    requiresPaymentDecisionForSelected &&
    paymentDecision !== "verified" &&
    paymentDecision !== "exonerated";

  const { sla } = initialData;

  return (
    <div className="font-hero flex flex-col gap-5 pb-8">
      {/* Cabecera */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-normal tracking-[-0.03em] text-foreground sm:text-[2.15rem]">
            Trámites y Documentos Oficiales
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Atiende las solicitudes de Secretaría, emite constancias verificables
            con código QR y controla su vigencia oficial.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={handleRefresh}
            className="rounded-xl"
          >
            {isRefreshing ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RefreshCw data-icon="inline-start" />
            )}
            Actualizar
          </Button>
          {!readOnly && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setDirectIssueError(null);
                setIssueOpen(true);
              }}
              className="rounded-xl"
            >
              <FilePlus2 data-icon="inline-start" />
              Emitir documento de oficio
            </Button>
          )}
        </div>
      </header>

      {readOnly && (
        <div className="siga-subsurface rounded-2xl border px-4 py-2.5 text-xs text-muted-foreground">
          Vista de supervisión en solo lectura. Puedes consultar solicitudes, documentos emitidos y aranceles vigentes sin aprobar, emitir ni revocar trámites.
        </div>
      )}

      {/* Franja KPI SLA */}
      <section
        aria-label="Resumen de tiempos y volumen de trámites"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <div className="siga-surface rounded-2xl border p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Pendientes</span>
            <Clock className="size-3.5 text-primary" aria-hidden="true" />
          </div>
          <p className="font-kpi-num mt-1.5 text-2xl font-light tracking-tight text-foreground tabular-nums">
            {sla.pendingCount}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {sla.inReviewCount} en revisión activa
          </p>
        </div>

        <div className="siga-surface rounded-2xl border p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Demorados (&gt; 48 h)</span>
            <AlertTriangle
              className={cn(
                "size-3.5",
                sla.overdue48hCount > 0
                  ? "text-destructive"
                  : "text-emerald-600 dark:text-emerald-400"
              )}
              aria-hidden="true"
            />
          </div>
          <p className="font-kpi-num mt-1.5 text-2xl font-light tracking-tight text-foreground tabular-nums">
            {sla.overdue48hCount}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {sla.overdue48hCount === 0
              ? "Sin retrasos críticos"
              : "Requieren atención prioritaria"}
          </p>
        </div>

        <div className="siga-surface rounded-2xl border p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Tiempo promedio</span>
            <ShieldCheck
              className="size-3.5 text-sky-600 dark:text-sky-400"
              aria-hidden="true"
            />
          </div>
          <p className="font-kpi-num mt-1.5 text-2xl font-light tracking-tight text-foreground tabular-nums">
            {sla.avgResolutionHours !== null
              ? `${sla.avgResolutionHours} h`
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {sla.approvedCount + sla.deliveredCount} aprobados / entregados
          </p>
        </div>

        <div className="siga-surface rounded-2xl border p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Documentos QR vigentes</span>
            <FileCheck2
              className="size-3.5 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
          </div>
          <p className="font-kpi-num mt-1.5 text-2xl font-light tracking-tight text-foreground tabular-nums">
            {sla.validDocumentsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {sla.revokedDocumentsCount} revocado(s)
          </p>
        </div>
      </section>

      {/* Pestañas principales: Cola de Trámites | Documentos Oficiales | Aranceles y Datos de Pago */}
      <Tabs
        value={activeTab}
        onValueChange={(v) =>
          setActiveTab(
            v === "documentos"
              ? "documentos"
              : v === "aranceles"
                ? "aranceles"
                : "cola"
          )
        }
        className="flex flex-col gap-4"
      >
        <TabsList className="siga-surface h-auto w-full flex-wrap justify-start gap-1 rounded-2xl border p-1 sm:w-fit">
          <TabsTrigger
            value="cola"
            className="flex-none cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <FileText data-icon="inline-start" aria-hidden="true" />
            Cola de Trámites ({sla.pendingCount + sla.inReviewCount} abiertos)
          </TabsTrigger>
          <TabsTrigger
            value="documentos"
            className="flex-none cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <FileCheck2 data-icon="inline-start" aria-hidden="true" />
            Documentos Oficiales ({initialData.documents.length})
          </TabsTrigger>
          <TabsTrigger
            value="aranceles"
            className="flex-none cursor-pointer rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <Banknote data-icon="inline-start" aria-hidden="true" />
            Aranceles y Datos de Pago
          </TabsTrigger>
        </TabsList>

        {/* ==================== PESTAÑA 1: COLA DE TRÁMITES ==================== */}
        <TabsContent value="cola" className="mt-0 flex flex-col gap-4">
          <Card className="siga-surface rounded-[20px]">
            <CardHeader className="gap-3">
              <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                <div>
                  <CardTitle className="text-base">
                    Solicitudes Estudiantiles
                  </CardTitle>
                  <CardDescription>
                    Selecciona cualquier trámite para verificar antecedentes,
                    emitir la constancia con código QR o registrar una respuesta
                    oficial.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-60">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      type="search"
                      value={reqSearch}
                      onChange={(e) => setReqSearch(e.target.value)}
                      placeholder="Estudiante, cédula o TRM-..."
                      aria-label="Buscar solicitud estudiantil"
                      className="siga-subsurface h-9 rounded-xl pl-8 text-xs"
                    />
                  </div>

                  <Select
                    value={reqStatusFilter}
                    onValueChange={(v) =>
                      setReqStatusFilter(
                        v as "open" | "all" | StudentRequestStatus
                      )
                    }
                  >
                    <SelectTrigger
                      aria-label="Filtrar por estado"
                      className="siga-subsurface h-9 w-40 rounded-xl text-xs"
                    >
                      <SelectValue placeholder="Estado" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="open">Abiertos (Cola)</SelectItem>
                        <SelectItem value="all">Todos los estados</SelectItem>
                        {STUDENT_REQUEST_STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>
                            {STUDENT_REQUEST_STATUS_LABELS[st]}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>

                  <Select
                    value={reqTypeFilter}
                    onValueChange={(v) =>
                      setReqTypeFilter(v as "all" | StudentRequestType)
                    }
                  >
                    <SelectTrigger
                      aria-label="Filtrar por tipo de trámite"
                      className="siga-subsurface h-9 w-48 rounded-xl text-xs"
                    >
                      <SelectValue placeholder="Tipo de trámite" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="all">Todos los tipos</SelectItem>
                        {STUDENT_REQUEST_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>
                            {STUDENT_REQUEST_LABELS[t]}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>

                  {availableMenciones.length > 0 ? (
                    <Select
                      value={reqMencionFilter}
                      onValueChange={setReqMencionFilter}
                    >
                      <SelectTrigger
                        aria-label="Filtrar por mención"
                        className="siga-subsurface h-9 w-36 rounded-xl text-xs"
                      >
                        <SelectValue placeholder="Mención" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="all">Todas</SelectItem>
                          {availableMenciones.map((m) => (
                            <SelectItem key={m} value={m}>
                              {m}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  ) : null}

                  <Select
                    value={reqPaymentFilter}
                    onValueChange={(v) =>
                      setReqPaymentFilter(v as PaymentFilterKey)
                    }
                  >
                    <SelectTrigger
                      aria-label="Filtrar por estado de pago"
                      className="siga-subsurface h-9 w-44 rounded-xl text-xs"
                    >
                      <SelectValue placeholder="Estado de pago" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="all">Todos los pagos</SelectItem>
                        <SelectItem value="pending_verification">
                          Por verificar pago
                        </SelectItem>
                        <SelectItem value="pending_cashier">
                          Pendiente en taquilla
                        </SelectItem>
                        <SelectItem value="settled">
                          Verificados / Exonerados
                        </SelectItem>
                        <SelectItem value="free">Gratuitos</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>

            <CardContent>
              {filteredRequests.length === 0 ? (
                <Empty className="siga-subsurface rounded-2xl border border-dashed py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <FileText aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle className="text-base">
                      No hay solicitudes que coincidan con el filtro
                    </EmptyTitle>
                    <EmptyDescription>
                      {reqStatusFilter === "open"
                        ? "No tienes trámites pendientes ni en revisión en este momento. Puedes cambiar el filtro a «Todos los estados» para consultar el historial."
                        : "Ajusta los filtros o el texto de búsqueda para ver otros registros."}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {filteredRequests.map((req) => {
                    const slaInfo = classifyRequestSla(
                      req.slaEnteredAt,
                      req.status
                    );
                    const refCode = formatRequestReferenceCode(req.id);
                    const linkedDoc = req.officialDocumentId
                      ? documentsById.get(req.officialDocumentId)
                      : undefined;

                    return (
                      <div
                        key={req.id}
                        className="siga-subsurface flex flex-col justify-between gap-3 rounded-2xl border p-4 lg:flex-row lg:items-center"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-primary">
                              {refCode}
                            </span>
                            <span className="text-sm font-semibold text-foreground">
                              {STUDENT_REQUEST_LABELS[req.requestType]}
                            </span>
                            <Badge variant={getStatusBadgeVariant(req.status)}>
                              {STUDENT_REQUEST_STATUS_LABELS[req.status]}
                            </Badge>
                            {req.status === "pending" ||
                            req.status === "in_review" ? (
                              <Badge
                                variant={
                                  slaInfo.severity === "critical"
                                    ? "destructive"
                                    : "outline"
                                }
                                className={cn(
                                  "tabular-nums",
                                  slaInfo.severity === "warning" &&
                                    "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                                )}
                              >
                                <Clock
                                  data-icon="inline-start"
                                  aria-hidden="true"
                                />
                                {slaInfo.label}
                              </Badge>
                            ) : null}
                            {req.payment.feeAmountBs > 0 ? (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "tabular-nums",
                                  getPaymentBadgeClasses(req.payment.status)
                                )}
                              >
                                <Banknote
                                  data-icon="inline-start"
                                  aria-hidden="true"
                                />
                                {formatBsAmount(req.payment.feeAmountBs)} ·{" "}
                                {TRAMITE_PAYMENT_STATUS_LABELS[req.payment.status]}
                              </Badge>
                            ) : null}
                          </div>

                          <p className="text-xs text-foreground/90">
                            <strong>{req.student.fullName}</strong> ·{" "}
                            <span className="tabular-nums">
                              {formatVenezuelanCedulaDisplay(req.student.cedula)}
                            </span>
                            {req.enrollment.gradeYear
                              ? ` · ${req.enrollment.gradeYear}.º Año ${req.enrollment.mencionName ?? ""}${req.enrollment.sectionLetter ? ` · Sec. ${req.enrollment.sectionLetter}` : ""}`
                              : " · Sin matrícula asignada"}
                          </p>

                          {req.payment.feeAmountBs > 0 ? (
                            <p className="text-[11px] text-muted-foreground">
                              {TRAMITE_PAYMENT_METHOD_LABELS[req.payment.method]}
                              {req.payment.bank ? ` · ${req.payment.bank}` : ""}
                              {req.payment.reference
                                ? ` · Ref. ${req.payment.reference}`
                                : ""}
                              {req.payment.date ? ` · ${req.payment.date}` : ""}
                              {req.payment.hasReceipt
                                ? " · Incluye captura"
                                : ""}
                            </p>
                          ) : null}

                          {req.reason ? (
                            <p className="line-clamp-2 text-xs text-muted-foreground">
                              Detalle: {req.reason}
                            </p>
                          ) : null}

                          {req.resolutionNote ? (
                            <p className="line-clamp-2 text-xs text-foreground/80">
                              Respuesta oficial: {req.resolutionNote}
                            </p>
                          ) : null}

                          <p className="text-[11px] text-muted-foreground">
                            Ingresada el {formatCaracasDateTime(req.createdAt)}
                            {req.officialDocumentCode
                              ? ` · Documento: ${req.officialDocumentCode}`
                              : ""}
                            {req.resolverName
                              ? ` · Atendida por ${req.resolverName}`
                              : ""}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {linkedDoc && linkedDoc.status === "valid" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={downloadingDocId === linkedDoc.id}
                              onClick={() =>
                                void handleDownloadAdminPdf(linkedDoc)
                              }
                              className="rounded-xl"
                            >
                              {downloadingDocId === linkedDoc.id ? (
                                <Spinner data-icon="inline-start" />
                              ) : (
                                <Download data-icon="inline-start" />
                              )}
                              PDF
                            </Button>
                          ) : null}

                          <Button
                            type="button"
                            size="sm"
                            variant={
                              req.status === "pending" ||
                              req.status === "in_review"
                                ? "default"
                                : "outline"
                            }
                            onClick={() => setSelectedRequest(req)}
                            className="rounded-xl"
                          >
                            {readOnly
                              ? "Ver detalle"
                              : req.status === "pending" ||
                                  req.status === "in_review"
                                ? "Atender trámite"
                                : req.status === "approved"
                                  ? "Gestionar entrega"
                                  : "Ver detalle"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ==================== PESTAÑA 2: DOCUMENTOS OFICIALES ==================== */}
        <TabsContent value="documentos" className="mt-0 flex flex-col gap-4">
          <Card className="siga-surface rounded-[20px]">
            <CardHeader className="gap-3">
              <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
                <div>
                  <CardTitle className="text-base">
                    Registro de Documentos Oficiales Emitidos
                  </CardTitle>
                  <CardDescription>
                    Constancias, solvencias y certificaciones con código QR
                    verificable públicamente. Puedes descargar el PDF o revocar
                    su vigencia.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-60">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      type="search"
                      value={docSearch}
                      onChange={(e) => setDocSearch(e.target.value)}
                      placeholder="Código SIGA-, nombre o cédula"
                      aria-label="Buscar documento oficial"
                      className="siga-subsurface h-9 rounded-xl pl-8 text-xs"
                    />
                  </div>

                  <Select
                    value={docStatusFilter}
                    onValueChange={(v) =>
                      setDocStatusFilter(v as "all" | "valid" | "revoked")
                    }
                  >
                    <SelectTrigger
                      aria-label="Filtrar por vigencia"
                      className="siga-subsurface h-9 w-36 rounded-xl text-xs"
                    >
                      <SelectValue placeholder="Vigencia" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="all">Todos</SelectItem>
                        <SelectItem value="valid">Vigentes</SelectItem>
                        <SelectItem value="revoked">Revocados</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>

                  <Select
                    value={docTypeFilter}
                    onValueChange={setDocTypeFilter}
                  >
                    <SelectTrigger
                      aria-label="Filtrar por tipo documental"
                      className="siga-subsurface h-9 w-48 rounded-xl text-xs"
                    >
                      <SelectValue placeholder="Tipo documental" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="all">Todos los tipos</SelectItem>
                        {availableDocTypes.map((t) => (
                          <SelectItem key={t} value={t}>
                            {OFFICIAL_DOCUMENT_TYPE_LABELS[t] ?? t}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>

            <CardContent>
              {filteredDocuments.length === 0 ? (
                <Empty className="siga-subsurface rounded-2xl border border-dashed py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <FileCheck2 aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle className="text-base">
                      Sin documentos oficiales encontrados
                    </EmptyTitle>
                    <EmptyDescription>
                      Los documentos emitidos al aprobar solicitudes o mediante
                      emisión directa aparecerán listados aquí.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {filteredDocuments.map((doc) => {
                    const docLabel =
                      OFFICIAL_DOCUMENT_TYPE_LABELS[doc.documentType] ??
                      doc.documentType;
                    const isDownloading = downloadingDocId === doc.id;

                    return (
                      <div
                        key={doc.id}
                        className="siga-subsurface flex flex-col justify-between gap-3 rounded-2xl border p-4 lg:flex-row lg:items-center"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-primary">
                              {doc.verificationCode}
                            </span>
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
                              {doc.status === "valid" ? "Vigente" : "Revocado"}
                            </Badge>
                          </div>

                          <p className="text-xs text-foreground/90">
                            <strong>{doc.student.fullName}</strong> ·{" "}
                            <span className="tabular-nums">
                              {formatVenezuelanCedulaDisplay(doc.student.cedula)}
                            </span>
                            {doc.student.gradeYear
                              ? ` · ${doc.student.gradeYear}.º Año ${doc.student.mencionName ?? ""}`
                              : ""}
                          </p>

                          <p className="text-[11px] text-muted-foreground">
                            Emitido el {formatCaracasDateTime(doc.issuedAt)} por{" "}
                            {doc.issuedByName}
                            {doc.status === "revoked" && doc.revokedAt
                              ? ` · Revocado el ${formatCaracasDateTime(doc.revokedAt)}${doc.revokedByName ? ` por ${doc.revokedByName}` : ""}`
                              : ""}
                          </p>

                          {doc.status === "revoked" && doc.revocationReason ? (
                            <p className="text-xs text-destructive">
                              Motivo de revocación: {doc.revocationReason}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="rounded-xl"
                          >
                            <Link
                              href={`/verificar?code=${encodeURIComponent(doc.verificationCode)}`}
                              target="_blank"
                            >
                              <ExternalLink data-icon="inline-start" />
                              Verificar
                            </Link>
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isDownloading}
                            onClick={() => void handleDownloadAdminPdf(doc)}
                            className="rounded-xl"
                          >
                            {isDownloading ? (
                              <Spinner data-icon="inline-start" />
                            ) : (
                              <Download data-icon="inline-start" />
                            )}
                            PDF
                          </Button>

                          {!readOnly && doc.status === "valid" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setRevokeTarget(doc);
                                setRevokeReason("");
                                setRevokeError(null);
                              }}
                              className="rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Ban data-icon="inline-start" />
                              Revocar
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
        </TabsContent>

        {/* ==================== PESTAÑA 3: ARANCELES Y DATOS DE PAGO ==================== */}
        <TabsContent value="aranceles" className="mt-0 flex flex-col gap-4">
          <form
            onSubmit={handleSaveFeeConfig}
            noValidate
            className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12"
          >
            {/* Tarifario editable en Bolívares */}
            <Card className="siga-surface rounded-[20px] lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-base">
                  Tarifario de Aranceles en Bolívares (Bs.)
                </CardTitle>
                <CardDescription>
                  Define el arancel vigente para cada tipo de trámite. Al enviar
                  una solicitud, el monto queda congelado automáticamente para
                  ese trámite.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {feeDrafts.map((draft, idx) => {
                  const original = initialData.feeConfigs.find(
                    (f) => f.requestType === draft.requestType
                  );
                  const numericPreview = Number(draft.amountBs.replace(",", "."));
                  const previewLabel =
                    !draft.isActive ||
                    !Number.isFinite(numericPreview) ||
                    numericPreview <= 0
                      ? "Gratuito"
                      : formatBsAmount(numericPreview);

                  return (
                    <div
                      key={draft.requestType}
                      className="siga-subsurface flex flex-col gap-3 rounded-2xl border p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {STUDENT_REQUEST_LABELS[draft.requestType]}
                          </p>
                          {original?.updatedAt ? (
                            <p className="text-[11px] text-muted-foreground">
                              Actualizado el{" "}
                              {formatCaracasDateTime(original.updatedAt)}
                              {original.updatedByName
                                ? ` por ${original.updatedByName}`
                                : ""}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-3">
                          <Badge
                            variant={
                              previewLabel === "Gratuito"
                                ? "secondary"
                                : "default"
                            }
                            className="tabular-nums"
                          >
                            {previewLabel}
                          </Badge>
                          <div className="flex items-center gap-1.5">
                            <Switch
                              id={`fee-active-${draft.requestType}`}
                              checked={draft.isActive}
                              disabled={savingFeeConfig}
                              onCheckedChange={(checked) =>
                                setFeeDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, isActive: checked }
                                      : item
                                  )
                                )
                              }
                            />
                            <label
                              htmlFor={`fee-active-${draft.requestType}`}
                              className="cursor-pointer text-xs text-muted-foreground"
                            >
                              Activo
                            </label>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <Field className="sm:col-span-4">
                          <FieldLabel htmlFor={`fee-amount-${draft.requestType}`}>
                            Monto (Bs.)
                          </FieldLabel>
                          <Input
                            id={`fee-amount-${draft.requestType}`}
                            type="number"
                            inputMode="decimal"
                            min={0}
                            max={100000000}
                            step="0.01"
                            value={draft.amountBs}
                            disabled={savingFeeConfig || !draft.isActive}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFeeDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, amountBs: val } : item
                                )
                              );
                              if (feeConfigError) setFeeConfigError(null);
                            }}
                            className="siga-subsurface rounded-xl font-mono tabular-nums"
                          />
                        </Field>

                        <Field className="sm:col-span-8">
                          <FieldLabel htmlFor={`fee-note-${draft.requestType}`}>
                            Nota visible para el estudiante (opcional)
                          </FieldLabel>
                          <Input
                            id={`fee-note-${draft.requestType}`}
                            value={draft.notes}
                            maxLength={300}
                            disabled={savingFeeConfig}
                            placeholder="Ej. Incluye emisión digital verificable por código QR..."
                            onChange={(e) => {
                              const val = e.target.value;
                              setFeeDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, notes: val } : item
                                )
                              );
                              if (feeConfigError) setFeeConfigError(null);
                            }}
                            className="siga-subsurface rounded-xl"
                          />
                        </Field>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Datos de Pago Móvil, Transferencia y Taquilla */}
            <Card className="siga-surface rounded-[20px] lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-base">
                  Canales de Pago Institucionales
                </CardTitle>
                <CardDescription>
                  Información que ven los estudiantes en su portal al solicitar
                  un trámite con arancel. Editable por Control de Estudios y
                  Dirección.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="pm-bank-input">
                      Banco (Pago Móvil)
                    </FieldLabel>
                    <Input
                      id="pm-bank-input"
                      value={pmBank}
                      maxLength={120}
                      disabled={savingFeeConfig}
                      placeholder="Ej. Banco de Venezuela (0102)"
                      onChange={(e) => {
                        setPmBank(e.target.value);
                        if (feeConfigError) setFeeConfigError(null);
                      }}
                      className="siga-subsurface rounded-xl"
                    />
                  </Field>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="pm-phone-input">
                        Teléfono Pago Móvil
                      </FieldLabel>
                      <Input
                        id="pm-phone-input"
                        value={pmPhone}
                        maxLength={30}
                        disabled={savingFeeConfig}
                        placeholder="Ej. 0414-0000000"
                        onChange={(e) => {
                          setPmPhone(e.target.value);
                          if (feeConfigError) setFeeConfigError(null);
                        }}
                        className="siga-subsurface rounded-xl font-mono"
                      />
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="pm-rif-input">
                        RIF o Cédula
                      </FieldLabel>
                      <Input
                        id="pm-rif-input"
                        value={pmRif}
                        maxLength={30}
                        disabled={savingFeeConfig}
                        placeholder="Ej. G-20000000-0"
                        onChange={(e) => {
                          setPmRif(e.target.value);
                          if (feeConfigError) setFeeConfigError(null);
                        }}
                        className="siga-subsurface rounded-xl font-mono uppercase"
                      />
                    </Field>
                  </div>

                  <Field>
                    <FieldLabel htmlFor="pm-holder-input">
                      Titular / Beneficiario
                    </FieldLabel>
                    <Input
                      id="pm-holder-input"
                      value={accountHolder}
                      maxLength={160}
                      disabled={savingFeeConfig}
                      placeholder='Ej. E.T.C. "Andrés Bello" — Administración'
                      onChange={(e) => {
                        setAccountHolder(e.target.value);
                        if (feeConfigError) setFeeConfigError(null);
                      }}
                      className="siga-subsurface rounded-xl"
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="pm-transfer-account">
                      Cuenta bancaria para transferencia (opcional)
                    </FieldLabel>
                    <Input
                      id="pm-transfer-account"
                      value={transferAccount}
                      maxLength={40}
                      disabled={savingFeeConfig}
                      placeholder="20 dígitos de cuenta institucional"
                      onChange={(e) => {
                        setTransferAccount(e.target.value);
                        if (feeConfigError) setFeeConfigError(null);
                      }}
                      className="siga-subsurface rounded-xl font-mono"
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="pm-cashier-instructions">
                      Instrucciones para pago presencial en taquilla
                    </FieldLabel>
                    <Textarea
                      id="pm-cashier-instructions"
                      rows={3}
                      value={cashierInstructions}
                      maxLength={600}
                      disabled={savingFeeConfig}
                      placeholder="Horario de taquilla y pasos para cancelar presencialmente..."
                      onChange={(e) => {
                        setCashierInstructions(e.target.value);
                        if (feeConfigError) setFeeConfigError(null);
                      }}
                      className="siga-subsurface rounded-xl"
                    />
                  </Field>

                  <div className="siga-subsurface flex items-center justify-between gap-3 rounded-2xl border p-3.5">
                    <div className="min-w-0">
                      <label
                        htmlFor="allow-exoneration-switch"
                        className="block cursor-pointer text-xs font-semibold text-foreground"
                      >
                        Permitir solicitudes de exoneración
                      </label>
                      <p className="text-[11px] text-muted-foreground">
                        Habilita que los estudiantes puedan solicitar
                        exoneración por caso social sujeta a aprobación.
                      </p>
                    </div>
                    <Switch
                      id="allow-exoneration-switch"
                      checked={allowExoneration}
                      disabled={savingFeeConfig}
                      onCheckedChange={setAllowExoneration}
                    />
                  </div>

                  {initialData.paymentSettings.updatedAt ? (
                    <p className="text-[11px] text-muted-foreground">
                      Última actualización:{" "}
                      {formatCaracasDateTime(
                        initialData.paymentSettings.updatedAt
                      )}
                      {initialData.paymentSettings.updatedByName
                        ? ` por ${initialData.paymentSettings.updatedByName}`
                        : ""}
                    </p>
                  ) : null}

                  {feeConfigError ? (
                    <FieldError>{feeConfigError}</FieldError>
                  ) : null}

                  {!readOnly && (
                    <Button
                      type="submit"
                      disabled={savingFeeConfig}
                      className="w-full rounded-xl"
                    >
                      {savingFeeConfig ? (
                        <>
                          <Spinner data-icon="inline-start" />
                          Guardando configuración...
                        </>
                      ) : (
                        <>
                          <Save data-icon="inline-start" />
                          Guardar aranceles y datos de pago
                        </>
                      )}
                    </Button>
                  )}
                </FieldGroup>
              </CardContent>
            </Card>
          </form>
        </TabsContent>
      </Tabs>

      {/* ==================== DIÁLOGO: ATENDER / RESOLVER TRÁMITE ==================== */}
      <Dialog
        open={Boolean(selectedRequest)}
        onOpenChange={(open) => {
          if (!open && !managingAction) {
            setSelectedRequest(null);
            setManageError(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          {selectedRequest ? (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="font-mono">
                    {formatRequestReferenceCode(selectedRequest.id)}
                  </Badge>
                  <Badge
                    variant={getStatusBadgeVariant(selectedRequest.status)}
                  >
                    {STUDENT_REQUEST_STATUS_LABELS[selectedRequest.status]}
                  </Badge>
                </div>
                <DialogTitle>
                  {STUDENT_REQUEST_LABELS[selectedRequest.requestType]}
                </DialogTitle>
                <DialogDescription>
                  Solicitud ingresada el{" "}
                  {formatCaracasDateTime(selectedRequest.createdAt)}.
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col gap-4 py-1">
                {/* Ficha resumida del solicitante */}
                <div className="rounded-2xl border bg-muted/30 p-3.5 text-xs">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <span className="block text-[11px] text-muted-foreground">
                        Estudiante
                      </span>
                      <span className="font-semibold text-foreground">
                        {selectedRequest.student.fullName}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-muted-foreground">
                        Cédula de Identidad
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatVenezuelanCedulaDisplay(
                          selectedRequest.student.cedula
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-muted-foreground">
                        Matrícula y sección
                      </span>
                      <span className="font-medium">
                        {selectedRequest.enrollment.gradeYear
                          ? `${selectedRequest.enrollment.gradeYear}.º Año · ${selectedRequest.enrollment.mencionName ?? "Mención"} · Sec. ${selectedRequest.enrollment.sectionLetter ?? "—"}`
                          : "Sin matrícula asignada"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-muted-foreground">
                        Estatus de matrícula
                      </span>
                      <span className="font-medium">
                        {selectedRequest.enrollment.enrollmentStatus
                          ? (ENROLLMENT_STATUS_LABELS[
                              selectedRequest.enrollment.enrollmentStatus
                            ] ?? selectedRequest.enrollment.enrollmentStatus)
                          : "No registrada"}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="block text-[11px] text-muted-foreground">
                        Correo institucional / respaldo
                      </span>
                      <span className="font-medium">
                        {selectedRequest.student.institutionalEmail ??
                          "Sin correo institucional asignado"}
                        {selectedRequest.student.recoveryEmail
                          ? ` · Respaldo: ${selectedRequest.student.recoveryEmail}`
                          : ""}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Motivo del estudiante */}
                {selectedRequest.reason ? (
                  <div className="rounded-2xl border p-3.5 text-xs">
                    <span className="block text-[11px] font-medium text-muted-foreground">
                      Detalle enviado por el estudiante
                    </span>
                    <p className="mt-1 whitespace-pre-wrap text-foreground">
                      {selectedRequest.reason}
                    </p>
                  </div>
                ) : null}

                {/* Conciliación de Arancel y Comprobante Privado */}
                {selectedRequest.payment.feeAmountBs > 0 ? (
                  <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                        <Receipt
                          className="size-4 text-primary"
                          aria-hidden="true"
                        />
                        Arancel del trámite:{" "}
                        <span className="tabular-nums">
                          {formatBsAmount(selectedRequest.payment.feeAmountBs)}
                        </span>
                      </span>
                      <Badge
                        variant="outline"
                        className={getPaymentBadgeClasses(
                          selectedRequest.payment.status
                        )}
                      >
                        {
                          TRAMITE_PAYMENT_STATUS_LABELS[
                            selectedRequest.payment.status
                          ]
                        }
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <span className="block text-[11px] text-muted-foreground">
                          Modalidad reportada
                        </span>
                        <span className="font-medium text-foreground">
                          {
                            TRAMITE_PAYMENT_METHOD_LABELS[
                              selectedRequest.payment.method
                            ]
                          }
                        </span>
                      </div>
                      {selectedRequest.payment.bank ? (
                        <div>
                          <span className="block text-[11px] text-muted-foreground">
                            Banco emisor
                          </span>
                          <span className="font-medium text-foreground">
                            {selectedRequest.payment.bank}
                          </span>
                        </div>
                      ) : null}
                      {selectedRequest.payment.reference ? (
                        <div>
                          <span className="block text-[11px] text-muted-foreground">
                            N.º de referencia
                          </span>
                          <span className="font-mono font-semibold text-foreground">
                            {selectedRequest.payment.reference}
                          </span>
                        </div>
                      ) : null}
                      {selectedRequest.payment.date ? (
                        <div>
                          <span className="block text-[11px] text-muted-foreground">
                            Fecha de pago
                          </span>
                          <span className="font-medium text-foreground">
                            {selectedRequest.payment.date}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {selectedRequest.payment.note ? (
                      <div className="rounded-xl border border-border/60 bg-background/70 p-2.5">
                        <span className="block text-[11px] font-medium text-muted-foreground">
                          {selectedRequest.payment.method === "exoneracion"
                            ? "Justificación de exoneración del estudiante"
                            : "Nota de pago"}
                        </span>
                        <p className="mt-1 whitespace-pre-wrap text-foreground">
                          {selectedRequest.payment.note}
                        </p>
                      </div>
                    ) : null}

                    {selectedRequest.payment.hasReceipt ? (
                      <div className="flex flex-col gap-2 rounded-xl border bg-background/70 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                            <ImageIcon
                              className="size-3.5 text-primary"
                              aria-hidden="true"
                            />
                            Comprobante privado adjunto
                          </span>
                          <a
                            href={`/api/tramites/comprobante?requestId=${encodeURIComponent(selectedRequest.id)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                          >
                            Abrir tamaño completo
                            <ExternalLink
                              className="size-3"
                              aria-hidden="true"
                            />
                          </a>
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/tramites/comprobante?requestId=${encodeURIComponent(selectedRequest.id)}`}
                          alt="Captura privada del comprobante de pago"
                          className="max-h-56 w-full rounded-lg border object-contain bg-muted/20"
                        />
                      </div>
                    ) : null}

                    {selectedRequest.payment.verifiedAt ? (
                      <p className="text-[11px] text-muted-foreground">
                        Conciliado el{" "}
                        {formatCaracasDateTime(
                          selectedRequest.payment.verifiedAt
                        )}
                        {selectedRequest.payment.verifiedByName
                          ? ` por ${selectedRequest.payment.verifiedByName}`
                          : ""}
                      </p>
                    ) : null}

                    {requiresPaymentDecisionForSelected &&
                    (selectedRequest.status === "pending" ||
                      selectedRequest.status === "in_review") ? (
                      <div className="flex flex-col gap-2 border-t border-border/60 pt-2.5">
                        <span className="text-[11px] font-semibold text-foreground">
                          Decisión de conciliación (obligatoria para aprobar):
                        </span>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              paymentDecision === "verified"
                                ? "default"
                                : "outline"
                            }
                            disabled={Boolean(managingAction)}
                            onClick={() => {
                              setPaymentDecision("verified");
                              if (manageError) setManageError(null);
                            }}
                            className="rounded-xl"
                          >
                            <CheckCircle2 data-icon="inline-start" />
                            Pago verificado
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              paymentDecision === "exonerated"
                                ? "default"
                                : "outline"
                            }
                            disabled={Boolean(managingAction)}
                            onClick={() => {
                              setPaymentDecision("exonerated");
                              if (manageError) setManageError(null);
                            }}
                            className="rounded-xl"
                          >
                            <ShieldCheck data-icon="inline-start" />
                            Exonerado (caso social)
                          </Button>
                        </div>
                        {approveBlockedByPayment ? (
                          <p className="text-[11px] text-amber-700 dark:text-amber-300">
                            Selecciona «Pago verificado» o «Exonerado» para
                            habilitar la aprobación y emisión del documento.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Documento vinculado si ya existe */}
                {linkedDocForSelected ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-3.5 text-xs">
                    <div>
                      <span className="block font-semibold text-foreground">
                        Documento oficial emitido:{" "}
                        <span className="font-mono text-primary">
                          {linkedDocForSelected.verificationCode}
                        </span>
                      </span>
                      <span className="text-muted-foreground">
                        Estado:{" "}
                        {linkedDocForSelected.status === "valid"
                          ? "Vigente"
                          : "Revocado"}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={downloadingDocId === linkedDocForSelected.id}
                      onClick={() =>
                        void handleDownloadAdminPdf(linkedDocForSelected)
                      }
                      className="rounded-xl"
                    >
                      {downloadingDocId === linkedDocForSelected.id ? (
                        <Spinner data-icon="inline-start" />
                      ) : (
                        <Download data-icon="inline-start" />
                      )}
                      Descargar PDF
                    </Button>
                  </div>
                ) : null}

                {/* Controles de resolución cuando el trámite admite transición */}
                {selectedRequest.status !== "rejected" &&
                selectedRequest.status !== "delivered" ? (
                  <>
                    <Separator />
                    <FieldGroup>
                      {selectedRequest.requestType === "activacion_workspace" &&
                      (selectedRequest.status === "pending" ||
                        selectedRequest.status === "in_review") ? (
                        <Field>
                          <FieldLabel htmlFor="admin-workspace-email">
                            Correo institucional (@etcandresbello.org)
                          </FieldLabel>
                          <Input
                            id="admin-workspace-email"
                            type="email"
                            value={workspaceEmail}
                            onChange={(e) => {
                              setWorkspaceEmail(e.target.value);
                              if (manageError) setManageError(null);
                            }}
                            placeholder="nombre.apellido@etcandresbello.org"
                            disabled={Boolean(managingAction)}
                            className="rounded-xl"
                          />
                          <FieldDescription>
                            Opcional. Al aprobar, se asigna o confirma este
                            correo en la ficha del estudiante; su acceso
                            completo se activará cuando inicie sesión con Google
                            institucional.
                          </FieldDescription>
                        </Field>
                      ) : null}

                      <Field data-invalid={Boolean(manageError) || undefined}>
                        <FieldLabel htmlFor="admin-resolution-note">
                          Observación o respuesta oficial{" "}
                          {selectedRequest.requestType === "revision_notas"
                            ? "(obligatoria al aprobar o rechazar)"
                            : "(obligatoria al rechazar)"}
                        </FieldLabel>
                        <Textarea
                          id="admin-resolution-note"
                          rows={3}
                          value={resolutionNote}
                          onChange={(e) => {
                            setResolutionNote(e.target.value);
                            if (manageError) setManageError(null);
                          }}
                          placeholder={
                            selectedRequest.requestType === "revision_notas"
                              ? "Ej. Revisión verificada con el docente del área; acta actualizada en el II Momento..."
                              : "Ej. Constancia emitida y disponible para descarga, o motivo en caso de rechazo..."
                          }
                          aria-invalid={Boolean(manageError) || undefined}
                          disabled={Boolean(managingAction)}
                          className="rounded-xl"
                        />
                        <FieldDescription>
                          Este mensaje será visible para el estudiante en su
                          historial de trámites y en la notificación recibida.
                        </FieldDescription>
                        {manageError ? (
                          <FieldError>{manageError}</FieldError>
                        ) : null}
                      </Field>
                    </FieldGroup>
                  </>
                ) : null}
              </div>

              {!readOnly && (
                <DialogFooter className="flex flex-wrap gap-2 sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    {canTransitionStudentRequestStatus(
                      selectedRequest.status,
                      "rejected"
                    ) ? (
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={Boolean(managingAction)}
                        onClick={() => void handleManageRequest("rejected")}
                        className="rounded-xl"
                      >
                        {managingAction === "rejected" ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <XCircle data-icon="inline-start" />
                        )}
                        Rechazar
                      </Button>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canTransitionStudentRequestStatus(
                      selectedRequest.status,
                      "in_review"
                    ) ? (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={Boolean(managingAction)}
                        onClick={() => void handleManageRequest("in_review")}
                        className="rounded-xl"
                      >
                        {managingAction === "in_review" ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <Clock data-icon="inline-start" />
                        )}
                        Pasar a revisión
                      </Button>
                    ) : null}

                    {canTransitionStudentRequestStatus(
                      selectedRequest.status,
                      "approved"
                    ) ? (
                      <Button
                        type="button"
                        disabled={
                          Boolean(managingAction) || approveBlockedByPayment
                        }
                        onClick={() => void handleManageRequest("approved")}
                        className="rounded-xl"
                      >
                        {managingAction === "approved" ? (
                          <Spinner data-icon="inline-start" />
                        ) : autoDocTypeForSelected ? (
                          <FileCheck2 data-icon="inline-start" />
                        ) : selectedRequest.requestType ===
                          "activacion_workspace" ? (
                          <Mail data-icon="inline-start" />
                        ) : (
                          <CheckCircle2 data-icon="inline-start" />
                        )}
                        {autoDocTypeForSelected
                          ? "Aprobar y emitir PDF QR"
                          : "Aprobar solicitud"}
                      </Button>
                    ) : null}

                    {canTransitionStudentRequestStatus(
                      selectedRequest.status,
                      "delivered"
                    ) ? (
                      <Button
                        type="button"
                        disabled={Boolean(managingAction)}
                        onClick={() => void handleManageRequest("delivered")}
                        className="rounded-xl"
                      >
                        {managingAction === "delivered" ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <UserCheck data-icon="inline-start" />
                        )}
                        Marcar como entregada
                      </Button>
                    ) : null}
                  </div>
                </DialogFooter>
              )}
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ==================== DIÁLOGO: EMISIÓN DIRECTA DE OFICIO ==================== */}
      <Dialog
        open={issueOpen}
        onOpenChange={(open) => {
          if (!open && !issuingDirect) {
            setIssueOpen(false);
            setDirectIssueError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Emitir documento oficial de oficio</DialogTitle>
            <DialogDescription>
              Genera un documento verificable con código QR directamente para un
              estudiante sin esperar solicitud previa.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleDirectIssueSubmit}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="direct-student-search">
                  Buscar estudiante
                </FieldLabel>
                <Input
                  id="direct-student-search"
                  type="search"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="Filtra por nombre o cédula..."
                  disabled={issuingDirect}
                  className="rounded-xl"
                />
              </Field>

              <Field data-invalid={Boolean(directIssueError) || undefined}>
                <FieldLabel htmlFor="direct-student-select">
                  Estudiante destinatario
                </FieldLabel>
                <Select
                  value={selectedStudentId}
                  onValueChange={(val) => {
                    setSelectedStudentId(val);
                    if (directIssueError) setDirectIssueError(null);
                  }}
                  disabled={issuingDirect}
                >
                  <SelectTrigger
                    id="direct-student-select"
                    className="w-full rounded-xl"
                  >
                    <SelectValue placeholder="Selecciona un estudiante" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {filteredStudentsForDirectIssue.length === 0 ? (
                        <SelectItem value="__empty__" disabled>
                          Sin coincidencias
                        </SelectItem>
                      ) : (
                        filteredStudentsForDirectIssue.map((st) => (
                          <SelectItem key={st.id} value={st.id}>
                            {st.fullName} ({formatVenezuelanCedulaDisplay(st.cedula)})
                            {st.gradeYear
                              ? ` · ${st.gradeYear}.º ${st.mencionName ?? ""}`
                              : ""}
                          </SelectItem>
                        ))
                      )}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="direct-doc-type">
                  Tipo de documento oficial
                </FieldLabel>
                <Select
                  value={directDocType}
                  onValueChange={(val) =>
                    setDirectDocType(val as DirectIssueDocumentType)
                  }
                  disabled={issuingDirect}
                >
                  <SelectTrigger
                    id="direct-doc-type"
                    className="w-full rounded-xl"
                  >
                    <SelectValue placeholder="Selecciona un tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {DIRECT_ISSUE_DOCUMENT_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {OFFICIAL_DOCUMENT_TYPE_LABELS[t] ?? t}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="direct-doc-note">
                  Observación institucional (opcional)
                </FieldLabel>
                <Textarea
                  id="direct-doc-note"
                  rows={3}
                  value={directDocNote}
                  onChange={(e) => setDirectDocNote(e.target.value)}
                  placeholder="Ej. Emitida a petición de coordinación para trámite de pasantías..."
                  disabled={issuingDirect}
                  className="rounded-xl"
                />
                {directIssueError ? (
                  <FieldError>{directIssueError}</FieldError>
                ) : null}
              </Field>
            </FieldGroup>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={issuingDirect}
                onClick={() => setIssueOpen(false)}
                className="rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={issuingDirect}
                className="rounded-xl"
              >
                {issuingDirect ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    Emitiendo...
                  </>
                ) : (
                  <>
                    <FileCheck2 data-icon="inline-start" />
                    Emitir documento QR
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ==================== DIÁLOGO: REVOCAR DOCUMENTO ==================== */}
      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open && !revoking) {
            setRevokeTarget(null);
            setRevokeError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Revocar documento oficial</DialogTitle>
            <DialogDescription>
              Al confirmar, el código{" "}
              <strong className="font-mono">
                {revokeTarget?.verificationCode ?? ""}
              </strong>{" "}
              quedará marcado como revocado de forma inmediata en el portal
              público de verificación.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleConfirmRevoke}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup>
              <Field data-invalid={Boolean(revokeError) || undefined}>
                <FieldLabel htmlFor="revoke-reason-input">
                  Motivo de la revocación (obligatorio)
                </FieldLabel>
                <Textarea
                  id="revoke-reason-input"
                  rows={3}
                  value={revokeReason}
                  onChange={(e) => {
                    setRevokeReason(e.target.value);
                    if (revokeError) setRevokeError(null);
                  }}
                  placeholder="Ej. Error en el período indicado; se emitió un nuevo documento corregido."
                  aria-invalid={Boolean(revokeError) || undefined}
                  disabled={revoking}
                  className="rounded-xl"
                />
                {revokeError ? <FieldError>{revokeError}</FieldError> : null}
              </Field>
            </FieldGroup>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={revoking}
                onClick={() => setRevokeTarget(null)}
                className="rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={revoking}
                className="rounded-xl"
              >
                {revoking ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    Revocando...
                  </>
                ) : (
                  <>
                    <Ban data-icon="inline-start" />
                    Confirmar revocación
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
