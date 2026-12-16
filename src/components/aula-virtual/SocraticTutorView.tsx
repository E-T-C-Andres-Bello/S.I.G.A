"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  BrainCircuit,
  Code,
  PenTool,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  SocraticRobotMascot,
  type RobotMood,
} from "@/components/aula-virtual/SocraticRobotMascot";
import { Badge } from "@/components/ui/badge";
import type { AulaVirtualCourseCardItem } from "@/features/aula-virtual/aula-virtual-data";
import type { DashboardUserProfile } from "@/lib/auth/dashboard-session";
import { cn } from "@/lib/utils";

interface SocraticTutorViewProps {
  profile: DashboardUserProfile;
  courses: AulaVirtualCourseCardItem[];
}

interface TutorChatMessage {
  id: string;
  sender: "student" | "tutor";
  text: string;
  courseName?: string;
  timestamp: string;
  isNotice?: boolean;
}

type CommandCategoryId = "learn" | "code" | "write";
type StudyModeId = "step_by_step" | "examples" | "quiz";

const COMMAND_SUGGESTIONS: Record<
  CommandCategoryId,
  { title: string; items: string[] }
> = {
  learn: {
    title: "Sugerencias para comprender conceptos",
    items: [
      "Explícame paso a paso el tema principal de la guía actual con palabras sencillas.",
      "¿Cuál es la diferencia práctica entre los conceptos clave de esta unidad?",
      "Dame una pista para entender cómo se aplica esta fórmula o procedimiento.",
      "Resume las ideas fundamentales que debo dominar antes de la evaluación.",
      "Hazme 3 preguntas cortas para comprobar si comprendí bien el contenido.",
    ],
  },
  code: {
    title: "Sugerencias para práctica técnica",
    items: [
      "¿Cómo puedo verificar si mi razonamiento o consulta técnica tiene algún error lógico?",
      "Guíame con un ejemplo paralelo para resolver este tipo de ejercicio práctico.",
      "¿Qué pasos debo seguir primero antes de redactar o programar la solución?",
      "Explícame qué significa este error común sin darme la respuesta final.",
      "Dame un caso práctico sencillo para entrenar lo visto en clase.",
    ],
  },
  write: {
    title: "Sugerencias para esquemas y redacción",
    items: [
      "¿Cómo estructuro mejor la introducción y desarrollo de mi informe técnico?",
      "Ayúdame a organizar un mapa mental o esquema de estudio para este tema.",
      "¿Qué criterios debo revisar en mis conclusiones antes de entregar la tarea?",
      "Sugiere palabras clave o conectores académicos para explicar este proceso.",
      "¿Cómo puedo sintetizar esta guía en tarjetas de repaso cortas?",
    ],
  },
};

const STUDY_MODE_PREFIX: Record<StudyModeId, string> = {
  step_by_step: "[Enfoque: guía paso a paso] ",
  examples: "[Enfoque: explicar con analogías y ejemplos] ",
  quiz: "[Enfoque: autoevaluación con preguntas cortas] ",
};

const ROBOT_STATUS_COPY: Record<RobotMood, string> = {
  idle: "Listo para acompañarte con pistas socráticas",
  typing: "Leyendo tu consulta con atención...",
  thinking: "Analizando las guías de tu asignatura...",
  happy: "¡Excelente pregunta! Aquí tienes orientación",
  curious: "Ajustando el enfoque de estudio",
  guardrail: "Recuerda: te guío paso a paso, sin hacer la tarea por ti",
  petted: "¡Hola! Estoy activo y listo para estudiar contigo",
};

export function SocraticTutorView({
  profile,
  courses,
}: SocraticTutorViewProps) {
  const [selectedSubjectCode, setSelectedSubjectCode] = React.useState<string>(
    () => courses[0]?.subjectCode ?? ""
  );
  const [inputValue, setInputValue] = React.useState("");
  const [activeModes, setActiveModes] = React.useState<StudyModeId[]>([
    "step_by_step",
  ]);
  const [activeCategory, setActiveCategory] =
    React.useState<CommandCategoryId | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [messages, setMessages] = React.useState<TutorChatMessage[]>([]);
  const [robotMood, setRobotMood] = React.useState<RobotMood>("idle");

  const inputRef = React.useRef<HTMLTextAreaElement | null>(null);
  const submitLockRef = React.useRef(false);
  const moodTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);

  const selectedCourse =
    courses.find((c) => c.subjectCode === selectedSubjectCode) ??
    courses[0] ??
    null;

  const scheduleMoodReset = React.useCallback((delayMs = 2600) => {
    if (moodTimerRef.current) clearTimeout(moodTimerRef.current);
    moodTimerRef.current = setTimeout(() => {
      setRobotMood("idle");
    }, delayMs);
  }, []);

  React.useEffect(() => {
    return () => {
      if (moodTimerRef.current) clearTimeout(moodTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length]);

  const handlePetRobot = React.useCallback(() => {
    if (loading) return;
    setRobotMood("petted");
    scheduleMoodReset(2000);
  }, [loading, scheduleMoodReset]);

  const toggleStudyMode = (mode: StudyModeId) => {
    setActiveModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]
    );
    if (!loading) {
      setRobotMood("curious");
      scheduleMoodReset(1600);
    }
  };

  const handleSelectSuggestion = (text: string) => {
    setInputValue(text);
    setActiveCategory(null);
    setRobotMood("happy");
    scheduleMoodReset(1800);
    inputRef.current?.focus();
  };

  const handleSendMessage = async () => {
    const cleanQ = inputValue.trim();
    if (cleanQ.length < 4 || loading || submitLockRef.current) {
      if (cleanQ.length > 0 && cleanQ.length < 4) {
        toast.info("Escribe una consulta un poco más específica.");
      }
      return;
    }

    submitLockRef.current = true;
    const timestamp = new Date().toLocaleTimeString("es-VE", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const userMsg: TutorChatMessage = {
      id: crypto.randomUUID(),
      sender: "student",
      text: cleanQ,
      courseName: selectedCourse?.subjectName,
      timestamp,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputValue("");
    setActiveCategory(null);
    setLoading(true);
    setRobotMood("thinking");

    try {
      if (!selectedCourse?.virtualCourseId) {
        setRobotMood("guardrail");
        scheduleMoodReset(3500);
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            sender: "tutor",
            courseName: selectedCourse?.subjectName,
            isNotice: true,
            text: `Para ${selectedCourse?.subjectName ?? "esta asignatura"}, tu docente aún no ha publicado guías indexadas. Revisa los recursos del curso o consulta directamente con ${selectedCourse?.teacherName ?? "tu profesor"}.`,
            timestamp: new Date().toLocaleTimeString("es-VE", {
              hour: "2-digit",
              minute: "2-digit",
            }),
          },
        ]);
        return;
      }

      const modePrefix = activeModes
        .map((m) => STUDY_MODE_PREFIX[m])
        .join("");
      const enrichedQuestion = `${modePrefix}${cleanQ}`.slice(0, 1200);

      const res = await fetch("/api/ai/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          virtualCourseId: selectedCourse.virtualCourseId,
          question: enrichedQuestion,
        }),
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        code?: string;
        message?: string;
      };

      if (
        payload.code === "socratic_policy_block" ||
        payload.code === "no_indexed_guides" ||
        payload.code === "tutor_disabled"
      ) {
        setRobotMood("guardrail");
        scheduleMoodReset(3600);
      } else if (res.ok && payload.ok) {
        setRobotMood("happy");
        scheduleMoodReset(2600);
      } else {
        setRobotMood("curious");
        scheduleMoodReset(2800);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "tutor",
          courseName: selectedCourse.subjectName,
          isNotice: !res.ok || !payload.ok,
          text:
            payload.message ??
            "Consulta recibida. Revisa los fragmentos de la guía oficial del docente.",
          timestamp: new Date().toLocaleTimeString("es-VE", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      ]);
    } catch {
      setRobotMood("guardrail");
      scheduleMoodReset(2800);
      toast.error("No se pudo conectar con el Tutor Socrático en este momento.");
    } finally {
      setLoading(false);
      submitLockRef.current = false;
    }
  };

  const hasConversation = messages.length > 0;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-7.5rem)] max-w-4xl flex-col justify-center px-4 pt-20 pb-12 sm:px-6">
      <div className="rounded-[26px] bg-muted p-4 sm:p-6">
        <div className="flex flex-col items-center rounded-[22px] bg-card px-4 py-7 shadow-[var(--fy-shadow)] sm:px-8 sm:py-9">
          {/* Mascota Robot Interactiva + Saludo */}
          <div
            className={cn(
              "flex w-full flex-col items-center text-center transition-all duration-300",
              hasConversation ? "mb-5" : "mb-7"
            )}
          >
            <SocraticRobotMascot
              mood={robotMood}
              size={hasConversation ? "md" : "lg"}
              onPet={handlePetRobot}
            />

            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[var(--fy-soft)] px-3 py-0.5 text-[11px] font-medium text-[var(--fy-text)]">
              <Sparkles className="size-3" aria-hidden="true" />
              {ROBOT_STATUS_COPY[robotMood]}
            </span>

            {!hasConversation ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="mt-4 space-y-1.5"
              >
                <h1 className="text-2xl font-semibold tracking-[-0.03em] text-foreground sm:text-3xl">
                  ¿Qué exploramos hoy,{" "}
                  <span className="text-[var(--fy-700)] dark:text-[var(--fy-400)]">
                    {profile.firstName}
                  </span>
                  ?
                </h1>
                <p className="mx-auto max-w-lg text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Pregúntame sobre las guías de tus asignaturas o elige una
                  sugerencia debajo. Te guiaré paso a paso sin darte la tarea
                  hecha.
                </p>
              </motion.div>
            ) : null}
          </div>

          {/* Selector de asignatura del estudiante / docente */}
          {courses.length > 0 ? (
            <div className="mb-4 flex w-full max-w-3xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-muted/45 px-3.5 py-2.5">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <label
                  htmlFor="tutor-view-course-select"
                  className="text-[11px] font-semibold text-muted-foreground"
                >
                  Asignatura:
                </label>
                <select
                  id="tutor-view-course-select"
                  value={selectedSubjectCode}
                  onChange={(e) => {
                    setSelectedSubjectCode(e.target.value);
                    if (!loading) {
                      setRobotMood("curious");
                      scheduleMoodReset(1600);
                    }
                  }}
                  className="siga-focus h-8 max-w-full flex-1 rounded-xl border border-border bg-card px-2.5 text-xs font-medium text-foreground sm:max-w-xs"
                >
                  {courses.map((c) => (
                    <option key={c.subjectCode} value={c.subjectCode}>
                      {c.subjectName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                {selectedCourse ? (
                  <Link
                    href={`/aula-virtual/${encodeURIComponent(selectedCourse.subjectCode)}`}
                    className="siga-focus inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card px-3 text-[11px] font-semibold text-foreground transition-colors hover:bg-muted"
                  >
                    <span>Ver guías del curso</span>
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </Link>
                ) : null}
                {hasConversation ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setRobotMood("idle");
                    }}
                    className="siga-focus inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-border bg-card px-3 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
                  >
                    <RotateCcw className="size-3" aria-hidden="true" />
                    <span>Nueva consulta</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Historial de mensajes */}
          {hasConversation ? (
            <div className="mb-4 max-h-[340px] w-full max-w-3xl space-y-3 overflow-y-auto rounded-[18px] border border-border bg-muted/35 p-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1",
                    msg.sender === "student" ? "items-end" : "items-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[88%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed sm:text-sm",
                      msg.sender === "student"
                        ? "siga-primary"
                        : msg.isNotice
                          ? "border border-[var(--fy-amber)]/35 bg-[var(--fy-amber-bg)] text-foreground"
                          : "border border-border bg-card text-foreground shadow-2xs"
                    )}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>
                  </div>
                  <span className="px-1 text-[10px] text-muted-foreground">
                    {msg.sender === "student" ? "Tú" : "Tutor Socrático"}
                    {msg.courseName ? ` · ${msg.courseName}` : ""} ·{" "}
                    {msg.timestamp}
                  </span>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          ) : null}

          {/* Caja principal de consulta inspirada en la referencia */}
          <div className="w-full max-w-3xl overflow-hidden rounded-[20px] border border-border bg-card shadow-[var(--fy-shadow)]">
            <div className="p-4">
              <textarea
                ref={inputRef}
                rows={hasConversation ? 2 : 3}
                value={inputValue}
                onFocus={() => {
                  if (!loading) setRobotMood("typing");
                }}
                onBlur={() => {
                  if (!loading && !inputValue.trim()) setRobotMood("idle");
                }}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (!loading) {
                    setRobotMood(e.target.value.trim() ? "typing" : "idle");
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                placeholder="Pregúntame cualquier duda sobre tus guías o temas del curso..."
                className="w-full resize-none bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/35 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: "step_by_step",
                      label: "Paso a paso",
                      Icon: BookOpen,
                    },
                    {
                      id: "examples",
                      label: "Con ejemplos",
                      Icon: Sparkles,
                    },
                    {
                      id: "quiz",
                      label: "Autoevaluación",
                      Icon: BrainCircuit,
                    },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = activeModes.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleStudyMode(id)}
                      aria-pressed={active}
                      className={cn(
                        "siga-focus inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "bg-[var(--fy-soft)] font-semibold text-[var(--fy-text)]"
                          : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Icon className="size-3.5" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {selectedCourse ? (
                  <Badge
                    variant="outline"
                    className="hidden rounded-full bg-card font-mono text-[10px] sm:inline-flex"
                  >
                    {selectedCourse.subjectCode}
                  </Badge>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleSendMessage()}
                  disabled={loading || inputValue.trim().length < 4}
                  aria-label="Enviar consulta al Tutor Socrático"
                  className={cn(
                    "siga-focus flex size-9 items-center justify-center rounded-full transition-colors",
                    inputValue.trim().length >= 4 && !loading
                      ? "siga-primary cursor-pointer"
                      : "cursor-not-allowed bg-muted text-muted-foreground"
                  )}
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* 3 Categorías de comandos rápidas */}
          <div className="mt-4 grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3">
            {(
              [
                { id: "learn", label: "Comprender", Icon: BookOpen },
                { id: "code", label: "Practicar", Icon: Code },
                { id: "write", label: "Resumir y Redactar", Icon: PenTool },
              ] as const
            ).map(({ id, label, Icon }) => {
              const isActive = activeCategory === id;
              return (
                <motion.button
                  key={id}
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    setActiveCategory(isActive ? null : id);
                    if (!loading) {
                      setRobotMood("curious");
                      scheduleMoodReset(1800);
                    }
                  }}
                  className={cn(
                    "siga-focus flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[16px] border p-4 transition-colors",
                    isActive
                      ? "border-[var(--fy-text)]/40 bg-[var(--fy-soft)] text-[var(--fy-text)]"
                      : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  <span className="text-xs font-semibold">{label}</span>
                </motion.button>
              );
            })}
          </div>

          {/* Sugerencias desplegables */}
          <AnimatePresence>
            {activeCategory ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22 }}
                className="mt-3 w-full max-w-3xl overflow-hidden"
              >
                <div className="overflow-hidden rounded-[18px] border border-border bg-card shadow-xs">
                  <div className="border-b border-border bg-muted/40 px-4 py-2.5">
                    <h2 className="text-xs font-semibold text-foreground">
                      {COMMAND_SUGGESTIONS[activeCategory].title}
                    </h2>
                  </div>
                  <ul className="divide-y divide-border">
                    {COMMAND_SUGGESTIONS[activeCategory].items.map(
                      (suggestion, idx) => (
                        <li key={idx}>
                          <button
                            type="button"
                            onClick={() => handleSelectSuggestion(suggestion)}
                            className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left text-xs text-foreground transition-colors hover:bg-muted/50 sm:text-sm"
                          >
                            {activeCategory === "learn" ? (
                              <BookOpen
                                className="size-4 shrink-0 text-[var(--fy-text)]"
                                aria-hidden="true"
                              />
                            ) : activeCategory === "code" ? (
                              <Code
                                className="size-4 shrink-0 text-[var(--fy-text)]"
                                aria-hidden="true"
                              />
                            ) : (
                              <PenTool
                                className="size-4 shrink-0 text-[var(--fy-text)]"
                                aria-hidden="true"
                              />
                            )}
                            <span>{suggestion}</span>
                          </button>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
