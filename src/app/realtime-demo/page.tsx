import Link from "next/link";
import { RealtimeDemoView } from "@/features/realtime-demo/RealtimeDemoView";

export const dynamic = "force-dynamic";

export default function RealtimeDemoPage() {
  const realtimeUrl = process.env.NEON_REALTIME_URL;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center gap-6 px-5 py-12">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            S.I.G.A.
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-foreground">
            Mensajes en vivo
          </h1>
        </div>
        <Link
          href="/"
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          Volver al inicio
        </Link>
      </div>

      {realtimeUrl ? (
        <RealtimeDemoView realtimeUrl={realtimeUrl} />
      ) : (
        <p role="alert" className="text-sm text-destructive">
          La actualización en vivo no está disponible en este momento.
        </p>
      )}
    </main>
  );
}
