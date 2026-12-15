import type { Metadata } from "next";
import { renderMentionLabPage } from "@/components/aula-virtual/MentionLabPageShell";

export const metadata: Metadata = {
  title: 'Laboratorio de Turismo · Aula Virtual · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function TurismoLabPage() {
  return renderMentionLabPage("turismo");
}
