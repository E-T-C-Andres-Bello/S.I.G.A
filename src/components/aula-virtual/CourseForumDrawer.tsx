"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  createForumPostAction,
  createForumTopicAction,
  deleteForumPostAction,
  deleteForumTopicAction,
  getForumTopicsAction,
  toggleEndorseForumPostAction,
  toggleLockForumTopicAction,
  togglePinForumTopicAction,
} from "@/features/aula-virtual/course-forums-actions";
import {
  FORUM_TYPE_LABELS,
  type CourseForumDto,
  type CourseForumTopicDto,
} from "@/features/aula-virtual/teacher-course-types";
import { cn } from "@/lib/utils";

interface CourseForumDrawerProps {
  forum: CourseForumDto;
  courseSlug: string;
  currentUserId: string;
  canEdit: boolean;
  onClose: () => void;
}

function formatDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(dt);
}

export function CourseForumDrawer({
  forum,
  courseSlug,
  currentUserId,
  canEdit,
  onClose,
}: CourseForumDrawerProps) {
  const router = useRouter();
  const lockRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [topics, setTopics] = useState<CourseForumTopicDto[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Nuevo tema
  const [showNewTopic, setShowNewTopic] = useState(false);
  const [topicTitle, setTopicTitle] = useState("");
  const [topicBody, setTopicBody] = useState("");
  const [topicPinned, setTopicPinned] = useState(false);

  // Respuesta
  const [replyBody, setReplyBody] = useState("");
  const [replyToPostId, setReplyToPostId] = useState<string | null>(null);

  const canCreateTopic =
    !forum.isLocked && (canEdit || forum.forumType !== "announcements");

  async function reloadTopics(keepTopicId?: string | null) {
    setLoading(true);
    const res = await getForumTopicsAction(forum.id);
    setLoading(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setTopics(res.data);
    if (keepTopicId !== undefined) {
      setSelectedTopicId(keepTopicId);
    }
  }

  useEffect(() => {
    let active = true;
    void getForumTopicsAction(forum.id).then((res) => {
      if (!active) return;
      setLoading(false);
      if (res.ok) {
        setTopics(res.data);
      } else {
        toast.error(res.error);
      }
    });
    return () => {
      active = false;
    };
  }, [forum.id]);

  async function runLocked<T>(key: string, fn: () => Promise<T>): Promise<T | null> {
    if (lockRef.current) return null;
    lockRef.current = true;
    setBusyKey(key);
    try {
      return await fn();
    } finally {
      lockRef.current = false;
      setBusyKey(null);
    }
  }

  const activeTopic = topics.find((t) => t.id === selectedTopicId) ?? null;

  async function handleCreateTopic(e: React.FormEvent) {
    e.preventDefault();
    await runLocked("new-topic", async () => {
      const res = await createForumTopicAction({
        forumId: forum.id,
        title: topicTitle,
        body: topicBody,
        isPinned: topicPinned,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setTopicTitle("");
      setTopicBody("");
      setTopicPinned(false);
      setShowNewTopic(false);
      toast.success(res.message ?? "Tema publicado.");
      await reloadTopics(res.data.id);
      router.refresh();
    });
  }

  async function handleReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTopic) return;
    await runLocked("reply", async () => {
      const res = await createForumPostAction({
        topicId: activeTopic.id,
        parentPostId: replyToPostId,
        body: replyBody,
        courseSlug,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setReplyBody("");
      setReplyToPostId(null);
      toast.success(res.message ?? "Respuesta publicada.");
      await reloadTopics(activeTopic.id);
      router.refresh();
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Foro: ${forum.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[24px] border border-border bg-card shadow-2xl">
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-3 border-b border-border bg-muted/50 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="rounded-full bg-[var(--fy-soft)] text-[10px] text-[var(--fy-text)]">
                {FORUM_TYPE_LABELS[forum.forumType]}
              </Badge>
              {forum.isLocked ? (
                <Badge variant="outline" className="rounded-full text-[10px]">
                  <Lock className="mr-1 size-3" aria-hidden="true" />
                  Cerrado
                </Badge>
              ) : null}
            </div>
            <h2 className="mt-1.5 text-lg font-semibold text-foreground">
              {forum.title}
            </h2>
            {forum.description ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {forum.description}
              </p>
            ) : null}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Cerrar foro"
            className="size-8 rounded-full p-0"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        {/* Contenido */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
              <Spinner />
              <span>Cargando hilos de conversación...</span>
            </div>
          ) : activeTopic ? (
            /* Vista de un hilo específico */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedTopicId(null)}
                  className="h-8 rounded-full px-3 text-xs font-semibold"
                >
                  <ArrowLeft className="mr-1.5 size-3.5" aria-hidden="true" />
                  Todos los temas
                </Button>

                {canEdit ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyKey !== null}
                      onClick={() =>
                        runLocked("pin", async () => {
                          const res = await togglePinForumTopicAction({
                            topicId: activeTopic.id,
                            value: !activeTopic.isPinned,
                            courseSlug,
                          });
                          if (res.ok) {
                            toast.success(res.message ?? "Actualizado.");
                            await reloadTopics(activeTopic.id);
                          } else {
                            toast.error(res.error);
                          }
                        })
                      }
                      className="h-7 rounded-full text-[11px]"
                    >
                      <Pin className="mr-1 size-3" aria-hidden="true" />
                      {activeTopic.isPinned ? "Desfijar" : "Fijar"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyKey !== null}
                      onClick={() =>
                        runLocked("lock", async () => {
                          const res = await toggleLockForumTopicAction({
                            topicId: activeTopic.id,
                            value: !activeTopic.isLocked,
                            courseSlug,
                          });
                          if (res.ok) {
                            toast.success(res.message ?? "Actualizado.");
                            await reloadTopics(activeTopic.id);
                          } else {
                            toast.error(res.error);
                          }
                        })
                      }
                      className="h-7 rounded-full text-[11px]"
                    >
                      {activeTopic.isLocked ? (
                        <>
                          <Unlock className="mr-1 size-3" aria-hidden="true" />
                          Reabrir
                        </>
                      ) : (
                        <>
                          <Lock className="mr-1 size-3" aria-hidden="true" />
                          Cerrar
                        </>
                      )}
                    </Button>
                  </div>
                ) : null}
              </div>

              <article className="rounded-[18px] border border-border bg-muted/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {activeTopic.authorName}
                    </span>
                    {activeTopic.authorIsTeacher ? (
                      <Badge className="rounded-full bg-[var(--fy-soft)] text-[10px] text-[var(--fy-text)]">
                        Docente
                      </Badge>
                    ) : null}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {formatDateTime(activeTopic.createdAt)}
                  </span>
                </div>
                <h3 className="mt-2 text-base font-semibold text-foreground">
                  {activeTopic.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed whitespace-pre-line text-foreground sm:text-sm">
                  {activeTopic.body}
                </p>
              </article>

              {/* Respuestas */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-muted-foreground">
                  Respuestas ({activeTopic.posts.length})
                </h4>

                {activeTopic.posts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                    Aún no hay respuestas en este tema.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeTopic.posts.map((post) => (
                      <div
                        key={post.id}
                        className={cn(
                          "rounded-[14px] border p-3.5",
                          post.isTeacherEndorsed
                            ? "border-emerald-500/40 bg-emerald-500/5"
                            : "border-border bg-muted/30",
                          post.parentPostId && "ml-5 sm:ml-8"
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-foreground">
                              {post.authorName}
                            </span>
                            {post.authorIsTeacher ? (
                              <Badge className="rounded-full bg-[var(--fy-soft)] text-[10px] text-[var(--fy-text)]">
                                Docente
                              </Badge>
                            ) : null}
                            {post.isTeacherEndorsed ? (
                              <Badge className="rounded-full bg-emerald-600 text-[10px] text-white">
                                <CheckCircle2
                                  className="mr-1 size-3"
                                  aria-hidden="true"
                                />
                                Orientación destacada
                              </Badge>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">
                              {formatDateTime(post.createdAt)}
                            </span>
                            {!activeTopic.isLocked && !forum.isLocked ? (
                              <button
                                type="button"
                                onClick={() => setReplyToPostId(post.id)}
                                className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium text-[var(--fy-text)] hover:bg-[var(--fy-soft)]"
                              >
                                Responder
                              </button>
                            ) : null}
                            {canEdit && forum.forumType === "qa" ? (
                              <button
                                type="button"
                                onClick={() =>
                                  runLocked(`end-${post.id}`, async () => {
                                    const res =
                                      await toggleEndorseForumPostAction({
                                        postId: post.id,
                                        endorsed: !post.isTeacherEndorsed,
                                        courseSlug,
                                      });
                                    if (res.ok) {
                                      toast.success(
                                        res.message ?? "Actualizado."
                                      );
                                      await reloadTopics(activeTopic.id);
                                    } else {
                                      toast.error(res.error);
                                    }
                                  })
                                }
                                className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                              >
                                {post.isTeacherEndorsed
                                  ? "Quitar destaque"
                                  : "Destacar"}
                              </button>
                            ) : null}
                            {canEdit || post.authorUserId === currentUserId ? (
                              <button
                                type="button"
                                aria-label="Eliminar respuesta"
                                onClick={() =>
                                  runLocked(`del-post-${post.id}`, async () => {
                                    const res = await deleteForumPostAction({
                                      id: post.id,
                                      courseSlug,
                                    });
                                    if (res.ok) {
                                      toast.success("Respuesta eliminada.");
                                      await reloadTopics(activeTopic.id);
                                    } else {
                                      toast.error(res.error);
                                    }
                                  })
                                }
                                className="cursor-pointer rounded-full p-1 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="size-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>

                        <p className="mt-2 text-xs leading-relaxed whitespace-pre-line text-foreground">
                          {post.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Formulario de respuesta */}
              {!activeTopic.isLocked && !forum.isLocked ? (
                <form
                  onSubmit={handleReply}
                  className="space-y-2.5 rounded-[16px] border border-border bg-muted/45 p-4"
                >
                  {replyToPostId ? (
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Respondiendo a una intervención del hilo</span>
                      <button
                        type="button"
                        onClick={() => setReplyToPostId(null)}
                        className="cursor-pointer font-semibold text-[var(--fy-text)]"
                      >
                        Cancelar cita
                      </button>
                    </div>
                  ) : null}
                  <Textarea
                    rows={3}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Escribe tu aporte o respuesta..."
                    required
                    minLength={2}
                    className="rounded-xl bg-card text-xs"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyKey === "reply" || replyBody.trim().length < 2}
                      className="siga-primary h-8 rounded-full border-0 px-4 text-xs font-semibold"
                    >
                      <Send className="mr-1.5 size-3.5" aria-hidden="true" />
                      Publicar respuesta
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="rounded-xl bg-muted p-3 text-center text-xs text-muted-foreground">
                  Este tema está cerrado y no admite nuevas respuestas.
                </p>
              )}
            </div>
          ) : (
            /* Lista de temas del foro */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {topics.length} {topics.length === 1 ? "tema publicado" : "temas publicados"}
                </p>

                {canCreateTopic ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setShowNewTopic((v) => !v)}
                    className="siga-primary h-8 rounded-full border-0 px-4 text-xs font-semibold"
                  >
                    <Plus className="mr-1.5 size-3.5" aria-hidden="true" />
                    {showNewTopic ? "Cerrar formulario" : "Añadir nuevo tema"}
                  </Button>
                ) : (
                  <Badge variant="outline" className="rounded-full text-[11px]">
                    Solo el docente publica avisos en esta cartelera
                  </Badge>
                )}
              </div>

              {showNewTopic && canCreateTopic ? (
                <form
                  onSubmit={handleCreateTopic}
                  className="space-y-3 rounded-[18px] border border-border bg-muted/45 p-4"
                >
                  <Input
                    value={topicTitle}
                    onChange={(e) => setTopicTitle(e.target.value)}
                    placeholder="Asunto del tema..."
                    required
                    minLength={3}
                    className="h-9 rounded-xl bg-card text-xs"
                  />
                  <Textarea
                    rows={4}
                    value={topicBody}
                    onChange={(e) => setTopicBody(e.target.value)}
                    placeholder="Mensaje o consulta detallada..."
                    required
                    minLength={4}
                    className="rounded-xl bg-card text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {canEdit ? (
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                        <input
                          type="checkbox"
                          checked={topicPinned}
                          onChange={(e) => setTopicPinned(e.target.checked)}
                        />
                        <span>Fijar tema al inicio del foro</span>
                      </label>
                    ) : (
                      <span />
                    )}
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyKey === "new-topic"}
                      className="siga-primary h-8 rounded-full border-0 px-4 text-xs font-semibold"
                    >
                      <Send className="mr-1.5 size-3.5" aria-hidden="true" />
                      Publicar tema
                    </Button>
                  </div>
                </form>
              ) : null}

              {topics.length === 0 ? (
                <div className="rounded-[18px] border border-dashed border-border bg-muted/30 py-12 text-center">
                  <MessageSquare
                    className="mx-auto size-7 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-sm font-semibold text-foreground">
                    Aún no hay temas en este espacio
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {canCreateTopic
                      ? "Inicia la primera conversación usando el botón Añadir nuevo tema."
                      : "Cuando tu docente publique un anuncio aparecerá aquí."}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border overflow-hidden rounded-[18px] border border-border bg-card">
                  {topics.map((t) => (
                    <div
                      key={t.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/35"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedTopicId(t.id)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          {t.isPinned ? (
                            <Badge className="rounded-full bg-[var(--fy-soft)] text-[10px] text-[var(--fy-text)]">
                              <Pin className="mr-1 size-2.5" aria-hidden="true" />
                              Fijado
                            </Badge>
                          ) : null}
                          {t.isLocked ? (
                            <Badge variant="outline" className="rounded-full text-[10px]">
                              Cerrado
                            </Badge>
                          ) : null}
                          <span className="truncate text-sm font-semibold text-foreground hover:text-[var(--fy-text)]">
                            {t.title}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Por <strong>{t.authorName}</strong>
                          {t.authorIsTeacher ? " (Docente)" : ""} ·{" "}
                          {formatDateTime(t.updatedAt)}
                        </p>
                      </button>

                      <div className="flex items-center gap-2">
                        <Badge
                          variant="secondary"
                          className="rounded-full text-[11px] tabular-nums"
                        >
                          {t.postsCount} {t.postsCount === 1 ? "respuesta" : "respuestas"}
                        </Badge>
                        {canEdit || t.authorUserId === currentUserId ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label="Eliminar tema"
                            onClick={() =>
                              runLocked(`del-t-${t.id}`, async () => {
                                const res = await deleteForumTopicAction({
                                  id: t.id,
                                  courseSlug,
                                });
                                if (res.ok) {
                                  toast.success("Tema eliminado.");
                                  await reloadTopics(null);
                                  router.refresh();
                                } else {
                                  toast.error(res.error);
                                }
                              })
                            }
                            className="h-7 rounded-full px-2 text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
