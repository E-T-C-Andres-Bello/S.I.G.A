"use client";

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
import type { StudentInternshipPortalData } from "@/features/pasantias/student-internship-data";
import type { InternshipPdfTemplateKey } from "@/lib/validators/pasantias";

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
    paddingBottom: 42,
    paddingHorizontal: 38,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  coverPage: {
    paddingTop: 52,
    paddingBottom: 52,
    paddingLeft: 85, // ~3-4 cm visual proportional to 14 Normas
    paddingRight: 64,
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
  coverMppeLogo: {
    width: 48,
    height: 48,
  },
  coverMembrete: {
    flex: 1,
    textAlign: "center",
    fontFamily: "Times-Bold",
    fontSize: 10.5,
    lineHeight: 1.35,
    textTransform: "uppercase",
  },
  coverCenter: {
    textAlign: "center",
    marginVertical: 60,
    paddingHorizontal: 8,
  },
  coverTitle: {
    fontFamily: "Times-Bold",
    fontSize: 12,
    lineHeight: 1.6,
  },
  coverRightSign: {
    alignSelf: "flex-end",
    width: "46%",
    fontSize: 11.5,
    lineHeight: 1.5,
    marginBottom: 40,
  },
  coverBottom: {
    textAlign: "center",
    fontSize: 11.5,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1.5,
    borderBottomColor: "#102a68",
    paddingBottom: 8,
    marginBottom: 14,
    gap: 10,
  },
  logoSm: {
    width: 36,
    height: 36,
  },
  mppeSm: {
    width: 68,
    height: 31,
  },
  headerCenter: {
    flex: 1,
    textAlign: "center",
  },
  headerSub: {
    fontSize: 7.5,
    color: "#475569",
    textTransform: "uppercase",
  },
  headerTitle: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: "#0b1d59",
    marginTop: 1.5,
  },
  docTitle: {
    fontSize: 12.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textAlign: "center",
    marginBottom: 4,
    textTransform: "uppercase",
  },
  docSubtitle: {
    fontSize: 8.5,
    color: "#475569",
    textAlign: "center",
    marginBottom: 14,
  },
  box: {
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 4,
    padding: 10,
    marginBottom: 10,
    backgroundColor: "#f8fafc",
  },
  boxTitle: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: "#102a68",
    marginBottom: 5,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 3,
    borderBottomWidth: 0.4,
    borderBottomColor: "#e2e8f0",
    gap: 8,
  },
  label: {
    fontSize: 8.5,
    color: "#475569",
    fontFamily: "Helvetica-Bold",
  },
  value: {
    fontSize: 8.5,
    color: "#0f172a",
    textAlign: "right",
    flex: 1,
  },
  paragraph: {
    fontSize: 9.5,
    lineHeight: 1.55,
    textAlign: "justify",
    marginBottom: 8,
  },
  bullet: {
    fontSize: 8.5,
    lineHeight: 1.45,
    marginBottom: 3,
    paddingLeft: 8,
  },
  tableHead: {
    flexDirection: "row",
    backgroundColor: "#102a68",
    color: "#ffffff",
    paddingVertical: 4,
    paddingHorizontal: 5,
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#cbd5e1",
    paddingVertical: 4,
    paddingHorizontal: 5,
    fontSize: 8,
  },
  signGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 28,
    gap: 20,
  },
  signBox: {
    flex: 1,
    borderTopWidth: 0.75,
    borderTopColor: "#334155",
    paddingTop: 5,
    textAlign: "center",
    fontSize: 8,
    color: "#334155",
  },
  footer: {
    position: "absolute",
    left: 38,
    right: 38,
    bottom: 18,
    borderTopWidth: 0.5,
    borderTopColor: "#94a3b8",
    paddingTop: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7,
    color: "#64748b",
  },
});

function InstitutionalHeader({
  schoolLogo,
  mppeLogo,
}: {
  schoolLogo: string | null;
  mppeLogo: string | null;
}) {
  return (
    <View style={styles.header} fixed>
      {schoolLogo ? <PdfImage src={schoolLogo} style={styles.logoSm} /> : null}
      <View style={styles.headerCenter}>
        <Text style={styles.headerSub}>
          República Bolivariana de Venezuela · MPPE
        </Text>
        <Text style={styles.headerTitle}>
          Escuela Técnica Comercial &ldquo;Andrés Bello&rdquo;
        </Text>
        <Text style={styles.headerSub}>
          Unare II, Puerto Ordaz · Código DEA OD01340701 · Coordinación de
          Pasantías
        </Text>
      </View>
      {mppeLogo ? <PdfImage src={mppeLogo} style={styles.mppeSm} /> : null}
    </View>
  );
}

function InstitutionalFooter({ generatedDate }: { generatedDate: string }) {
  return (
    <View style={styles.footer} fixed>
      <Text>
        S.I.G.A. · E.T.C. &ldquo;Andrés Bello&rdquo; · Generado el{" "}
        {generatedDate}
      </Text>
      <Text
        render={({ pageNumber, totalPages }) =>
          `Pág ${pageNumber} de ${totalPages}`
        }
      />
    </View>
  );
}

function CaratulaYPortadaDoc({
  data,
  schoolLogo,
  mppeEmblem,
  monthYear,
}: {
  data: StudentInternshipPortalData;
  schoolLogo: string | null;
  mppeEmblem: string | null;
  monthYear: string;
}) {
  const companyName =
    data.placement?.company.businessName ?? "___________________________";
  const schoolYear = data.student.schoolYearName ?? "2025 - 2026";

  const renderPage = (includeCedula: boolean) => (
    <Page size="LETTER" style={styles.coverPage}>
      <View style={styles.coverHeader}>
        {schoolLogo ? (
          <PdfImage src={schoolLogo} style={styles.coverLogo} />
        ) : null}
        <Text style={styles.coverMembrete}>
          {"REPÚBLICA BOLIVARIANA DE VENEZUELA\nMINISTERIO DEL PODER POPULAR PARA LA EDUCACIÓN\nESCUELA TÉCNICA COMERCIAL “ANDRÉS BELLO”\nPUERTO ORDAZ - ESTADO BOLÍVAR"}
        </Text>
        {mppeEmblem ? (
          <PdfImage src={mppeEmblem} style={styles.coverMppeLogo} />
        ) : null}
      </View>

      <View style={styles.coverCenter}>
        <Text style={styles.coverTitle}>
          Descripción de las Pasantías realizadas en el Departamento de
          ______________________ de la Empresa {companyName}
        </Text>
        <Text style={[styles.coverTitle, { marginTop: 8 }]}>
          Año Escolar {schoolYear}
        </Text>
        {data.student.mencionName ? (
          <Text style={{ fontSize: 11, marginTop: 6 }}>
            Mención: {data.student.mencionName}
          </Text>
        ) : null}
      </View>

      <View style={styles.coverRightSign}>
        <Text>Nombres y Apellidos:</Text>
        <Text style={{ fontFamily: "Times-Bold" }}>
          {data.student.fullName}
        </Text>
        {includeCedula ? (
          <Text>C.I. {data.student.cedulaDisplay}</Text>
        ) : null}
      </View>

      <Text style={styles.coverBottom}>Ciudad Guayana, {monthYear}.</Text>
    </Page>
  );

  return (
    <Document title={`Carátula y Portada Oficial - ${data.student.fullName}`}>
      {renderPage(false)}
      {renderPage(true)}
    </Document>
  );
}

function StandardFormatDoc({
  templateKey,
  data,
  schoolLogo,
  mppeLogo,
  generatedDate,
}: {
  templateKey: Exclude<InternshipPdfTemplateKey, "caratula_portada">;
  data: StudentInternshipPortalData;
  schoolLogo: string | null;
  mppeLogo: string | null;
  generatedDate: string;
}) {
  const { student, placement, hours, weeklyLogs, resources } = data;
  const normativeRules = resources.filter(
    (r) => r.resourceKind === "normative_rule"
  );
  const chapters = resources.filter((r) => r.resourceKind === "report_chapter");
  const checklistPhases = resources.filter(
    (r) => r.resourceKind === "checklist_phase"
  );

  const titles: Record<typeof templateKey, string> = {
    manual_pasante: "Manual Integral del Pasante y 14 Normas Oficiales",
    planilla_postulacion: "Planilla de Registro y Postulación de Pasantía",
    control_horas: "Control de Asistencia y Cronograma Semanal (1440 h)",
    carta_postulacion: "Modelo de Carta de Postulación Empresarial",
    rubrica_evaluacion: "Rúbrica de Evaluación Empresarial y Académica",
  };

  return (
    <Document title={`${titles[templateKey]} - ${student.fullName}`}>
      <Page size="LETTER" style={styles.page}>
        <InstitutionalHeader schoolLogo={schoolLogo} mppeLogo={mppeLogo} />

        <Text style={styles.docTitle}>{titles[templateKey]}</Text>
        <Text style={styles.docSubtitle}>
          Práctica Profesional (6.º Año · 1440 h) · Mención{" "}
          {student.mencionName ?? "Técnica"} · Período{" "}
          {student.schoolYearName ?? "Vigente"}
        </Text>

        {templateKey === "manual_pasante" ? (
          <>
            {normativeRules.map((rule) => {
              const items = Array.isArray(rule.metadata.rules)
                ? (rule.metadata.rules as string[])
                : [];
              return (
                <View key={rule.id} style={styles.box} wrap={false}>
                  <Text style={styles.boxTitle}>{rule.title}</Text>
                  {items.map((txt, idx) => (
                    <Text key={idx} style={styles.bullet}>
                      • {txt}
                    </Text>
                  ))}
                </View>
              );
            })}
            <View style={styles.box}>
              <Text style={styles.boxTitle}>
                Guía de Redacción del Informe Final (Capítulo por Capítulo)
              </Text>
              {chapters.map((ch) => {
                const subsections = Array.isArray(ch.metadata.subsections)
                  ? (ch.metadata.subsections as string[])
                  : [];
                return (
                  <View key={ch.id} style={{ marginBottom: 7 }} wrap={false}>
                    <Text style={{ fontSize: 9, fontFamily: "Helvetica-Bold" }}>
                      {ch.title}
                    </Text>
                    <Text
                      style={{ fontSize: 8.2, color: "#334155", marginTop: 1.5 }}
                    >
                      {ch.bodyMarkdown ?? ch.summary}
                    </Text>
                    {subsections.map((sub, idx) => (
                      <Text key={idx} style={styles.bullet}>
                        – {sub}
                      </Text>
                    ))}
                  </View>
                );
              })}
            </View>
            {checklistPhases.length > 0 ? (
              <View style={styles.box}>
                <Text style={styles.boxTitle}>
                  Lista de Verificación del Pasante por Fases
                </Text>
                {checklistPhases.map((phase) => {
                  const rawItems = Array.isArray(phase.metadata.items)
                    ? phase.metadata.items
                    : [];
                  const labels = rawItems
                    .map((item) =>
                      typeof item === "string"
                        ? item
                        : item &&
                            typeof item === "object" &&
                            typeof (item as { label?: unknown }).label ===
                              "string"
                          ? (item as { label: string }).label
                          : ""
                    )
                    .filter(Boolean);
                  return (
                    <View
                      key={phase.id}
                      style={{ marginBottom: 6 }}
                      wrap={false}
                    >
                      <Text
                        style={{ fontSize: 8.8, fontFamily: "Helvetica-Bold" }}
                      >
                        {phase.title}
                      </Text>
                      {labels.map((label, idx) => (
                        <Text key={idx} style={styles.bullet}>
                          [ ] {label}
                        </Text>
                      ))}
                    </View>
                  );
                })}
              </View>
            ) : null}
          </>
        ) : null}

        {templateKey === "planilla_postulacion" ? (
          <>
            <View style={styles.box}>
              <Text style={styles.boxTitle}>1. Datos del Estudiante Pasante</Text>
              <View style={styles.row}>
                <Text style={styles.label}>Nombres y Apellidos:</Text>
                <Text style={styles.value}>{student.fullName}</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Cédula de Identidad:</Text>
                <Text style={styles.value}>{student.cedulaDisplay}</Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Mención y Especialidad:</Text>
                <Text style={styles.value}>
                  {student.mencionName ?? "—"}
                  {student.mencionSpecialty
                    ? ` (${student.mencionSpecialty})`
                    : ""}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Año y Sección:</Text>
                <Text style={styles.value}>
                  {student.gradeYear ?? 6}.º Año · Sección{" "}
                  {student.sectionLetter ?? "—"}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Correo Institucional:</Text>
                <Text style={styles.value}>
                  {student.institutionalEmail ?? "—"}
                </Text>
              </View>
            </View>

            <View style={styles.box}>
              <Text style={styles.boxTitle}>
                2. Empresa Receptora y Tutores Asignados
              </Text>
              <View style={styles.row}>
                <Text style={styles.label}>Razón Social / RIF:</Text>
                <Text style={styles.value}>
                  {placement
                    ? `${placement.company.businessName} (${placement.company.rif})`
                    : "Por asignar / indicar en entrevista"}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Zona / Dirección:</Text>
                <Text style={styles.value}>
                  {placement
                    ? `${placement.company.parishZone} · ${placement.company.address}`
                    : "Ciudad Guayana, Estado Bolívar"}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Tutor Empresarial:</Text>
                <Text style={styles.value}>
                  {placement?.companyTutorName ?? "___________________________"}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Tutor Académico (E.T.C.):</Text>
                <Text style={styles.value}>
                  {placement?.academicTutorName ?? "Por asignar por Coordinación"}
                </Text>
              </View>
            </View>

            <View style={styles.signGrid}>
              <Text style={styles.signBox}>Firma del Pasante</Text>
              <Text style={styles.signBox}>Coordinación de Pasantías</Text>
              <Text style={styles.signBox}>Sello de la Empresa</Text>
            </View>
          </>
        ) : null}

        {templateKey === "control_horas" ? (
          <>
            <View style={styles.box}>
              <View style={styles.row}>
                <Text style={styles.label}>Pasante:</Text>
                <Text style={styles.value}>
                  {student.fullName} ({student.cedulaDisplay})
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Empresa Receptora:</Text>
                <Text style={styles.value}>
                  {placement?.company.businessName ?? "_______________________"}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={styles.label}>Avance acumulado:</Text>
                <Text style={styles.value}>
                  {hours.approvedHours} h aprobadas / {hours.totalLoggedHours} h
                  registradas de {hours.targetHours} h reglamentarias
                </Text>
              </View>
            </View>

            <View style={styles.tableHead}>
              <Text style={{ width: "10%" }}>Sem.</Text>
              <Text style={{ width: "12%", textAlign: "center" }}>Horas</Text>
              <Text style={{ width: "56%" }}>
                Actividades Técnicas Ejecutadas
              </Text>
              <Text style={{ width: "22%", textAlign: "right" }}>
                Validación Tutor
              </Text>
            </View>

            {(weeklyLogs.length > 0
              ? weeklyLogs
              : Array.from({ length: 12 }, (_, idx) => ({
                  id: `blank-${idx}`,
                  weekNumber: idx + 1,
                  hoursLogged: 0,
                  activitiesSummary: "",
                  tutorApproved: false,
                }))
            ).map((log) => (
              <View key={log.id} style={styles.tableRow} wrap={false}>
                <Text style={{ width: "10%" }}>#{log.weekNumber}</Text>
                <Text style={{ width: "12%", textAlign: "center" }}>
                  {log.hoursLogged > 0 ? `${log.hoursLogged} h` : "___"}
                </Text>
                <Text style={{ width: "56%" }}>
                  {log.activitiesSummary || "__________________________________"}
                </Text>
                <Text style={{ width: "22%", textAlign: "right" }}>
                  {log.tutorApproved ? "Validada" : "Firma: _________"}
                </Text>
              </View>
            ))}

            <View style={styles.signGrid}>
              <Text style={styles.signBox}>Firma del Tutor Empresarial</Text>
              <Text style={styles.signBox}>Firma del Tutor Académico</Text>
            </View>
          </>
        ) : null}

        {templateKey === "carta_postulacion" ? (
          <>
            <Text style={[styles.paragraph, { textAlign: "right" }]}>
              Ciudad Guayana, {generatedDate}
            </Text>
            <Text style={styles.paragraph}>
              Señores:{"\n"}
              Departamento de Recursos Humanos / Talento Humano{"\n"}
              {placement?.company.businessName ??
                "[Nombre de la Empresa Receptora en Ciudad Guayana]"}
              {"\n"}
              Presente.-
            </Text>
            <Text style={styles.paragraph}>
              Reciban un cordial saludo institucional en nombre de la Escuela
              Técnica Comercial &ldquo;Andrés Bello&rdquo; (Código DEA
              OD01340701), adscrita al Ministerio del Poder Popular para la
              Educación. Por medio de la presente postulamos al estudiante{" "}
              {student.fullName}, portador de la Cédula de Identidad{" "}
              {student.cedulaDisplay}, cursante del 6.º Año de Educación Media
              Técnica en la Mención {student.mencionName ?? "Técnica"}, para
              realizar su Práctica Profesional reglamentaria de 1440 horas en su
              prestigiosa organización.
            </Text>
            <Text style={styles.paragraph}>
              Agradecemos de antemano el respaldo brindado a la formación de
              nuestros futuros Técnicos Medios en Ciudad Guayana y quedamos a su
              entera disposición para formalizar la aceptación y seguimiento
              académico correspondiente.
            </Text>
            <View style={styles.box}>
              <Text style={{ fontSize: 8, color: "#475569" }}>
                Nota: Este documento es un modelo de referencia pre-llenado. Para
                consignarlo ante la empresa, solicite la firma y sello húmedo en
                la Coordinación de Pasantías del plantel.
              </Text>
            </View>
            <View style={styles.signGrid}>
              <Text style={styles.signBox}>Coordinación de Pasantías</Text>
              <Text style={styles.signBox}>Dirección del Plantel</Text>
            </View>
          </>
        ) : null}

        {templateKey === "rubrica_evaluacion" ? (
          <>
            <View style={styles.tableHead}>
              <Text style={{ width: "30%" }}>Dimensión Evaluada</Text>
              <Text style={{ width: "52%" }}>Indicadores de Desempeño</Text>
              <Text style={{ width: "18%", textAlign: "right" }}>Escala</Text>
            </View>
            {[
              [
                "Responsabilidad y Puntualidad",
                "Cumplimiento de horario integral, asistencia constante a las 1440 h y entrega puntual de bitácoras.",
                "1 – 20 pts",
              ],
              [
                "Dominio Técnico de la Mención",
                "Aplicación efectiva de conocimientos de Telemática, Aduana o Turismo en tareas reales de la empresa.",
                "1 – 20 pts",
              ],
              [
                "Iniciativa y Trabajo en Equipo",
                "Capacidad de adaptación, comunicación profesional, ética laboral y respeto a protocolos internos.",
                "1 – 20 pts",
              ],
              [
                "Informe Final (14 Normas)",
                "Estructura Capítulos I–III, tercera persona, tiempos en pasado, márgenes 4-3-3-3 cm y anexos.",
                "1 – 20 pts",
              ],
              [
                "Defensa y Exposición Final",
                "Claridad expositiva, dominio de respuestas ante jurado y uso correcto de identidad visual.",
                "1 – 20 pts",
              ],
            ].map(([dim, desc, scale], i) => (
              <View key={i} style={styles.tableRow} wrap={false}>
                <Text style={{ width: "30%", fontFamily: "Helvetica-Bold" }}>
                  {dim}
                </Text>
                <Text style={{ width: "52%" }}>{desc}</Text>
                <Text style={{ width: "18%", textAlign: "right" }}>
                  {scale}
                </Text>
              </View>
            ))}
            <View style={styles.signGrid}>
              <Text style={styles.signBox}>Tutor Empresarial</Text>
              <Text style={styles.signBox}>Tutor Académico</Text>
              <Text style={styles.signBox}>Coordinación de Pasantías</Text>
            </View>
          </>
        ) : null}

        <InstitutionalFooter generatedDate={generatedDate} />
      </Page>
    </Document>
  );
}

export async function downloadInternshipFormatPdf(
  templateKey: InternshipPdfTemplateKey,
  data: StudentInternshipPortalData
): Promise<void> {
  const [schoolLogo, mppeHorizontal, mppeEmblem] = await Promise.all([
    loadLogoAsPngDataUrl(),
    loadImageAsPngDataUrl("/images/institucion/logos/mppe-horizontal.png"),
    loadImageAsPngDataUrl("/images/institucion/logos/mppe-emblema.png"),
  ]);

  const now = new Date();
  const generatedDate = new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(now);
  const monthYear = new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    month: "long",
    year: "numeric",
  }).format(now);

  const docElement =
    templateKey === "caratula_portada" ? (
      <CaratulaYPortadaDoc
        data={data}
        schoolLogo={schoolLogo}
        mppeEmblem={mppeEmblem}
        monthYear={monthYear}
      />
    ) : (
      <StandardFormatDoc
        templateKey={templateKey}
        data={data}
        schoolLogo={schoolLogo}
        mppeLogo={mppeHorizontal}
        generatedDate={generatedDate}
      />
    );

  const blob = await pdf(docElement).toBlob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  const safeCedula = data.student.cedulaDisplay.replace(/[^A-Za-z0-9]/g, "");
  link.download = `SIGA-Pasantias-${templateKey}-${safeCedula || "Estudiante"}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
