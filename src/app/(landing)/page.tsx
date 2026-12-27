import { SigaBaselineLanding } from "@/components/landing/SigaBaselineLanding";
import { sanitizeInternalNextPath } from "@/lib/validators/auth";

interface LandingPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const params = await searchParams;
  const initialNextPath = sanitizeInternalNextPath(params.next);
  return <SigaBaselineLanding initialNextPath={initialNextPath} />;
}
