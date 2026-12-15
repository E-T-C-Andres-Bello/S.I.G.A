import type { Metadata } from "next";
import { renderMentionLabPage } from "@/components/aula-virtual/MentionLabPageShell";

export const metadata: Metadata = {
  title: 'Simulador de Aduanas · Aula Virtual · S.I.G.A. — E.T.C. "Andrés Bello"',
};

export default async function AduanasLabPage() {
  return renderMentionLabPage("aduanas");
}
