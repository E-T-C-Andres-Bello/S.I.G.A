"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export interface SigaErrorScreenProps {
  statusCode?: string;
  title?: string;
  description?: string;
  digest?: string;
  onRetry?: () => void;
  homeHref?: string;
  homeLabel?: string;
}

/**
 * Pantalla de error institucional S.I.G.A. reutilizable para `error.tsx`,
 * `(dashboard)/error.tsx` y `not-found.tsx`.
 * No expone trazas internas ni detalles técnicos al navegador.
 */
export function SigaErrorScreen({
  statusCode = "Aviso del sistema",
  title = "No pudimos completar esta operación",
  description = "Se produjo una interrupción temporal al procesar tu solicitud. Tus datos académicos están resguardados; intenta recargar el módulo o vuelve al inicio.",
  digest,
  onRetry,
  homeHref = "/",
  homeLabel = "Ir al inicio",
}: SigaErrorScreenProps) {
  return (
    <div className="siga-app-shell flex min-h-screen w-full items-center justify-center px-5 py-12 text-foreground">
      <main
        role="alert"
        aria-live="assertive"
        className="siga-surface w-full max-w-md rounded-[22px] border p-7 text-center sm:p-8"
      >
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-muted p-1.5">
          <Image
            src="/images/institucion/logotipo.webp"
            alt='Escudo E.T.C. "Andrés Bello"'
            width={40}
            height={40}
            className="size-10 rounded-full object-contain"
          />
        </div>

        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--fy-soft)] px-3 py-1 text-[11px] font-semibold tracking-[0.06em] text-[var(--fy-text)] uppercase">
          <AlertTriangle className="size-3.5" aria-hidden="true" />
          <span>{statusCode}</span>
        </div>

        <h1 className="mt-4 text-xl leading-[1.25] font-semibold tracking-[-0.025em] text-balance text-foreground sm:text-2xl">
          {title}
        </h1>

        <p className="mt-3 text-xs leading-[1.65] text-muted-foreground sm:text-[14px]">
          {description}
        </p>

        {digest ? (
          <p className="mt-3 text-[11.5px] tabular-nums text-[var(--fy-faint)]">
            Código de referencia: {digest}
          </p>
        ) : null}

        <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="siga-primary siga-focus inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-sm font-medium sm:w-auto"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              <span>Reintentar</span>
            </button>
          ) : null}

          <Link
            href={homeHref}
            className="siga-ghost siga-focus inline-flex h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-medium sm:w-auto"
          >
            <Home className="size-4" aria-hidden="true" />
            <span>{homeLabel}</span>
          </Link>
        </div>

        <p className="mt-6 text-[11px] font-medium tracking-[0.08em] text-[var(--fy-faint)] uppercase">
          S.I.G.A. · E.T.C. &ldquo;Andrés Bello&rdquo;
        </p>
      </main>
    </div>
  );
}
