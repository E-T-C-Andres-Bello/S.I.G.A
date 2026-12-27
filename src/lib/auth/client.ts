"use client";

import { createAuthClient } from "better-auth/react";
import { passkeyClient } from "@better-auth/passkey/client";
import { sanitizeInternalNextPath } from "@/lib/validators/auth";

function getClientBaseUrl(): string {
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
}

export const authClient = createAuthClient({
  baseURL: getClientBaseUrl(),
  basePath: "/api/auth",
  plugins: [passkeyClient()],
});

/**
 * Inicia el flujo OAuth institucional de Google Workspace (`@etcandresbello.org`).
 */
export async function startGoogleWorkspaceOAuth(
  returnPath = "/",
  nextPath?: string | null
): Promise<{ ok: true } | { ok: false; message: string }> {
  const safeReturn = sanitizeInternalNextPath(returnPath) ?? "/";
  const safeNext = sanitizeInternalNextPath(nextPath);
  const callbackParams = new URLSearchParams({ return_to: safeReturn });
  if (safeNext) {
    callbackParams.set("next", safeNext);
  }
  const callbackURL = `/api/auth/callback?${callbackParams.toString()}`;
  const errorCallbackURL = `${safeReturn}?auth_error=oauth_failed`;

  try {
    const result = await authClient.signIn.social({
      provider: "google",
      callbackURL,
      errorCallbackURL,
    });

    if (result?.error) {
      return {
        ok: false,
        message:
          result.error.message ||
          "No se pudo iniciar la autenticación con Google Workspace. Verifica la configuración OAuth.",
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "No se pudo conectar con Google Workspace en este momento.",
    };
  }
}

/**
 * Vincula una cuenta Google Workspace (`@etcandresbello.org`) a una sesión
 * provisional de estudiante (`provisional_cedula`) ya iniciada.
 */
export async function linkGoogleWorkspaceIdentity(
  returnPath = "/estudiante"
): Promise<{ ok: true } | { ok: false; message: string }> {
  const safeReturn = sanitizeInternalNextPath(returnPath) ?? "/estudiante";
  const callbackURL = `/api/auth/callback?link_mode=workspace&return_to=${encodeURIComponent(safeReturn)}`;
  const errorCallbackURL = `${safeReturn}?auth_error=oauth_failed`;

  try {
    const result = await authClient.linkSocial({
      provider: "google",
      callbackURL,
      errorCallbackURL,
    });

    if (result?.error) {
      return {
        ok: false,
        message:
          result.error.message ||
          "No se pudo iniciar la vinculación con Google Workspace.",
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "No se pudo conectar con Google Workspace en este momento.",
    };
  }
}

const USER_LOCAL_STORAGE_PREFIXES = [
  "siga-carnet-summary-",
  "siga_portfolio_coach_history_",
  "siga-bulletin-",
] as const;

const USER_INDEXED_DB_NAMES = [
  "siga_offline_queue_v1",
  "siga_bulletin_cache_v1",
  "siga_study_zone_v1",
] as const;

function clearLocalUserCachesOnSignOut(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (
        key &&
        USER_LOCAL_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignorar restricciones de almacenamiento en navegación privada
  }

  try {
    if ("indexedDB" in window) {
      for (const dbName of USER_INDEXED_DB_NAMES) {
        window.indexedDB.deleteDatabase(dbName);
      }
    }
  } catch {
    // Ignorar fallos de limpieza IndexedDB
  }

  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.controller?.postMessage({
        type: "SIGA_CLEAR_USER_CACHES",
      });
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          reg?.active?.postMessage({ type: "SIGA_CLEAR_USER_CACHES" });
        })
        .catch(() => {});
    }
    if ("caches" in window) {
      void window.caches.delete("siga-offline-pages-v1").catch(() => {});
    }
  } catch {
    // Ignorar restricciones de Cache Storage / Service Worker
  }
}

/**
 * Cierra la sesión institucional activa desde el navegador y limpia cachés locales
 * de usuario para proteger la privacidad en equipos compartidos de laboratorio.
 */
export async function signOutClientSession(): Promise<void> {
  clearLocalUserCachesOnSignOut();
  try {
    await authClient.signOut();
  } catch {
    // Continuar redirección aunque la red esté inestable
  }
}
