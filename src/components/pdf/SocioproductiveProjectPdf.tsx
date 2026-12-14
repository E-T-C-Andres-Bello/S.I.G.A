"use client";

import type { ReactElement } from "react";
import {
  Document,
  Image as PdfImage,
  Page,
  StyleSheet,
  Text,
  View,
  pdf,
} from "@react-pdf/renderer";
import { loadLogoAsPngDataUrl } from "@/components/pdf/OfficialDocumentPdf";
import type { PestProjectDetailDto } from "@/features/proyectos/projects-data";
import {
  PEST_APPROVAL_LABELS,
  PEST_BUDGET_CATEGORY_LABELS,
  PEST_BUDGET_FUNDING_LABELS,
  PEST_BUDGET_FUNDING_SOURCES,
  PEST_FERIA_LABELS,
  PEST_MEMBER_ROLE_LABELS,
  PEST_PHASE_META,
  PEST_REPORT_KIND_LABELS,
  PEST_REPORT_STATUS_LABELS,
  PEST_RUBRIC_DIMENSIONS,
  PEST_TASK_STATUSES,
  type PestPdfTemplateKey,
} from "@/lib/validators/proyectos";

async function loadImageAsPngDataUrl(src: string): Promise<string | null> {
  try {
    const response = await fetch(src);
    if (!response.ok) return null;
    const blob = await response.blob();
    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(bitmap, 0, 0);
      return canvas.toDataURL("image/png");
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 34,
    paddingBottom: 44,
    paddingHorizontal: 36,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  coverPage: {
    paddingTop: 52,
    paddingBottom: 52,
    paddingLeft: 80,
    paddingRight: 60,
    fontFamily: "Times-Roman",
    fontSize: 12,
    color: "#000000",
    backgroundColor: "#ffffff",
    justifyContent: "space-between",
  },
  coverHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  coverLogo: {
    width: 48,
    height: 48,
  },
  coverMembrete: {
    flex: 1,
    textAlign: "center",
    fontFamily: "Times-Bold",
    fontSize: 10.5,
    lineHeight: 1.38,
    textTransform: "uppercase",
  },
  coverCenter: {
    textAlign: "center",
    marginVertical: 46,
    paddingHorizontal: 10,
  },
  coverKicker: {
    fontFamily: "Times-Roman",
    fontSize: 11,
    marginBottom: 14,
  },
  coverTitle: {
    fontFamily: "Times-Bold",
    fontSize: 13,
    lineHeight: 1.55,
    textTransform: "uppercase",
  },
  coverSubtitle: {
    fontFamily: "Times-Italic",
    fontSize: 10.5,
    marginTop: 12,
    color: "#1e293b",
  },
  coverRightSign: {
    alignSelf: "flex-end",
    width: "54%",
    fontSize: 11,
    lineHeight: 1.48,
    marginBottom: 34,
  },
  coverBottom: {
    textAlign: "center",
    fontSize: 11,
    fontFamily: "Times-Bold",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1.5,
    borderBottomColor: "#1c47c4",
    paddingBottom: 10,
    marginBottom: 14,
    gap: 8,
  },
  logo: {
    width: 38,
    height: 38,
  },
  headerText: {
    flex: 1,
  },
  kicker: {
    fontSize: 7.2,
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  schoolTitle: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: "#0b1d59",
    marginTop: 1,
  },
  metaLine: {
    fontSize: 7.8,
    color: "#475569",
    marginTop: 2,
  },
  badge: {
    backgroundColor: "#e8eefb",
    color: "#1c47c4",
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: 4,
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
  },
  docTitle: {
    fontSize: 13.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    marginBottom: 3,
  },
  docSubtitle: {
    fontSize: 8.8,
    color: "#475569",
    marginBottom: 11,
  },
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    backgroundColor: "#f8fafc",
    padding: 8,
    marginBottom: 11,
    gap: 8,
  },
  infoCell: {
    width: "48%",
  },
  label: {
    fontSize: 7.3,
    fontFamily: "Helvetica-Bold",
    color: "#1c47c4",
    textTransform: "uppercase",
    letterSpacing: 0.45,
    marginBottom: 2,
  },
  value: {
    fontSize: 8.8,
    color: "#0f172a",
    lineHeight: 1.35,
  },
  section: {
    marginBottom: 10,
  },
  sectionHeading: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: "#0b1d59",
    borderBottomWidth: 0.8,
    borderBottomColor: "#cbd5e1",
    paddingBottom: 3,
    marginBottom: 6,
  },
  bodyText: {
    fontSize: 8.8,
    lineHeight: 1.4,
    color: "#1e293b",
  },
  fodaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  fodaBox: {
    width: "48.8%",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 5,
    padding: 7,
    backgroundColor: "#ffffff",
  },
  bullet: {
    fontSize: 8.5,
    lineHeight: 1.35,
    color: "#334155",
    marginBottom: 2,
  },
  rowItem: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 5,
    padding: 7,
    marginBottom: 5,
    backgroundColor: "#ffffff",
  },
  rowHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 3,
  },
  rowTitle: {
    fontSize: 8.8,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  rowMeta: {
    fontSize: 7.8,
    color: "#64748b",
  },
  table: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 8,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#eff3fb",
    borderBottomWidth: 1,
    borderBottomColor: "#cbd5e1",
    paddingVertical: 4.5,
    paddingHorizontal: 6,
  },
  tableHeaderCell: {
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0b1d59",
    textTransform: "uppercase",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e2e8f0",
    paddingVertical: 4.5,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  tableCell: {
    fontSize: 8.2,
    color: "#1e293b",
  },
  rubricBox: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    padding: 8,
    backgroundColor: "#f8fafc",
  },
  rubricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2.5,
    borderBottomWidth: 0.5,
    borderBottomColor: "#e2e8f0",
  },
  signGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 14,
    marginTop: 20,
  },
  signBox: {
    flex: 1,
    borderTopWidth: 1,
    borderTopColor: "#334155",
    paddingTop: 4,
    alignItems: "center",
  },
  signTitle: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textAlign: "center",
  },
  signSub: {
    fontSize: 7.2,
    color: "#64748b",
    textAlign: "center",
    marginTop: 1,
  },
  footer: {
    position: "absolute",
    bottom: 18,
    left: 36,
    right: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.3,
    color: "#64748b",
    borderTopWidth: 0.5,
    borderTopColor: "#cbd5e1",
    paddingTop: 5,
  },
});

const TASK_STATUS_LABEL: Record<(typeof PEST_TASK_STATUSES)[number], string> = {
  todo: "Pendiente",
  in_progress: "En curso",
  done: "Completada",
};

function safeSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "proyecto-pest"
  );
}

function formatMoney(amount: number, currency: "USD" | "VES"): string {
  const prefix = currency === "USD" ? "$" : "Bs. ";
  return `${prefix}${amount.toFixed(2)}`;
}

function triggerPdfDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

interface LogosBundle {
  schoolLogoUrl: string | null;
  mppeEmblemUrl: string | null;
}

function StandardHeader({
  project,
  logos,
  issuedDate,
  docLabel,
  badgeText,
}: {
  project: PestProjectDetailDto;
  logos: LogosBundle;
  issuedDate: string;
  docLabel: string;
  badgeText: string;
}) {
  return (
    <View style={styles.header} fixed>
      {logos.schoolLogoUrl ? (
        <PdfImage src={logos.schoolLogoUrl} style={styles.logo} />
      ) : null}
      <View style={styles.headerText}>
        <Text style={styles.kicker}>
          MPPE · Escuela Técnica Comercial &quot;Andrés Bello&quot; · DEA OD01340701
        </Text>
        <Text style={styles.schoolTitle}>{docLabel}</Text>
        <Text style={styles.metaLine}>
          {project.mencionName} · {project.sectionLabel} · Año Escolar{" "}
          {project.schoolYearName} · Emitido: {issuedDate}
        </Text>
      </View>
      <Text style={styles.badge}>{badgeText}</Text>
      {logos.mppeEmblemUrl ? (
        <PdfImage src={logos.mppeEmblemUrl} style={styles.logo} />
      ) : null}
    </View>
  );
}

function StandardFooter({ label }: { label: string }) {
  return (
    <View style={styles.footer} fixed>
      <Text>{label}</Text>
      <Text
        render={({ pageNumber, totalPages }) =>
          `Página ${pageNumber} de ${totalPages}`
        }
      />
    </View>
  );
}

function CoverPage({
  project,
  logos,
}: {
  project: PestProjectDetailDto;
  logos: LogosBundle;
}) {
  const monthYear = new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <Page size="LETTER" style={styles.coverPage}>
      <View style={styles.coverHeader}>
        {logos.schoolLogoUrl ? (
          <PdfImage src={logos.schoolLogoUrl} style={styles.coverLogo} />
        ) : (
          <View style={styles.coverLogo} />
        )}
        <Text style={styles.coverMembrete}>
          República Bolivariana de Venezuela{"\n"}
          Ministerio del Poder Popular para la Educación{"\n"}
          Escuela Técnica Comercial &quot;Andrés Bello&quot;{"\n"}
          Puerto Ordaz - Estado Bolívar
        </Text>
        {logos.mppeEmblemUrl ? (
          <PdfImage src={logos.mppeEmblemUrl} style={styles.coverLogo} />
        ) : (
          <View style={styles.coverLogo} />
        )}
      </View>

      <View style={styles.coverCenter}>
        <Text style={styles.coverKicker}>
          Proyecto de Economía Socioproductiva y Tecnología (Área PEST)
        </Text>
        <Text style={styles.coverTitle}>{project.title}</Text>
        <Text style={styles.coverSubtitle}>
          Línea productiva: {project.productiveLine}
        </Text>
      </View>

      <View style={styles.coverRightSign}>
        <Text style={{ fontFamily: "Times-Bold", marginBottom: 4 }}>
          Autores ({project.sectionLabel} · {project.mencionName}):
        </Text>
        {project.members.map((m) => (
          <Text key={m.id}>• {m.fullName}</Text>
        ))}
        <Text style={{ fontFamily: "Times-Bold", marginTop: 10 }}>
          Docente Tutor PEST:
        </Text>
        <Text>{project.tutorName ?? "Por asignar"}</Text>
      </View>

      <View style={styles.coverBottom}>
        <Text style={{ textTransform: "capitalize" }}>
          Puerto Ordaz, {monthYear}
        </Text>
        <Text style={{ fontSize: 10, fontFamily: "Times-Roman", marginTop: 2 }}>
          Año Escolar {project.schoolYearName} · Código DEA OD01340701
        </Text>
      </View>
    </Page>
  );
}

function BudgetTableBlock({ project }: { project: PestProjectDetailDto }) {
  const { budget, budgetSummary } = project;
  const cur = budget.currency;
  return (
    <View style={styles.section}>
      <Text style={styles.sectionHeading}>
        Presupuesto y Cómputo de Insumos ({budgetSummary.itemCount} rubros · Total{" "}
        {formatMoney(budgetSummary.totalCost, cur)})
      </Text>
      {budget.items.length === 0 ? (
        <Text style={styles.rowMeta}>
          Sin rubros presupuestarios cargados hasta la fecha.
        </Text>
      ) : (
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, { width: "33%" }]}>Concepto</Text>
            <Text style={[styles.tableHeaderCell, { width: "17%" }]}>Categoría</Text>
            <Text style={[styles.tableHeaderCell, { width: "13%" }]}>Cant.</Text>
            <Text style={[styles.tableHeaderCell, { width: "12%" }]}>P. Unit.</Text>
            <Text style={[styles.tableHeaderCell, { width: "13%" }]}>Subtotal</Text>
            <Text style={[styles.tableHeaderCell, { width: "12%" }]}>Fuente</Text>
          </View>
          {budget.items.map((item) => {
            const sub =
              Math.round(item.quantity * item.unitCost * 100) / 100;
            return (
              <View key={item.id} style={styles.tableRow} wrap={false}>
                <Text style={[styles.tableCell, { width: "33%" }]}>
                  {item.concept}
                </Text>
                <Text style={[styles.tableCell, { width: "17%" }]}>
                  {PEST_BUDGET_CATEGORY_LABELS[item.category]}
                </Text>
                <Text style={[styles.tableCell, { width: "13%" }]}>
                  {item.quantity} {item.unit}
                </Text>
                <Text style={[styles.tableCell, { width: "12%" }]}>
                  {formatMoney(item.unitCost, cur)}
                </Text>
                <Text
                  style={[
                    styles.tableCell,
                    { width: "13%", fontFamily: "Helvetica-Bold" },
                  ]}
                >
                  {formatMoney(sub, cur)}
                </Text>
                <Text style={[styles.tableCell, { width: "12%" }]}>
                  {PEST_BUDGET_FUNDING_LABELS[item.fundingSource].split(" ")[0]}
                </Text>
              </View>
            );
          })}
        </View>
      )}
      <View style={styles.infoGrid} wrap={false}>
        {PEST_BUDGET_FUNDING_SOURCES.map((sourceKey) => (
          <View key={sourceKey} style={styles.infoCell}>
            <Text style={styles.label}>
              {PEST_BUDGET_FUNDING_LABELS[sourceKey]}
            </Text>
            <Text style={styles.value}>
              {formatMoney(budgetSummary.byFundingSource[sourceKey], cur)}
            </Text>
          </View>
        ))}
      </View>
      {budget.fundingStrategy.trim() ? (
        <View style={{ marginBottom: 6 }}>
          <Text style={styles.label}>Estrategia de financiamiento</Text>
          <Text style={styles.bodyText}>{budget.fundingStrategy}</Text>
        </View>
      ) : null}
      {budget.sustainabilityPlan.trim() ? (
        <View>
          <Text style={styles.label}>Proyección y sostenibilidad económica</Text>
          <Text style={styles.bodyText}>{budget.sustainabilityPlan}</Text>
        </View>
      ) : null}
    </View>
  );
}

function RegistrationPage({
  project,
  logos,
  issuedDate,
}: {
  project: PestProjectDetailDto;
  logos: LogosBundle;
  issuedDate: string;
}) {
  return (
    <Page size="LETTER" style={styles.page}>
      <StandardHeader
        project={project}
        logos={logos}
        issuedDate={issuedDate}
        docLabel="Planilla de Registro de Equipo y Título PEST"
        badgeText="Formato 01 · Inscripción"
      />
      <Text style={styles.docTitle}>{project.title}</Text>
      <Text style={styles.docSubtitle}>
        Línea productiva: {project.productiveLine} · Estado:{" "}
        {PEST_APPROVAL_LABELS[project.approvalStatus]}
      </Text>

      <View style={styles.infoGrid}>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Mención Técnica y Sección</Text>
          <Text style={styles.value}>
            {project.mencionName} · {project.sectionLabel}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Docente Tutor PEST</Text>
          <Text style={styles.value}>
            {project.tutorName ?? "Pendiente por asignar"}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Comunidad o Beneficiario</Text>
          <Text style={styles.value}>
            {project.communityBeneficiary.trim() || "Comunidad escolar / Unare II"}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Año Escolar</Text>
          <Text style={styles.value}>{project.schoolYearName}</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionHeading}>
          1. Integrantes Inscritos ({project.members.length} de 6 máximo)
        </Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, { width: "8%" }]}>N.°</Text>
            <Text style={[styles.tableHeaderCell, { width: "42%" }]}>
              Estudiante
            </Text>
            <Text style={[styles.tableHeaderCell, { width: "26%" }]}>
              Rol en el equipo
            </Text>
            <Text style={[styles.tableHeaderCell, { width: "24%" }]}>
              Firma del integrante
            </Text>
          </View>
          {project.members.map((m, idx) => (
            <View key={m.id} style={styles.tableRow}>
              <Text style={[styles.tableCell, { width: "8%" }]}>{idx + 1}</Text>
              <Text style={[styles.tableCell, { width: "42%" }]}>
                {m.fullName}
              </Text>
              <Text style={[styles.tableCell, { width: "26%" }]}>
                {PEST_MEMBER_ROLE_LABELS[m.memberRole]}
              </Text>
              <Text style={[styles.tableCell, { width: "24%", color: "#94a3b8" }]}>
                ______________________
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionHeading}>
          2. Planteamiento del Problema y Propósito Inicial
        </Text>
        <Text style={styles.label}>Diagnóstico y situación detectada</Text>
        <Text style={[styles.bodyText, { marginBottom: 7 }]}>
          {project.problemStatement.trim() || "Sin planteamiento registrado."}
        </Text>
        <Text style={styles.label}>Objetivo general</Text>
        <Text style={styles.bodyText}>
          {project.generalObjective.trim() || "Sin objetivo general registrado."}
        </Text>
      </View>

      <View style={styles.signGrid} wrap={false}>
        <View style={styles.signBox}>
          <Text style={styles.signTitle}>Líder de Equipo Estudiantil</Text>
          <Text style={styles.signSub}>
            {project.members.find((m) => m.memberRole === "lider")?.fullName ??
              "Representante"}
          </Text>
        </View>
        <View style={styles.signBox}>
          <Text style={styles.signTitle}>Aval del Docente Tutor PEST</Text>
          <Text style={styles.signSub}>
            {project.tutorName ?? "Tutor PEST asignado"}
          </Text>
        </View>
        <View style={styles.signBox}>
          <Text style={styles.signTitle}>Coordinación de Mención</Text>
          <Text style={styles.signSub}>{project.mencionName}</Text>
        </View>
      </View>

      <StandardFooter label='S.I.G.A. · Planilla Oficial de Registro PEST · E.T.C. "Andrés Bello"' />
    </Page>
  );
}

function AdvisingControlPage({
  project,
  logos,
  issuedDate,
}: {
  project: PestProjectDetailDto;
  logos: LogosBundle;
  issuedDate: string;
}) {
  const feedbackEntries = project.logs.filter(
    (l) => l.entryKind !== "weekly_log"
  );
  const blankRows = Math.max(2, 6 - feedbackEntries.length);

  return (
    <Page size="LETTER" style={styles.page}>
      <StandardHeader
        project={project}
        logos={logos}
        issuedDate={issuedDate}
        docLabel="Planilla de Control de Asesorías PEST"
        badgeText="Formato 03 · Asesorías"
      />
      <Text style={styles.docTitle}>{project.title}</Text>
      <Text style={styles.docSubtitle}>
        Tutor PEST: {project.tutorName ?? "Por asignar"} · {project.sectionLabel} ·{" "}
        {project.mencionName}
      </Text>

      <View style={styles.section}>
        <Text style={styles.sectionHeading}>
          Registro Cronológico de Asesorías y Seguimiento
        </Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, { width: "14%" }]}>Fecha</Text>
            <Text style={[styles.tableHeaderCell, { width: "18%" }]}>Fase</Text>
            <Text style={[styles.tableHeaderCell, { width: "44%" }]}>
              Observaciones y acuerdos metodológicos
            </Text>
            <Text style={[styles.tableHeaderCell, { width: "24%" }]}>
              Firma Tutor / Equipo
            </Text>
          </View>
          {feedbackEntries.map((entry) => (
            <View key={entry.id} style={styles.tableRow} wrap={false}>
              <Text style={[styles.tableCell, { width: "14%" }]}>
                {entry.activityDate}
              </Text>
              <Text style={[styles.tableCell, { width: "18%" }]}>
                {PEST_PHASE_META[entry.phase].shortLabel}
              </Text>
              <Text style={[styles.tableCell, { width: "44%" }]}>
                {entry.title}: {entry.summary}
              </Text>
              <Text style={[styles.tableCell, { width: "24%" }]}>
                {entry.authorName}
              </Text>
            </View>
          ))}
          {Array.from({ length: blankRows }).map((_, idx) => (
            <View
              key={`blank-${idx}`}
              style={[styles.tableRow, { minHeight: 28 }]}
            >
              <Text style={[styles.tableCell, { width: "14%", color: "#94a3b8" }]}>
                ____/____/____
              </Text>
              <Text style={[styles.tableCell, { width: "18%", color: "#94a3b8" }]}>
                Fase _____
              </Text>
              <Text style={[styles.tableCell, { width: "44%", color: "#94a3b8" }]}>
                {" "}
              </Text>
              <Text style={[styles.tableCell, { width: "24%", color: "#94a3b8" }]}>
                ___________________
              </Text>
            </View>
          ))}
        </View>
      </View>

      <StandardFooter label='S.I.G.A. · Control de Asesorías PEST · E.T.C. "Andrés Bello"' />
    </Page>
  );
}

function CompletionActPage({
  project,
  logos,
  issuedDate,
}: {
  project: PestProjectDetailDto;
  logos: LogosBundle;
  issuedDate: string;
}) {
  const latestAnteproyecto = project.reports.find(
    (r) => r.documentKind === "anteproyecto"
  );
  const latestFinal = project.reports.find(
    (r) => r.documentKind === "informe_final"
  );

  return (
    <Page size="LETTER" style={styles.page}>
      <StandardHeader
        project={project}
        logos={logos}
        issuedDate={issuedDate}
        docLabel="Acta de Culminación, Evaluación MPPE y Aval de Feria"
        badgeText="Formato 04 · Cierre"
      />
      <Text style={styles.docTitle}>{project.title}</Text>
      <Text style={styles.docSubtitle}>
        {project.mencionName} · {project.sectionLabel} · Año Escolar{" "}
        {project.schoolYearName}
      </Text>

      <View style={styles.infoGrid}>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Anteproyecto PDF</Text>
          <Text style={styles.value}>
            {latestAnteproyecto
              ? `v${latestAnteproyecto.versionNumber} · ${PEST_REPORT_STATUS_LABELS[latestAnteproyecto.reviewStatus]}`
              : "Sin entrega registrada"}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Informe Final PDF</Text>
          <Text style={styles.value}>
            {latestFinal
              ? `v${latestFinal.versionNumber} · ${PEST_REPORT_STATUS_LABELS[latestFinal.reviewStatus]}`
              : "Sin entrega registrada"}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Feria Socioproductiva</Text>
          <Text style={styles.value}>
            {PEST_FERIA_LABELS[project.feriaStatus]}
            {project.feriaStandLabel ? ` (${project.feriaStandLabel})` : ""}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Presupuesto Declarado</Text>
          <Text style={styles.value}>
            {project.budgetSummary.itemCount} rubros ·{" "}
            {formatMoney(project.budgetSummary.totalCost, project.budget.currency)}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionHeading}>
          Integrantes Evaluados ({project.members.length})
        </Text>
        {project.members.map((m) => (
          <Text key={m.id} style={styles.bullet}>
            • {m.fullName} — {PEST_MEMBER_ROLE_LABELS[m.memberRole]}
          </Text>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionHeading}>
          Rúbrica Oficial de Evaluación PEST (Escala 0 – 20 puntos)
        </Text>
        <View style={styles.rubricBox}>
          {PEST_RUBRIC_DIMENSIONS.map((dim) => {
            const score = project.rubricScores[dim.key];
            return (
              <View key={dim.key} style={styles.rubricRow}>
                <Text style={styles.bodyText}>{dim.label}</Text>
                <Text style={styles.rowTitle}>
                  {typeof score === "number"
                    ? `${score} / ${dim.maxScore} pts`
                    : `___ / ${dim.maxScore} pts`}
                </Text>
              </View>
            );
          })}
          <View
            style={[
              styles.rubricRow,
              { borderBottomWidth: 0, paddingTop: 5 },
            ]}
          >
            <Text style={styles.rowTitle}>Calificación Definitiva</Text>
            <Text style={styles.rowTitle}>
              {project.rubricTotal !== null
                ? `${project.rubricTotal} / 20 pts`
                : "_____ / 20 pts"}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionHeading}>
          Sistematización de Aprendizajes y Conclusiones
        </Text>
        <Text style={styles.bodyText}>
          {project.systematizationSummary.trim() ||
            "Pendiente por completar sistematización final de resultados."}
        </Text>
      </View>

      <View style={styles.signGrid} wrap={false}>
        <View style={styles.signBox}>
          <Text style={styles.signTitle}>Docente Tutor PEST</Text>
          <Text style={styles.signSub}>
            {project.tutorName ?? "Tutor asignado"}
          </Text>
        </View>
        <View style={styles.signBox}>
          <Text style={styles.signTitle}>Coordinación de Mención</Text>
          <Text style={styles.signSub}>{project.mencionName}</Text>
        </View>
        <View style={styles.signBox}>
          <Text style={styles.signTitle}>Dirección / Subdirección</Text>
          <Text style={styles.signSub}>Sello Institucional</Text>
        </View>
      </View>

      <StandardFooter label='S.I.G.A. · Acta Oficial de Culminación PEST · E.T.C. "Andrés Bello"' />
    </Page>
  );
}

function FullDossierPage({
  project,
  logos,
  issuedDate,
}: {
  project: PestProjectDetailDto;
  logos: LogosBundle;
  issuedDate: string;
}) {
  const weeklyLogs = project.logs
    .filter((l) => l.entryKind === "weekly_log")
    .slice(0, 6);

  return (
    <Page size="LETTER" style={styles.page}>
      <StandardHeader
        project={project}
        logos={logos}
        issuedDate={issuedDate}
        docLabel="Proyecto de Economía Socioproductiva y Tecnología (PEST)"
        badgeText={PEST_PHASE_META[project.currentPhase].shortLabel}
      />

      <Text style={styles.docTitle}>{project.title}</Text>
      <Text style={styles.docSubtitle}>
        Línea productiva: {project.productiveLine} · Estado:{" "}
        {PEST_APPROVAL_LABELS[project.approvalStatus]}
      </Text>

      <View style={styles.infoGrid}>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Docente Tutor PEST</Text>
          <Text style={styles.value}>
            {project.tutorName ?? "Pendiente por asignar"}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Comunidad / Beneficiario</Text>
          <Text style={styles.value}>
            {project.communityBeneficiary.trim() || "Comunidad escolar / Unare II"}
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Avance Metodológico</Text>
          <Text style={styles.value}>
            {project.metrics.methodologicalCompletenessPct}% ·{" "}
            {project.metrics.tasksDone}/{project.metrics.tasksTotal} hitos completados
          </Text>
        </View>
        <View style={styles.infoCell}>
          <Text style={styles.label}>Feria Socioproductiva</Text>
          <Text style={styles.value}>
            {PEST_FERIA_LABELS[project.feriaStatus]}
            {project.feriaStandLabel ? ` (${project.feriaStandLabel})` : ""}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionHeading}>
          1. Equipo Responsable ({project.members.length} integrantes)
        </Text>
        {project.members.map((m) => (
          <Text key={m.id} style={styles.bullet}>
            • {m.fullName} — {PEST_MEMBER_ROLE_LABELS[m.memberRole]}
          </Text>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionHeading}>
          2. Diagnóstico, Problema y Propuesta
        </Text>
        <Text style={styles.label}>Situación o problema detectado</Text>
        <Text style={[styles.bodyText, { marginBottom: 6 }]}>
          {project.problemStatement.trim() || "Sin descripción registrada."}
        </Text>

        <Text style={styles.label}>Objetivo general</Text>
        <Text style={[styles.bodyText, { marginBottom: 6 }]}>
          {project.generalObjective.trim() || "Sin objetivo general registrado."}
        </Text>

        {project.specificObjectives.length > 0 ? (
          <>
            <Text style={styles.label}>Objetivos específicos</Text>
            {project.specificObjectives.map((obj, idx) => (
              <Text key={idx} style={styles.bullet}>
                {idx + 1}. {obj}
              </Text>
            ))}
          </>
        ) : null}
      </View>

      <View style={styles.section} wrap={false}>
        <Text style={styles.sectionHeading}>3. Matriz FODA</Text>
        <View style={styles.fodaGrid}>
          {(
            [
              ["fortalezas", "Fortalezas"],
              ["oportunidades", "Oportunidades"],
              ["debilidades", "Debilidades"],
              ["amenazas", "Amenazas"],
            ] as const
          ).map(([key, title]) => (
            <View key={key} style={styles.fodaBox}>
              <Text style={styles.label}>{title}</Text>
              {project.fodaMatrix[key].length === 0 ? (
                <Text style={styles.rowMeta}>Sin elementos registrados.</Text>
              ) : (
                project.fodaMatrix[key].map((item, i) => (
                  <Text key={i} style={styles.bullet}>
                    • {item}
                  </Text>
                ))
              )}
            </View>
          ))}
        </View>
      </View>

      {project.tasks.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>
            4. Plan de Acción ({project.metrics.tasksDone}/{project.metrics.tasksTotal} hitos)
          </Text>
          <View style={styles.table}>
            <View style={styles.tableHeader}>
              <Text style={[styles.tableHeaderCell, { width: "22%" }]}>Fase</Text>
              <Text style={[styles.tableHeaderCell, { width: "42%" }]}>Actividad</Text>
              <Text style={[styles.tableHeaderCell, { width: "20%" }]}>Responsable</Text>
              <Text style={[styles.tableHeaderCell, { width: "16%" }]}>Estado</Text>
            </View>
            {project.tasks.slice(0, 12).map((t) => (
              <View key={t.id} style={styles.tableRow} wrap={false}>
                <Text style={[styles.tableCell, { width: "22%" }]}>
                  {PEST_PHASE_META[t.phase].shortLabel}
                </Text>
                <Text style={[styles.tableCell, { width: "42%" }]}>{t.title}</Text>
                <Text style={[styles.tableCell, { width: "20%" }]}>
                  {t.assigneeName ?? "Equipo"}
                </Text>
                <Text style={[styles.tableCell, { width: "16%" }]}>
                  {TASK_STATUS_LABEL[t.status]}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <BudgetTableBlock project={project} />

      {project.reports.length > 0 ? (
        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionHeading}>
            Entregas PDF Registradas ({project.reports.length})
          </Text>
          {project.reports.slice(0, 6).map((rep) => (
            <Text key={rep.id} style={styles.bullet}>
              • {PEST_REPORT_KIND_LABELS[rep.documentKind]} v{rep.versionNumber} (
              {rep.fileName}) — {PEST_REPORT_STATUS_LABELS[rep.reviewStatus]}
            </Text>
          ))}
        </View>
      ) : null}

      {weeklyLogs.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionHeading}>
            Bitácora Semanal e Insumos Recientes ({project.metrics.weeklyLogsCount}{" "}
            registros)
          </Text>
          {weeklyLogs.map((log) => (
            <View key={log.id} style={styles.rowItem} wrap={false}>
              <View style={styles.rowHead}>
                <Text style={styles.rowTitle}>{log.title}</Text>
                <Text style={styles.rowMeta}>
                  {log.weekNumber ? `Sem. ${log.weekNumber} · ` : ""}
                  {log.activityDate}
                </Text>
              </View>
              <Text style={styles.bodyText}>{log.summary}</Text>
              {log.materials.length > 0 ? (
                <Text style={[styles.rowMeta, { marginTop: 3 }]}>
                  Insumos:{" "}
                  {log.materials
                    .map((m) => `${m.item} (${m.quantity})`)
                    .join(", ")}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.section} wrap={false}>
        <Text style={styles.sectionHeading}>
          Sistematización Final y Evaluación Integral
        </Text>
        <Text style={[styles.bodyText, { marginBottom: 8 }]}>
          {project.systematizationSummary.trim() ||
            "La sistematización final de resultados y aprendizajes se completará en la Fase IV."}
        </Text>

        <View style={styles.rubricBox}>
          <Text style={styles.label}>
            Rúbrica MPPE de Proyecto Socioproductivo
          </Text>
          {PEST_RUBRIC_DIMENSIONS.map((dim) => {
            const score = project.rubricScores[dim.key];
            return (
              <View key={dim.key} style={styles.rubricRow}>
                <Text style={styles.bodyText}>{dim.label}</Text>
                <Text style={styles.rowTitle}>
                  {typeof score === "number" ? `${score} / ${dim.maxScore}` : "—"}
                </Text>
              </View>
            );
          })}
          <View
            style={[
              styles.rubricRow,
              { borderBottomWidth: 0, paddingTop: 5 },
            ]}
          >
            <Text style={styles.rowTitle}>Calificación Integral Total</Text>
            <Text style={styles.rowTitle}>
              {project.rubricTotal !== null
                ? `${project.rubricTotal} / 20 pts`
                : "Pendiente por evaluar"}
            </Text>
          </View>
        </View>
      </View>

      <StandardFooter label='S.I.G.A. · E.T.C. "Andrés Bello" · Dossier Proyecto Socioproductivo (8 h/sem)' />
    </Page>
  );
}

export async function downloadPestTemplatePdf(
  project: PestProjectDetailDto,
  templateKey: PestPdfTemplateKey
): Promise<void> {
  const [schoolLogoUrl, mppeEmblemUrl] = await Promise.all([
    loadLogoAsPngDataUrl(),
    loadImageAsPngDataUrl("/images/institucion/logos/mppe-emblema.png"),
  ]);
  const logos: LogosBundle = { schoolLogoUrl, mppeEmblemUrl };

  const issuedDate = new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date());

  let pages: ReactElement;
  let filePrefix = "SIGA_PEST_Dossier";

  switch (templateKey) {
    case "portada_oficial":
      filePrefix = "SIGA_PEST_Portada_MPPE";
      pages = <CoverPage project={project} logos={logos} />;
      break;
    case "planilla_registro":
      filePrefix = "SIGA_PEST_Planilla_Registro";
      pages = (
        <RegistrationPage
          project={project}
          logos={logos}
          issuedDate={issuedDate}
        />
      );
      break;
    case "planilla_presupuesto":
      filePrefix = "SIGA_PEST_Presupuesto_Costos";
      pages = (
        <Page size="LETTER" style={styles.page}>
          <StandardHeader
            project={project}
            logos={logos}
            issuedDate={issuedDate}
            docLabel="Planilla de Presupuesto y Factibilidad Económica"
            badgeText="Formato 02 · Presupuesto"
          />
          <Text style={styles.docTitle}>{project.title}</Text>
          <Text style={styles.docSubtitle}>
            Línea productiva: {project.productiveLine} · Moneda:{" "}
            {project.budget.currency}
          </Text>
          <BudgetTableBlock project={project} />
          <View style={styles.signGrid} wrap={false}>
            <View style={styles.signBox}>
              <Text style={styles.signTitle}>Logística / Equipo PEST</Text>
              <Text style={styles.signSub}>{project.sectionLabel}</Text>
            </View>
            <View style={styles.signBox}>
              <Text style={styles.signTitle}>Docente Tutor PEST</Text>
              <Text style={styles.signSub}>
                {project.tutorName ?? "Tutor asignado"}
              </Text>
            </View>
          </View>
          <StandardFooter label='S.I.G.A. · Presupuesto y Factibilidad PEST · E.T.C. "Andrés Bello"' />
        </Page>
      );
      break;
    case "planilla_asesorias":
      filePrefix = "SIGA_PEST_Control_Asesorias";
      pages = (
        <AdvisingControlPage
          project={project}
          logos={logos}
          issuedDate={issuedDate}
        />
      );
      break;
    case "acta_culminacion":
      filePrefix = "SIGA_PEST_Acta_Culminacion";
      pages = (
        <CompletionActPage
          project={project}
          logos={logos}
          issuedDate={issuedDate}
        />
      );
      break;
    case "ficha_completa":
    default:
      filePrefix = "SIGA_PEST_Dossier";
      pages = (
        <FullDossierPage
          project={project}
          logos={logos}
          issuedDate={issuedDate}
        />
      );
      break;
  }

  const doc = (
    <Document
      title={`${filePrefix} — ${project.title}`}
      author='E.T.C. "Andrés Bello" — S.I.G.A.'
    >
      {pages}
    </Document>
  );

  const blob = await pdf(doc).toBlob();
  triggerPdfDownload(blob, `${filePrefix}_${safeSlug(project.title)}.pdf`);
}

export async function downloadSocioproductiveProjectPdf(
  project: PestProjectDetailDto
): Promise<void> {
  return downloadPestTemplatePdf(project, "ficha_completa");
}
