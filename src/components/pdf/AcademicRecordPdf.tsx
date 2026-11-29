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
import { formatPromedioDisplay } from "@/features/estudiante/academic-history";
import type { StudentAcademicHistoryPageData } from "@/features/estudiante/academic-history-data";

const styles = StyleSheet.create({
  page: {
    paddingTop: 28,
    paddingBottom: 46,
    paddingHorizontal: 32,
    fontFamily: "Helvetica",
    fontSize: 8.5,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    borderBottomWidth: 1.5,
    borderBottomColor: "#102a68",
    paddingBottom: 8,
    marginBottom: 10,
    gap: 10,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flex: 1,
  },
  logo: {
    width: 38,
    height: 38,
  },
  headerTitleLine: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textTransform: "uppercase",
    lineHeight: 1.25,
  },
  headerSchoolLine: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: "#102a68",
    textTransform: "uppercase",
    marginTop: 1,
  },
  headerSubLine: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#334155",
    textTransform: "uppercase",
    marginTop: 1,
  },
  headerDocType: {
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textTransform: "uppercase",
    marginTop: 2,
  },
  headerRight: {
    alignItems: "flex-end",
    minWidth: 74,
  },
  headerMeta: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#1e293b",
  },
  headerPageNum: {
    fontSize: 7.5,
    color: "#475569",
    marginTop: 2,
  },
  idBlock: {
    marginBottom: 10,
    paddingBottom: 6,
    borderBottomWidth: 0.75,
    borderBottomColor: "#94a3b8",
  },
  idRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 3,
    gap: 10,
  },
  idPair: {
    flexDirection: "row",
    gap: 4,
  },
  idLabel: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textTransform: "uppercase",
  },
  idValue: {
    fontSize: 8,
    color: "#1e293b",
  },
  tableSuperHeader: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 1,
  },
  califGroupHead: {
    width: "26%",
    textAlign: "center",
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textTransform: "uppercase",
  },
  tableHead: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#0f172a",
    borderStyle: "dashed",
    paddingBottom: 3,
    marginBottom: 4,
  },
  colPeriodH: {
    width: "14%",
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  colCodeH: {
    width: "11%",
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  colSubjectH: {
    width: "41%",
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  colHoursH: {
    width: "8%",
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textAlign: "center",
  },
  colWordsH: {
    width: "18%",
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  colNumH: {
    width: "8%",
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textAlign: "right",
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 1.8,
  },
  colPeriod: {
    width: "14%",
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#1e293b",
    paddingRight: 4,
  },
  colPeriodSub: {
    fontSize: 6.5,
    fontFamily: "Helvetica",
    color: "#64748b",
  },
  colCode: {
    width: "11%",
    fontSize: 7.5,
    color: "#334155",
  },
  colSubject: {
    width: "41%",
    fontSize: 7.5,
    color: "#0f172a",
    textTransform: "uppercase",
    paddingRight: 4,
  },
  colHours: {
    width: "8%",
    fontSize: 7.5,
    color: "#334155",
    textAlign: "center",
  },
  colWords: {
    width: "18%",
    fontSize: 7.5,
    color: "#0f172a",
  },
  colNum: {
    width: "8%",
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textAlign: "right",
  },
  subtotalBar: {
    borderTopWidth: 0.75,
    borderBottomWidth: 1,
    borderColor: "#334155",
    borderStyle: "dashed",
    paddingVertical: 3,
    marginTop: 2,
    marginBottom: 6,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  subtotalText: {
    fontSize: 7.8,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  emptyBox: {
    borderWidth: 0.75,
    borderColor: "#94a3b8",
    borderStyle: "dashed",
    padding: 16,
    marginVertical: 12,
    textAlign: "center",
    fontSize: 8.5,
    color: "#475569",
  },
  totalsBlock: {
    marginTop: 14,
    width: "58%",
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2,
    borderBottomWidth: 0.5,
    borderBottomColor: "#cbd5e1",
    borderStyle: "dotted",
  },
  totalLabel: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    textTransform: "uppercase",
  },
  totalValue: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#102a68",
  },
  formulaNote: {
    marginTop: 4,
    fontSize: 7,
    color: "#475569",
  },
  footer: {
    position: "absolute",
    left: 32,
    right: 32,
    bottom: 18,
    borderTopWidth: 0.75,
    borderTopColor: "#64748b",
    paddingTop: 4,
  },
  footerBold: {
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    color: "#1e293b",
  },
  footerText: {
    fontSize: 6.8,
    color: "#475569",
    marginTop: 1,
  },
});

function FichaAcademicaDocumentLayout({
  data,
  generatedDate,
  logoDataUrl,
}: {
  data: StudentAcademicHistoryPageData;
  generatedDate: string;
  logoDataUrl: string | null;
}) {
  const { general, fichaAcademica } = data;

  return (
    <Document title={`Ficha Académica - ${general.fullName}`}>
      <Page size="LETTER" style={styles.page}>
        {/* Membrete institucional repetido en cada página */}
        <View style={styles.header} fixed>
          <View style={styles.headerLeft}>
            {logoDataUrl ? (
              <PdfImage src={logoDataUrl} style={styles.logo} />
            ) : null}
            <View>
              <Text style={styles.headerTitleLine}>
                República Bolivariana de Venezuela · MPPE
              </Text>
              <Text style={styles.headerSchoolLine}>
                Escuela Técnica Comercial &ldquo;Andrés Bello&rdquo;
              </Text>
              <Text style={styles.headerSubLine}>
                Coordinación de Control de Estudios y Evaluación
              </Text>
              <Text style={styles.headerDocType}>Ficha Académica</Text>
            </View>
          </View>
          <View style={styles.headerRight}>
            <Text style={styles.headerMeta}>{generatedDate}</Text>
            <Text
              style={styles.headerPageNum}
              render={({ pageNumber, totalPages }) =>
                `Pág ${pageNumber} de ${totalPages}`
              }
            />
          </View>
        </View>

        {/* Bloque de identificación */}
        <View style={styles.idBlock} fixed>
          <View style={styles.idRow}>
            <View style={styles.idPair}>
              <Text style={styles.idLabel}>Cédula:</Text>
              <Text style={styles.idValue}>{general.cedulaDisplay}</Text>
            </View>
            <View style={styles.idPair}>
              <Text style={styles.idLabel}>Nombre:</Text>
              <Text style={styles.idValue}>{general.formalFullName}</Text>
            </View>
          </View>
          <View style={styles.idRow}>
            <View style={styles.idPair}>
              <Text style={styles.idLabel}>Plantel:</Text>
              <Text style={styles.idValue}>
                Unare II, Puerto Ordaz · DEA {general.deaCode}
              </Text>
            </View>
            <View style={styles.idPair}>
              <Text style={styles.idLabel}>Expediente:</Text>
              <Text style={styles.idValue}>{general.expedienteCode}</Text>
            </View>
            <View style={styles.idPair}>
              <Text style={styles.idLabel}>Nivel:</Text>
              <Text style={styles.idValue}>
                {general.gradeYear
                  ? `${general.gradeYear}.º Año${general.sectionLetter ? ` · Sec. ${general.sectionLetter}` : ""}`
                  : "—"}
              </Text>
            </View>
          </View>
          <View style={styles.idPair}>
            <Text style={styles.idLabel}>Mención Técnica:</Text>
            <Text style={styles.idValue}>
              {general.mencionName
                ? `${general.mencionName}${general.mencionSpecialty ? ` (${general.mencionSpecialty})` : ""}`
                : "Sin mención asignada"}
            </Text>
          </View>
        </View>

        {/* Encabezado de tabla cronológica */}
        <View style={styles.tableSuperHeader} fixed>
          <Text style={styles.califGroupHead}>Calificaciones</Text>
        </View>
        <View style={styles.tableHead} fixed>
          <Text style={styles.colPeriodH}>PERÍODO</Text>
          <Text style={styles.colCodeH}>CÓDIGO</Text>
          <Text style={styles.colSubjectH}>ÁREA DE FORMACIÓN</Text>
          <Text style={styles.colHoursH}>HORAS</Text>
          <Text style={styles.colWordsH}>LETRAS</Text>
          <Text style={styles.colNumH}>NÚMEROS</Text>
        </View>

        {fichaAcademica.sections.length === 0 ? (
          <Text style={styles.emptyBox}>
            Aún no existen calificaciones registradas en el expediente del
            estudiante.
          </Text>
        ) : (
          fichaAcademica.sections.map((section) => (
            <View key={section.key} wrap={false}>
              {section.rows.map((row, idx) => (
                <View key={row.key} style={styles.tableRow}>
                  <View style={styles.colPeriod}>
                    {idx === 0 ? (
                      <>
                        <Text>{section.periodLabel}</Text>
                        <Text style={styles.colPeriodSub}>
                          {section.gradeYearLabel}
                        </Text>
                      </>
                    ) : (
                      <Text> </Text>
                    )}
                  </View>
                  <Text style={styles.colCode}>{row.subjectCode}</Text>
                  <Text style={styles.colSubject}>{row.subjectName}</Text>
                  <Text style={styles.colHours}>{row.workloadLabel}</Text>
                  <Text style={styles.colWords}>{row.gradeInWords}</Text>
                  <Text style={styles.colNum}>{row.gradeNumberLabel}</Text>
                </View>
              ))}
              <View style={styles.subtotalBar}>
                <Text style={styles.subtotalText}>
                  ÁREAS APROBADAS: {section.approvedCount} /{" "}
                  {section.totalCount}
                  {section.periodAverage !== null
                    ? `    ·    PROMEDIO DEL PERÍODO: ${formatPromedioDisplay(section.periodAverage)}`
                    : ""}
                </Text>
              </View>
            </View>
          ))
        )}

        {/* Bloque final de totales */}
        <View style={styles.totalsBlock} wrap={false}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total áreas cursadas</Text>
            <Text style={styles.totalValue}>
              {fichaAcademica.totalTakenCount}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total áreas aprobadas</Text>
            <Text style={styles.totalValue}>
              {fichaAcademica.totalApprovedCount}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Promedio general acumulado</Text>
            <Text style={styles.totalValue}>
              {fichaAcademica.overallAverage !== null
                ? `${formatPromedioDisplay(fichaAcademica.overallAverage)} / 20`
                : "—"}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>
              Promedio de la mención (técnicas)
            </Text>
            <Text style={styles.totalValue}>
              {fichaAcademica.technicalCoreAverage !== null
                ? `${formatPromedioDisplay(fichaAcademica.technicalCoreAverage)} / 20`
                : "—"}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Índice de eficiencia (*)</Text>
            <Text style={styles.totalValue}>
              {fichaAcademica.efficiencyIndex !== null
                ? fichaAcademica.efficiencyIndex.toFixed(2)
                : "—"}
            </Text>
          </View>
          <Text style={styles.formulaNote}>
            (*) Índice de Eficiencia = Total Áreas Aprobadas / Total Áreas
            Cursadas
          </Text>
        </View>

        {/* Pie de página fijo */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerBold}>
            Documento informativo de consulta estudiantil — No sustituye la
            Certificación Oficial con sello y código QR.
          </Text>
          <Text style={styles.footerText}>
            E.T.C. &ldquo;Andrés Bello&rdquo; · Av. Guarapiche, Sector II de
            Unare II, Puerto Ordaz, Estado Bolívar · Código DEA{" "}
            {general.deaCode} · S.I.G.A.
          </Text>
        </View>
      </Page>
    </Document>
  );
}

/**
 * Genera y descarga la Ficha Académica (récord cronológico de áreas cursadas)
 * en PDF desde el navegador (`0 MB` en servidor).
 */
export async function downloadFichaAcademicaPdf(
  data: StudentAcademicHistoryPageData
): Promise<void> {
  const logoDataUrl = await loadLogoAsPngDataUrl();
  const generatedDate = new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date());

  const blob = await pdf(
    <FichaAcademicaDocumentLayout
      data={data}
      generatedDate={generatedDate}
      logoDataUrl={logoDataUrl}
    />
  ).toBlob();

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  const safeCedula = data.general.cedulaDisplay.replace(/[^A-Za-z0-9]/g, "");
  link.download = `SIGA-Ficha-Academica-${safeCedula || "Estudiante"}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
