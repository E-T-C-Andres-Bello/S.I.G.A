"use client";

import {
  createRealtimeClient,
  type LiveQueryState,
  type SealedLiveQuery,
} from "@neon/realtime/client";
import { RealtimeProvider, useLiveQuery } from "@neon/realtime-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { RealtimeDemoMessageRow } from "./types";

async function fetchSealedQuery(): Promise<SealedLiveQuery<RealtimeDemoMessageRow>> {
  const response = await fetch("/api/realtime-demo/live", {
    method: "POST",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Sealed query request failed");
  }

  return (await response.json()) as SealedLiveQuery<RealtimeDemoMessageRow>;
}

export function RealtimeDemoView({ realtimeUrl }: { realtimeUrl: string }) {
  const [client] = useState(() =>
    createRealtimeClient({
      url: realtimeUrl,
      logLevel: process.env.NODE_ENV === "development" ? "warn" : "error",
    })
  );

  return (
    <RealtimeProvider client={client}>
      <LiveQueryPanel />
    </RealtimeProvider>
  );
}

function LiveQueryPanel() {
  const [sealedQuery, setSealedQuery] =
    useState<SealedLiveQuery<RealtimeDemoMessageRow> | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const requestSealedQuery = useCallback(() => fetchSealedQuery(), []);

  useEffect(() => {
    let cancelled = false;

    requestSealedQuery().then(
      (query) => {
        if (!cancelled) {
          setSealedQuery(query);
          setLoadFailed(false);
        }
      },
      () => {
        if (!cancelled) setLoadFailed(true);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [requestSealedQuery]);

  if (loadFailed) {
    return (
      <p role="alert" className="text-sm text-destructive">
        No se pudo abrir la actualización en vivo. Recarga la página para intentarlo de nuevo.
      </p>
    );
  }

  if (!sealedQuery) {
    return <p className="text-sm text-muted-foreground">Cargando…</p>;
  }

  return (
    <LiveMessages
      sealedQuery={sealedQuery}
      refreshQuery={requestSealedQuery}
    />
  );
}

function LiveMessages({
  sealedQuery,
  refreshQuery,
}: {
  sealedQuery: SealedLiveQuery<RealtimeDemoMessageRow>;
  refreshQuery: () => Promise<SealedLiveQuery<RealtimeDemoMessageRow>>;
}) {
  const { data, status, utils } = useLiveQuery(sealedQuery, {
    refreshQuery,
  });
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const sendingRef = useRef(false);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sendingRef.current) return;

    sendingRef.current = true;
    setIsSending(true);
    setSendError(null);

    try {
      const response = await fetch("/api/realtime-demo/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });

      if (!response.ok) {
        throw new Error("Message request failed");
      }

      const result = (await response.json()) as { txid?: string };
      setDraft("");

      if (result.txid) {
        try {
          await utils.awaitTxId(result.txid, 10_000);
        } catch {
          setSendError(
            "El mensaje se guardó; aparecerá cuando se restablezca la actualización en vivo."
          );
        }
      }
    } catch {
      setSendError("No se pudo enviar el mensaje. Inténtalo de nuevo.");
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  }

  const messages = data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mensajes en vivo</CardTitle>
        <CardDescription>{describeState(status)}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {status === "error" ? (
          <div role="alert" className="flex flex-col gap-3 text-sm text-destructive">
            <p>
              La actualización en vivo se detuvo. Recarga la página para suscribirte de nuevo.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => window.location.reload()}
            >
              Recargar
            </Button>
          </div>
        ) : (
          <>
            <form onSubmit={sendMessage} className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={500}
                placeholder="Escribe un mensaje"
                aria-label="Mensaje"
                disabled={isSending}
              />
              <Button type="submit" disabled={isSending || !draft.trim()}>
                {isSending ? "Enviando…" : "Enviar"}
              </Button>
            </form>

            {sendError ? (
              <p role="alert" className="text-sm text-destructive">
                {sendError}
              </p>
            ) : null}

            {data === undefined ? (
              <p className="text-sm text-muted-foreground">Cargando mensajes…</p>
            ) : messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aún no hay mensajes.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {messages.map((message) => (
                  <li
                    key={message.id}
                    className="flex flex-col gap-1 rounded-lg border border-border bg-background/60 px-3 py-2"
                  >
                    <p className="text-sm text-foreground">{message.body}</p>
                    <time
                      dateTime={message.created_at.toISOString()}
                      className="text-xs text-muted-foreground"
                    >
                      {message.created_at.toLocaleTimeString("es-VE", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function describeState(status: LiveQueryState["status"]): string {
  switch (status) {
    case "connecting":
      return "Conectando con las actualizaciones en vivo…";
    case "live":
      return "Las actualizaciones en vivo están activas.";
    case "stale":
      return "Actualizando; los mensajes pueden estar desactualizados.";
    case "error":
      return "Las actualizaciones en vivo se detuvieron.";
    case "closed":
      return "Las actualizaciones en vivo se cerraron.";
  }
}
