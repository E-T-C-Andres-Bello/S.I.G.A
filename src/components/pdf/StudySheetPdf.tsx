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
import type {
  StudyFlashcardDeckItem,
  StudyFlashcardItem,
  StudyNoteItem,
} from "@/lib/validators/study-zone";

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 42,
    paddingHorizontal: 38,
    fontFamily: "Helvetica",
    fontSize: 10,
    color: "#0f172a",
    backgroundColor: "#ffffff",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1.5,
    borderBottomColor: "#1c47c4",
    paddingBottom: 10,
    marginBottom: 16,
    gap: 10,
  },
  logo: {
    width: 40,
    height: 40,
  },
  headerText: {
    flex: 1,
  },
  kicker: {
    fontSize: 8,
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  schoolTitle: {
    fontSize: 12,
    fontFamily: "Helvetica-Bold",
    color: "#0b1d59",
    marginTop: 1,
  },
  metaLine: {
    fontSize: 8.5,
    color: "#475569",
    marginTop: 2,
  },
  badge: {
    backgroundColor: "#e8eefb",
    color: "#1c47c4",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
  },
  docTitle: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: "#0f172a",
    marginBottom: 4,
  },
  docSubtitle: {
    fontSize: 9.5,
    color: "#475569",
    marginBottom: 14,
  },
  cornellGrid: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    minHeight: 420,
  },
  cuesCol: {
    width: "32%",
    borderRightWidth: 1,
    borderRightColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    padding: 12,
  },
  notesCol: {
    width: "68%",
    padding: 12,
  },
  sectionLabel: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    color: "#1c47c4",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  bodyText: {
    fontSize: 9.5,
    lineHeight: 1.5,
    color: "#1e293b",
  },
  summaryBox: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    backgroundColor: "#f1f5f9",
    padding: 12,
  },
  cardRow: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    marginBottom: 9,
    overflow: "hidden",
  },
  cardHeader: {
    backgroundColor: "#f8fafc",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  cardNum: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: "#1c47c4",
  },
  cardBody: {
    flexDirection: "row",
  },
  cardFront: {
    width: "44%",
    padding: 10,
    borderRightWidth: 1,
    borderRightColor: "#e2e8f0",
  },
  cardBack: {
    width: "56%",
    padding: 10,
  },
  hintText: {
    marginTop: 4,
    fontSize: 8,
    color: "#64748b",
  },
  footer: {
    position: "absolute",
    bottom: 18,
    left: 38,
    right: 38,
    borderTopWidth: 0.8,
    borderTopColor: "#e2e8f0",
    paddingTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: "#64748b",
  },
});

function triggerPdfDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeSlug(raw: string): string {
  return (
    raw
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "guia"
  );
}

export async function downloadCornellNotePdf(params: {
  note: StudyNoteItem;
  subjectName: string;
  studentName: string;
}): Promise<void> {
  const logoUrl = await loadLogoAsPngDataUrl();
  const dateLabel = new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const doc = (
    <Document title={`Apunte Cornell — ${params.note.title}`}>
      <Page size="LETTER" style={styles.page}>
        <View style={styles.header}>
          {logoUrl ? <PdfImage src={logoUrl} style={styles.logo} /> : null}
          <View style={styles.headerText}>
            <Text style={styles.kicker}>Zona de Estudio · S.I.G.A.</Text>
            <Text style={styles.schoolTitle}>
              E.T.C. &quot;Andrés Bello&quot; · Unare II, Puerto Ordaz
            </Text>
            <Text style={styles.metaLine}>
              Estudiante: {params.studentName} · Área: {params.subjectName}
            </Text>
          </View>
          <Text style={styles.badge}>MÉTODO CORNELL</Text>
        </View>

        <Text style={styles.docTitle}>{params.note.title}</Text>
        <Text style={styles.docSubtitle}>
          Hoja de repaso imprimible generada el {dateLabel}
        </Text>

        <View style={styles.cornellGrid}>
          <View style={styles.cuesCol}>
            <Text style={styles.sectionLabel}>Ideas clave y preguntas</Text>
            <Text style={styles.bodyText}>
              {params.note.cuesText.trim() ||
                "Espacio reservado para palabras clave, fórmulas o preguntas guía de repaso."}
            </Text>
          </View>
          <View style={styles.notesCol}>
            <Text style={styles.sectionLabel}>Apuntes principales</Text>
            <Text style={styles.bodyText}>
              {params.note.notesBody.trim() || "Sin apuntes registrados aún."}
            </Text>
          </View>
        </View>

        <View style={styles.summaryBox} wrap={false}>
          <Text style={styles.sectionLabel}>Resumen de cierre</Text>
          <Text style={styles.bodyText}>
            {params.note.summaryText.trim() ||
              "Completa este resumen con tus propias palabras al finalizar tu sesión de estudio."}
          </Text>
        </View>

        <View style={styles.footer} fixed>
          <Text>S.I.G.A. · Zona de Estudio Offline</Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `Página ${pageNumber} de ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );

  const blob = await pdf(doc).toBlob();
  triggerPdfDownload(blob, `SIGA_Apunte_Cornell_${safeSlug(params.note.title)}.pdf`);
}

export async function downloadFlashcardsDeckPdf(params: {
  deck: StudyFlashcardDeckItem;
  cards: StudyFlashcardItem[];
  subjectName: string;
  studentName: string;
}): Promise<void> {
  const logoUrl = await loadLogoAsPngDataUrl();
  const dateLabel = new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const doc = (
    <Document title={`Guía de Repaso — ${params.deck.title}`}>
      <Page size="LETTER" style={styles.page}>
        <View style={styles.header} fixed>
          {logoUrl ? <PdfImage src={logoUrl} style={styles.logo} /> : null}
          <View style={styles.headerText}>
            <Text style={styles.kicker}>Zona de Estudio · S.I.G.A.</Text>
            <Text style={styles.schoolTitle}>
              E.T.C. &quot;Andrés Bello&quot; · Unare II, Puerto Ordaz
            </Text>
            <Text style={styles.metaLine}>
              Estudiante: {params.studentName} · Área: {params.subjectName}
            </Text>
          </View>
          <Text style={styles.badge}>{params.cards.length} TARJETAS</Text>
        </View>

        <Text style={styles.docTitle}>{params.deck.title}</Text>
        <Text style={styles.docSubtitle}>
          {params.deck.description
            ? `${params.deck.description} · `
            : ""}
          Hoja de estudio sin pantalla generada el {dateLabel}
        </Text>

        {params.cards.map((card, index) => (
          <View key={card.id} style={styles.cardRow} wrap={false}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardNum}>TARJETA #{index + 1}</Text>
              <Text style={styles.metaLine}>
                Dominio: {card.masteryLevel}/5
              </Text>
            </View>
            <View style={styles.cardBody}>
              <View style={styles.cardFront}>
                <Text style={styles.sectionLabel}>Pregunta / Concepto</Text>
                <Text style={styles.bodyText}>{card.frontText}</Text>
                {card.hintText.trim() ? (
                  <Text style={styles.hintText}>
                    Pista: {card.hintText.trim()}
                  </Text>
                ) : null}
              </View>
              <View style={styles.cardBack}>
                <Text style={styles.sectionLabel}>Respuesta</Text>
                <Text style={styles.bodyText}>{card.backText}</Text>
              </View>
            </View>
          </View>
        ))}

        <View style={styles.footer} fixed>
          <Text>S.I.G.A. · Zona de Estudio Offline (dobla la hoja por el centro para autoevaluarte)</Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `Página ${pageNumber} de ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );

  const blob = await pdf(doc).toBlob();
  triggerPdfDownload(
    blob,
    `SIGA_Flashcards_${safeSlug(params.deck.title)}.pdf`
  );
}
