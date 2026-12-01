import { redirect } from "next/navigation";

interface EstudianteAsignaturasPageProps {
  searchParams: Promise<{
    vista?: string;
  }>;
}

/**
 * Redirección limpia hacia el módulo unificado "Resumen Académico" (`/estudiante/historial`)
 * preservando compatibilidad con enlaces previos (`?vista=mapa` y `?vista=historial`).
 */
export default async function EstudianteAsignaturasPage({
  searchParams,
}: EstudianteAsignaturasPageProps) {
  const params = await searchParams;

  if (params.vista === "mapa") {
    redirect("/estudiante/historial?tab=pensum");
  }
  if (params.vista === "historial") {
    redirect("/estudiante/historial?tab=historial");
  }

  redirect("/estudiante/historial");
}
