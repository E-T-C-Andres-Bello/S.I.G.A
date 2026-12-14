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
import QRCode from "qrcode";
import { loadLogoAsPngDataUrl } from "@/components/pdf/OfficialDocumentPdf";
import { buildZipBlob, type ZipFileEntry } from "@/lib/pdf/zip-store";
import { formatVenezuelanCedulaDisplay } from "@/lib/validators/auth";

export interface BatchBoletinSubjectRow {
  subjectCode: string;
  subjectName: string;
  gradingScale: "NUMERIC_1_20" | "LITERAL_A_E";
  absences: number;
  m1Numeric: number | null;
  m1Literal: string | null;
  m2Numeric: number | null;
  m2Literal: string | null;
  m3Numeric: number | null;
  m3Literal: string | null;
  defNumeric: number | null;
  defLiteral: string | null;
  observation: string;
}

export interface BatchBoletinPendingRow {
  subjectName: string;
  attemptNumber: number;
  finalNumeric: number;
  passed: boolean;
}

export interface BatchBoletinStudentItem {
  documentId: string;
  verificationCode: string;
  studentUserId: string;
  firstName: string;
  lastName: string;
  cedula: string;
  studentAverage: number | null;
  sectionRank: number | null;
  subjects: BatchBoletinSubjectRow[];
  pendingSubjects: BatchBoletinPendingRow[];
}

export interface BatchBoletinesPayload {
  sectionId: string;
  schoolYearName: string;
  mencionName: string;
  specialty: string;
  gradeYear: number;
  sectionLetter: string;
  momentoId: string;
  momentoNumber: number;
  momentoName: string;
  totalStudents: number;
  sectionAverage: number | null;
  issuedNewCount: number;
  reusedCount: number;
  issuedAt: string;
  boletines: BatchBoletinStudentItem[];
}

const NAVY = "#0b1d59";
const COBALT = "#1c47c4";
const BORDER = "#334155";
const GRID = "#94a3b8";

const styles = StyleSheet.create({
  page: {
    paddingTop: 22,
    paddingBottom: 20,
    paddingHorizontal: 28,
    fontFamily: "Helvetica",
    fontSize: 8.2,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  topInstRow: {
    borderWidth: 1,
    borderColor: NAVY,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 5,
  },
  instTopLine: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
    letterSpacing: 0.4,
  },
  instSubLine: {
    fontSize: 7.8,
    color: "#334155",
    marginTop: 1.5,
  },
  identityBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: NAVY,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 6,
  },
  logo: {
    width: 38,
    height: 38,
  },
  idGrid: {
    flex: 1,
    gap: 2.5,
  },
  idRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  idField: {
    fontSize: 7.7,
    color: "#1e293b",
  },
  idBold: {
    fontFamily: "Helvetica-Bold",
    color: "#090d16",
  },
  qrCol: {
    alignItems: "center",
    width: 58,
  },
  qrImg: {
    width: 48,
    height: 48,
  },
  qrCodeLabel: {
    fontSize: 6.2,
    fontFamily: "Helvetica-Bold",
    color: COBALT,
    marginTop: 1.5,
    textAlign: "center",
  },
  docTitleWrap: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: NAVY,
    backgroundColor: "#f1f5f9",
    paddingVertical: 3.5,
    marginBottom: 4,
  },
  docTitle: {
    textAlign: "center",
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
    letterSpacing: 2.5,
  },
  table: {
    borderWidth: 1,
    borderColor: BORDER,
  },
  tHeadGroupRow: {
    flexDirection: "row",
    backgroundColor: "#e8eefb",
    borderBottomWidth: 0.8,
    borderBottomColor: BORDER,
  },
  tHeadColsRow: {
    flexDirection: "row",
    backgroundColor: "#f8fafc",
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  tRow: {
    flexDirection: "row",
    borderBottomWidth: 0.6,
    borderBottomColor: GRID,
    minHeight: 16,
    alignItems: "stretch",
  },
  tRowLast: {
    flexDirection: "row",
    minHeight: 16,
    alignItems: "stretch",
  },
  colSubject: {
    width: "34%",
    borderRightWidth: 0.7,
    borderRightColor: GRID,
    paddingHorizontal: 5,
    paddingVertical: 2.5,
    justifyContent: "center",
  },
  colNum: {
    width: "7%",
    borderRightWidth: 0.7,
    borderRightColor: GRID,
    paddingHorizontal: 2,
    paddingVertical: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  colObs: {
    width: "24%",
    paddingHorizontal: 5,
    paddingVertical: 2.5,
    justifyContent: "center",
  },
  thGroupLabel: {
    fontSize: 7.1,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
    textAlign: "center",
    paddingVertical: 2.5,
  },
  thText: {
    fontSize: 6.9,
    fontFamily: "Helvetica-Bold",
    color: "#1e293b",
    textAlign: "center",
  },
  tdSubject: {
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
  },
  tdVal: {
    fontSize: 7.7,
    color: "#0f172a",
    textAlign: "center",
  },
  tdValBold: {
    fontSize: 7.9,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
    textAlign: "center",
  },
  tdObs: {
    fontSize: 6.9,
    color: "#334155",
  },
  pendingBox: {
    marginTop: 5,
    borderWidth: 0.8,
    borderColor: GRID,
    backgroundColor: "#fffbeb",
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  pendingTitle: {
    fontSize: 7.2,
    fontFamily: "Helvetica-Bold",
    color: "#92400e",
    marginBottom: 1.5,
  },
  pendingText: {
    fontSize: 7.1,
    color: "#78350f",
  },
  summaryBox: {
    marginTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    borderTopWidth: 0.9,
    borderTopColor: BORDER,
    paddingTop: 6,
  },
  statsCol: {
    flex: 1,
    gap: 3,
  },
  statLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingRight: 16,
  },
  statLabel: {
    fontSize: 7.6,
    color: "#1e293b",
  },
  statValue: {
    fontSize: 8.1,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
  },
  sealSigCol: {
    width: "36%",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingTop: 18,
  },
  sigLine: {
    width: "86%",
    borderTopWidth: 0.8,
    borderTopColor: "#0f172a",
    paddingTop: 2.5,
    textAlign: "center",
    fontSize: 7.2,
    color: "#334155",
  },
  tearOffLine: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#64748b",
    borderStyle: "dashed",
    paddingTop: 7,
  },
  slipHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 3,
  },
  slipTitle: {
    fontSize: 7.8,
    fontFamily: "Helvetica-Bold",
    color: NAVY,
  },
  slipBody: {
    fontSize: 7.5,
    lineHeight: 1.45,
    color: "#1e293b",
  },
  slipFooter: {
    marginTop: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  slipSigBox: {
    width: "38%",
    alignItems: "center",
  },
});

function formatGradeCell(
  num: number | null,
  lit: string | null,
  scale: "NUMERIC_1_20" | "LITERAL_A_E"
): string {
  if (scale === "LITERAL_A_E") return lit ?? "—";
  if (num === null || num === undefined) return "—";
  return String(num).padStart(2, "0");
}

function formatDateVE(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat("es-VE").format(new Date());
  }
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "America/Caracas",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

function BoletinSinglePage({
  payload,
  student,
  qrDataUrl,
  logoDataUrl,
}: {
  payload: BatchBoletinesPayload;
  student: BatchBoletinStudentItem;
  qrDataUrl: string;
  logoDataUrl: string | null;
}) {
  const issuedDate = formatDateVE(payload.issuedAt);
  const fullNameUpper = `${student.lastName}, ${student.firstName}`.toUpperCase();
  const cedulaFormatted = formatVenezuelanCedulaDisplay(student.cedula);

  return (
    <Page size="LETTER" style={styles.page}>
      {/* Cabecera Institucional */}
      <View style={styles.topInstRow}>
        <Text style={styles.instTopLine}>
          ESCUELA TÉCNICA COMERCIAL &ldquo;ANDRÉS BELLO&rdquo;
        </Text>
        <Text style={styles.instSubLine}>
          CÓDIGO DEL PLANTEL: OD01340701 · PUERTO ORDAZ, ESTADO BOLÍVAR
        </Text>
      </View>

      {/* Identificación del estudiante + QR */}
      <View style={styles.identityBox}>
        {logoDataUrl ? <PdfImage src={logoDataUrl} style={styles.logo} /> : null}

        <View style={styles.idGrid}>
          <View style={styles.idRow}>
            <Text style={styles.idField}>
              CÉDULA: <Text style={styles.idBold}>{cedulaFormatted}</Text>
            </Text>
            <Text style={styles.idField}>
              APELLIDOS / NOMBRES:{" "}
              <Text style={styles.idBold}>{fullNameUpper}</Text>
            </Text>
          </View>
          <View style={styles.idRow}>
            <Text style={styles.idField}>
              ESPECIALIDAD / MENCIÓN:{" "}
              <Text style={styles.idBold}>
                {payload.specialty.toUpperCase()} ·{" "}
                {payload.mencionName.toUpperCase()}
              </Text>
            </Text>
          </View>
          <View style={styles.idRow}>
            <Text style={styles.idField}>
              SECCIÓN:{" "}
              <Text style={styles.idBold}>
                {payload.gradeYear}.º Año &ldquo;{payload.sectionLetter}&rdquo;
              </Text>
            </Text>
            <Text style={styles.idField}>
              AÑO ESCOLAR:{" "}
              <Text style={styles.idBold}>{payload.schoolYearName}</Text>
            </Text>
            <Text style={styles.idField}>
              MOMENTO:{" "}
              <Text style={styles.idBold}>{payload.momentoName}</Text>
            </Text>
            <Text style={styles.idField}>
              FECHA: <Text style={styles.idBold}>{issuedDate}</Text>
            </Text>
          </View>
        </View>

        <View style={styles.qrCol}>
          <PdfImage src={qrDataUrl} style={styles.qrImg} />
          <Text style={styles.qrCodeLabel}>{student.verificationCode}</Text>
        </View>
      </View>

      {/* Título */}
      <View style={styles.docTitleWrap}>
        <Text style={styles.docTitle}>BOLETÍN DE CALIFICACIONES</Text>
      </View>

      {/* Tabla Académica */}
      <View style={styles.table}>
        <View style={styles.tHeadGroupRow}>
          <View style={styles.colSubject}>
            <Text style={styles.thGroupLabel}>ÁREAS O ASIGNATURAS</Text>
          </View>
          <View style={[styles.colNum, { width: "7%" }]}>
            <Text style={styles.thGroupLabel}>ASIST.</Text>
          </View>
          <View style={[styles.colNum, { width: "28%" }]}>
            <Text style={styles.thGroupLabel}>MOMENTOS PEDAGÓGICOS</Text>
          </View>
          <View style={[styles.colNum, { width: "7%" }]}>
            <Text style={styles.thGroupLabel}>DEFINIT.</Text>
          </View>
          <View style={styles.colObs}>
            <Text style={styles.thGroupLabel}>OBSERVACIONES</Text>
          </View>
        </View>

        <View style={styles.tHeadColsRow}>
          <View style={styles.colSubject}>
            <Text style={styles.thText}>PLAN DE ESTUDIO MPPE</Text>
          </View>
          <View style={styles.colNum}>
            <Text style={styles.thText}>INAS.</Text>
          </View>
          <View style={styles.colNum}>
            <Text style={styles.thText}>MOM. 1</Text>
          </View>
          <View style={styles.colNum}>
            <Text style={styles.thText}>MOM. 2</Text>
          </View>
          <View style={styles.colNum}>
            <Text style={styles.thText}>MOM. 3</Text>
          </View>
          <View style={styles.colNum}>
            <Text style={styles.thText}>C.C.</Text>
          </View>
          <View style={styles.colNum}>
            <Text style={styles.thText}>DEF.</Text>
          </View>
          <View style={styles.colObs}>
            <Text style={styles.thText}>DETALLE / APRECIACIÓN</Text>
          </View>
        </View>

        {student.subjects.map((sub, idx) => {
          const isLast = idx === student.subjects.length - 1;
          return (
            <View
              key={`${student.studentUserId}-${sub.subjectCode}-${idx}`}
              style={isLast ? styles.tRowLast : styles.tRow}
            >
              <View style={styles.colSubject}>
                <Text style={styles.tdSubject}>{sub.subjectName}</Text>
              </View>
              <View style={styles.colNum}>
                <Text style={styles.tdVal}>
                  {sub.absences > 0 ? String(sub.absences) : "0"}
                </Text>
              </View>
              <View style={styles.colNum}>
                <Text style={styles.tdVal}>
                  {formatGradeCell(
                    sub.m1Numeric,
                    sub.m1Literal,
                    sub.gradingScale
                  )}
                </Text>
              </View>
              <View style={styles.colNum}>
                <Text style={styles.tdVal}>
                  {formatGradeCell(
                    sub.m2Numeric,
                    sub.m2Literal,
                    sub.gradingScale
                  )}
                </Text>
              </View>
              <View style={styles.colNum}>
                <Text style={styles.tdVal}>
                  {formatGradeCell(
                    sub.m3Numeric,
                    sub.m3Literal,
                    sub.gradingScale
                  )}
                </Text>
              </View>
              <View style={styles.colNum}>
                <Text style={styles.tdVal}>—</Text>
              </View>
              <View style={styles.colNum}>
                <Text style={styles.tdValBold}>
                  {formatGradeCell(
                    sub.defNumeric,
                    sub.defLiteral,
                    sub.gradingScale
                  )}
                </Text>
              </View>
              <View style={styles.colObs}>
                <Text style={styles.tdObs}>
                  {sub.observation ? sub.observation : "—"}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* Materias pendientes si posee */}
      {student.pendingSubjects.length > 0 ? (
        <View style={styles.pendingBox}>
          <Text style={styles.pendingTitle}>
            MATERIA(S) PENDIENTE(S) REGISTRADA(S) EN EL PERÍODO
          </Text>
          {student.pendingSubjects.map((p, idx) => (
            <Text key={`${p.subjectName}-${idx}`} style={styles.pendingText}>
              • {p.subjectName} · Momento {p.attemptNumber}: {p.finalNumeric}{" "}
              pts ({p.passed ? "Aprobada" : "En proceso"})
            </Text>
          ))}
        </View>
      ) : null}

      {/* Promedios, Posición y Firma */}
      <View style={styles.summaryBox}>
        <View style={styles.statsCol}>
          <View style={styles.statLine}>
            <Text style={styles.statLabel}>
              PROMEDIO DE CALIFICACIONES DEL ESTUDIANTE EN ESTE MOMENTO:
            </Text>
            <Text style={styles.statValue}>
              {student.studentAverage !== null
                ? student.studentAverage.toFixed(2)
                : "—"}
            </Text>
          </View>
          <View style={styles.statLine}>
            <Text style={styles.statLabel}>
              POSICIÓN DEL ESTUDIANTE CON RESPECTO A LA SECCIÓN:
            </Text>
            <Text style={styles.statValue}>
              {student.sectionRank !== null
                ? `${String(student.sectionRank).padStart(2, "0")} de ${String(payload.totalStudents).padStart(2, "0")}`
                : "—"}
            </Text>
          </View>
          <View style={styles.statLine}>
            <Text style={styles.statLabel}>
              PROMEDIO DE CALIFICACIONES DE LA SECCIÓN EN ESTE MOMENTO:
            </Text>
            <Text style={styles.statValue}>
              {payload.sectionAverage !== null
                ? payload.sectionAverage.toFixed(2)
                : "—"}
            </Text>
          </View>
          <Text style={[styles.tdObs, { marginTop: 4 }]}>
            Verificable en línea mediante código QR ({student.verificationCode}).
          </Text>
        </View>

        <View style={styles.sealSigCol}>
          <Text style={styles.sigLine}>
            Control de Estudios / Docente Guía · Sello del Plantel
          </Text>
        </View>
      </View>

      {/* Talón desprendible de entrega al representante */}
      <View style={styles.tearOffLine}>
        <View style={styles.slipHeader}>
          <Text style={styles.slipTitle}>
            PLANTEL: ESCUELA TÉCNICA COMERCIAL &ldquo;ANDRÉS BELLO&rdquo;
          </Text>
          <Text style={styles.slipTitle}>
            CÓD. PLANTEL: OD01340701 · AÑO ESCOLAR: {payload.schoolYearName}
          </Text>
        </View>
        <Text style={styles.slipBody}>
          Sr. Director: Prof. Wilmer Escobar. Participo a usted haber recibido el
          Boletín de Calificaciones ({payload.momentoName}) de mi
          representado(a), estudiante{" "}
          <Text style={styles.idBold}>{fullNameUpper}</Text>, C.I.{" "}
          <Text style={styles.idBold}>{cedulaFormatted}</Text>, Mención{" "}
          <Text style={styles.idBold}>{payload.mencionName}</Text>,{" "}
          {payload.gradeYear}.º Año Sección &ldquo;{payload.sectionLetter}
          &rdquo;.
        </Text>
        <View style={styles.slipFooter}>
          <Text style={styles.slipBody}>
            LUGAR Y FECHA: PUERTO ORDAZ, {issuedDate}
          </Text>
          <View style={styles.slipSigBox}>
            <Text style={styles.sigLine}>Firma del Representante</Text>
          </View>
        </View>
      </View>
    </Page>
  );
}

async function prepareAssetsForBoletines(
  boletines: BatchBoletinStudentItem[]
): Promise<{
  logoDataUrl: string | null;
  qrMap: Record<string, string>;
}> {
  const logoDataUrl = await loadLogoAsPngDataUrl();
  const origin = window.location.origin;

  const qrEntries = await Promise.all(
    boletines.map(async (b) => {
      const verifyUrl = `${origin}/verificar?code=${encodeURIComponent(b.verificationCode)}`;
      const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
        width: 180,
        margin: 1,
        color: { dark: "#090d16", light: "#ffffff" },
      });
      return [b.studentUserId, qrDataUrl] as const;
    })
  );

  const qrMap: Record<string, string> = {};
  for (const [id, url] of qrEntries) {
    qrMap[id] = url;
  }

  return { logoDataUrl, qrMap };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Genera y descarga 1 PDF multipágina imprimible con todos los boletines de la sección
 * (1 página oficial por estudiante con su código QR individual).
 */
export async function exportBatchBoletinesSinglePdf(
  payload: BatchBoletinesPayload
): Promise<void> {
  const { logoDataUrl, qrMap } = await prepareAssetsForBoletines(
    payload.boletines
  );

  const blob = await pdf(
    <Document
      title={`Boletines ${payload.gradeYear} ${payload.sectionLetter} - ${payload.momentoName}`}
      author='E.T.C. "Andrés Bello" — S.I.G.A.'
    >
      {payload.boletines.map((st) => (
        <BoletinSinglePage
          key={st.studentUserId}
          payload={payload}
          student={st}
          qrDataUrl={qrMap[st.studentUserId]!}
          logoDataUrl={logoDataUrl}
        />
      ))}
    </Document>
  ).toBlob();

  const safeMention = payload.mencionName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "");

  triggerDownload(
    blob,
    `SIGA-Boletines-${payload.gradeYear}${payload.sectionLetter}-${safeMention}-M${payload.momentoNumber}.pdf`
  );
}

/**
 * Genera un archivo `.zip` con un PDF individual por cada estudiante de la sección.
 */
export async function exportBatchBoletinesZip(
  payload: BatchBoletinesPayload,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const { logoDataUrl, qrMap } = await prepareAssetsForBoletines(
    payload.boletines
  );

  const entries: ZipFileEntry[] = [];
  const total = payload.boletines.length;

  for (let i = 0; i < total; i += 1) {
    const st = payload.boletines[i]!;
    onProgress?.(i + 1, total);

    const blob = await pdf(
      <Document
        title={`Boletín ${st.lastName} ${st.firstName}`}
        author='E.T.C. "Andrés Bello" — S.I.G.A.'
      >
        <BoletinSinglePage
          payload={payload}
          student={st}
          qrDataUrl={qrMap[st.studentUserId]!}
          logoDataUrl={logoDataUrl}
        />
      </Document>
    ).toBlob();

    const buffer = new Uint8Array(await blob.arrayBuffer());
    const safeLast = st.lastName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_");
    entries.push({
      filename: `Boletin-${st.cedula}-${safeLast}.pdf`,
      data: buffer,
    });
  }

  const zipBlob = buildZipBlob(entries);
  const safeMention = payload.mencionName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "");

  triggerDownload(
    zipBlob,
    `SIGA-Boletines-${payload.gradeYear}${payload.sectionLetter}-${safeMention}-M${payload.momentoNumber}.zip`
  );
}
