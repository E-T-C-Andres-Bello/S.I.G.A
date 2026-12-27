"use client";

import * as React from "react";

/**
 * Registra el Service Worker de S.I.G.A. exclusivamente en compilación de producción
 * para habilitar apertura offline en frío sin interferir con `npm run dev`.
 */
export function PwaServiceWorkerRegister() {
  React.useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      typeof window === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    const register = () => {
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // Registro silencioso: no bloquear el uso normal si el navegador lo restringe
        });
    };

    if (document.readyState === "complete") {
      register();
      return;
    }

    window.addEventListener("load", register, { once: true });
    return () => {
      window.removeEventListener("load", register);
    };
  }, []);

  return null;
}
