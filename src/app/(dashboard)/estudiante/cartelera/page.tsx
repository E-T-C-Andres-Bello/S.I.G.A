import type { Metadata } from "next";
import { SchoolBulletinView } from "@/components/shared/SchoolBulletinView";
import { getSchoolBulletinData } from "@/features/cartelera/announcements-data";
import { getAuthenticatedDashboardContext } from "@/lib/auth/dashboard-session";

// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export const metadata: Metadata = {
  title: 'La Cartelera Bellista · S.I.G.A. — E.T.C. "Andrés Bello"',
};

interface EstudianteCarteleraPageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function EstudianteCarteleraPage({
  searchParams,
}: EstudianteCarteleraPageProps) {
  const [profile, params] = await Promise.all([
    getAuthenticatedDashboardContext(),
    searchParams,
  ]);
  const initialData = await getSchoolBulletinData(profile, {
    includeEditorial: true,
    limit: 60,
  });

  const initialSection = params.tab === "leidos" ? "leidos" : "por_leer";

  return (
    <SchoolBulletinView
      profile={profile}
      initialData={initialData}
      initialSection={initialSection}
    />
  );
}
