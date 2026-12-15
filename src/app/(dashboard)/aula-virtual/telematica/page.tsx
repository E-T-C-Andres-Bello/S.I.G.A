import type { Metadata } from "next";
import { renderMentionLabPage } from "@/components/aula-virtual/MentionLabPageShell";

export const metadata: Metadata = {
  title: 'Laboratorio de Telemática · Aula Virtual · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function TelematicaLabPage() {
  return renderMentionLabPage("telematica");
}
