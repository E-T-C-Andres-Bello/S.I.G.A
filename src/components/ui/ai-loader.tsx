import * as React from "react";
import { cn } from "cn";

export interface LoaderProps {
  size?: number;
  text?: string;
  subtitle?: string;
  className?: string;
}

/**
 * Pantalla de carga minimalista S.I.G.A. (estilo Luma Spin),
 * adaptada automáticamente a modo claro y modo oscuro.
 */
export const Component: React.FC<LoaderProps> = ({
  text = "S.I.G.A",
  className,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Cargando ${text}`}
      className={cn(
        "fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-background px-6 text-foreground select-none",
        className
      )}
    >
      <div aria-hidden="true" className="relative aspect-square w-[65px]">
        <span className="animate-siga-luma absolute rounded-[50px] shadow-[inset_0_0_0_3px] shadow-gray-800 dark:shadow-gray-100" />
        <span className="animate-siga-luma animate-siga-luma-delay absolute rounded-[50px] shadow-[inset_0_0_0_3px] shadow-gray-800 dark:shadow-gray-100" />
      </div>

      {text ? (
        <span className="text-sm font-semibold tracking-[0.26em] text-gray-800 dark:text-gray-100">
          {text}
        </span>
      ) : null}
    </div>
  );
};

export { Component as SigaGlobalLoader };
export default Component;
