"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import type Lenis from "lenis";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCheck2,
  Globe,
  Loader2,
  Pause,
  Play,
  QrCode,
  Sparkles,
  WifiOff,
} from "lucide-react";
import {
  GoogleWorkspaceGlyph,
  SigaCredentialsFields,
  resolveAuthErrorMessage,
} from "@/components/auth/SigaCredentialsFields";
import { startGoogleWorkspaceOAuth } from "@/lib/auth/client";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { cn } from "cn";
import { LivingSkyCanvas } from "./LivingSkyCanvas";
import { SigaWrittenIntro, SigaWrittenLogo } from "./SigaWrittenLogo";
import { TimeOfDaySwitcher } from "./TimeOfDaySwitcher";
import { CiudadGuayanaFooter } from "./CiudadGuayanaFooter";
import {
  TIME_OF_DAY_CONFIG,
  TIME_OF_DAY_ORDER,
  type TimeOfDay,
} from "./time-of-day";
import {
  BENTO_CAPABILITIES,
  IMPACT_STATS,
  MENTION_SHOWCASE,
  PILLAR_CHAPTERS,
  ROLE_MODULES,
  SPONSORS,
  type BentoCapabilityItem,
  type ImpactStatItem,
  type PillarChapterItem,
} from "./siga-landing-data";

const SponsorWarpCarousel = dynamic(() =>
  import("./SponsorWarpCarousel").then((m) => m.SponsorWarpCarousel)
);

const TOD_STORAGE_KEY = "siga-landing-tod";
const EASE_AIR: [number, number, number, number] = [0.22, 1, 0.36, 1];

const STATUS_DOT: Record<"ok" | "accent" | "neutral", string> = {
  ok: "bg-emerald-400",
  accent: "bg-sky-400",
  neutral: "bg-slate-400",
};

function isValidTimeOfDay(raw: string | null): raw is TimeOfDay {
  return raw !== null && (TIME_OF_DAY_ORDER as string[]).includes(raw);
}

/* ---------- Conteo animado para métricas institucionales reales ---------- */
function AnimatedMetricNumber({
  target,
  prefix = "",
  suffix = "",
}: {
  target: number;
  prefix?: string;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.45 });
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    if (!inView) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let raf = 0;
    const duration = 950;
    const start = performance.now();

    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(target * eased));
      if (p < 1) raf = window.requestAnimationFrame(step);
    };

    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [inView, target]);

  const formatted = display.toLocaleString("es-VE");
  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/* ---------- Declaración monumental ligada al scroll sobre las nubes ---------- */
function MonumentalSkyStatement() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.88", "center 0.42"],
  });

  const line1Opacity = useTransform(scrollYProgress, [0, 0.38], [0.22, 1]);
  const line1Y = useTransform(scrollYProgress, [0, 0.38], [28, 0]);
  const line2Opacity = useTransform(scrollYProgress, [0.22, 0.66], [0.2, 1]);
  const line2Y = useTransform(scrollYProgress, [0.22, 0.66], [34, 0]);
  const line3Opacity = useTransform(scrollYProgress, [0.44, 0.94], [0.18, 1]);
  const line3Y = useTransform(scrollYProgress, [0.44, 0.94], [40, 0]);

  return (
    <section
      ref={sectionRef}
      aria-label="Manifiesto académico de S.I.G.A."
      className="relative mx-auto flex min-h-[46svh] w-full max-w-7xl flex-col items-center justify-center px-5 py-12 text-center sm:px-8 sm:py-16"
    >
      <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-1.5 text-[11px] font-medium tracking-[0.18em] text-white/95 uppercase backdrop-blur-md">
        <span className="size-1.5 rounded-full bg-[#fde047]" aria-hidden="true" />
        Un espacio claro para toda la escuela
      </p>

      <h2 className="font-compressed w-full text-[13.5vw] leading-[0.89] tracking-[0.025em] text-white drop-shadow-[0_14px_38px_rgba(2,6,23,0.22)] sm:text-[6.2rem] md:text-[7.8rem] lg:text-[9.4rem]">
        {prefersReducedMotion ? (
          <>
            <span className="block">QUE EL TALENTO</span>
            <span className="block">NO SE PIERDA</span>
            <span className="block">EN EL PAPELEO</span>
          </>
        ) : (
          <>
            <motion.span
              style={{ opacity: line1Opacity, y: line1Y }}
              className="siga-rm-static block"
            >
              QUE EL TALENTO
            </motion.span>
            <motion.span
              style={{ opacity: line2Opacity, y: line2Y }}
              className="siga-rm-static block"
            >
              NO SE PIERDA
            </motion.span>
            <motion.span
              style={{ opacity: line3Opacity, y: line3Y }}
              className="siga-rm-static block"
            >
              EN EL PAPELEO
            </motion.span>
          </>
        )}
      </h2>
    </section>
  );
}

/* ---------- Pista horizontal fijada de derecha a izquierda (REGISTRA → ACOMPAÑA → CERTIFICA) ---------- */
function HorizontalPillarSlide({
  chapter,
  index,
  total,
  progress,
}: {
  chapter: PillarChapterItem;
  index: number;
  total: number;
  progress: MotionValue<number>;
}) {
  const center = total > 1 ? index / (total - 1) : 0.5;
  const isFirst = index === 0;
  const isLast = index === total - 1;
  // WAAPI ScrollTimeline exige offsets dentro de [0, 1] y estrictamente crecientes
  const inputRange = isFirst
    ? [0, 0.48, 1]
    : isLast
      ? [0, 0.52, 1]
      : [Math.max(0, center - 0.48), center, Math.min(1, center + 0.48)];
  const opacityRange = isFirst
    ? [1, 0.24, 0.24]
    : isLast
      ? [0.24, 0.24, 1]
      : [0.24, 1, 0.24];
  const scaleRange = isFirst
    ? [1, 0.9, 0.9]
    : isLast
      ? [0.9, 0.9, 1]
      : [0.9, 1, 0.9];

  const opacity = useTransform(progress, inputRange, opacityRange);
  const scale = useTransform(progress, inputRange, scaleRange);

  return (
    <motion.div
      style={{ opacity, scale }}
      className="siga-rm-static flex w-1/3 shrink-0 flex-col items-center justify-center px-6 text-center sm:px-10"
    >
      <h3 className="font-compressed text-[16vw] leading-[0.88] tracking-[0.03em] text-white drop-shadow-[0_12px_32px_rgba(2,6,23,0.25)] sm:text-[7rem] md:text-[8.5rem]">
        {chapter.word}
      </h3>

      <p className="mt-4 max-w-md text-sm leading-relaxed font-medium text-white/92 drop-shadow-[0_2px_10px_rgba(2,6,23,0.28)] sm:text-base">
        {chapter.subtitle}
      </p>
    </motion.div>
  );
}

function HorizontalPillarTrack({
  chapters,
}: {
  chapters: PillarChapterItem[];
}) {
  const trackRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });

  const x = useTransform(scrollYProgress, [0, 1], ["0%", "-66.6667%"]);
  const barScaleX = useTransform(scrollYProgress, [0, 1], [0.33, 1]);

  if (prefersReducedMotion) {
    return (
      <section
        ref={trackRef}
        aria-label="Flujo académico en tres pasos"
        className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8"
      >
        <div className="grid gap-8 text-center md:grid-cols-3">
          {chapters.map((chapter) => (
            <div key={chapter.id} className="flex flex-col items-center">
              <h3 className="font-compressed text-6xl leading-[0.9] tracking-[0.03em] text-white drop-shadow-[0_12px_32px_rgba(2,6,23,0.25)]">
                {chapter.word}
              </h3>
              <p className="mt-3 max-w-xs text-sm leading-relaxed font-medium text-white/92">
                {chapter.subtitle}
              </p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      ref={trackRef}
      aria-label="Flujo académico en tres pasos"
      className="relative h-[215svh] w-full"
    >
      <div className="sticky top-0 flex h-[100svh] w-full flex-col items-center justify-center overflow-hidden">
        <motion.div
          style={{ x }}
          data-testid="horizontal-pillar-rail"
          className="flex w-[300%] items-center self-start will-change-transform"
        >
          {chapters.map((chapter, idx) => (
            <HorizontalPillarSlide
              key={chapter.id}
              chapter={chapter}
              index={idx}
              total={chapters.length}
              progress={scrollYProgress}
            />
          ))}
        </motion.div>

        <div
          aria-hidden="true"
          className="mt-8 h-[2px] w-28 overflow-hidden rounded-full bg-white/20"
        >
          <motion.div
            style={{ scaleX: barScaleX }}
            className="h-full origin-left rounded-full bg-white"
          />
        </div>
      </div>
    </section>
  );
}

/* ---------- Mini-visualización ligera dentro de cada tarjeta del Bento ---------- */
function BentoCardVisual({ type }: { type: BentoCapabilityItem["visualType"] }) {
  switch (type) {
    case "pdf":
      return (
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {[
            { title: "Boletín I", tag: "PDF Oficial" },
            { title: "Constancia", tag: "Firma QR" },
            { title: "Planilla", tag: "1 Clic" },
          ].map((doc) => (
            <div
              key={doc.title}
              className="rounded-xl border border-white/25 bg-white/15 p-3 text-left backdrop-blur-md transition-transform duration-300 group-hover:-translate-y-0.5"
            >
              <FileCheck2 className="mb-2 size-4 text-sky-200" aria-hidden="true" />
              <p className="text-xs font-semibold text-white">{doc.title}</p>
              <p className="mt-0.5 text-[10.5px] text-white/75">{doc.tag}</p>
            </div>
          ))}
        </div>
      );
    case "offline":
      return (
        <div className="mt-5 flex items-center justify-between rounded-xl border border-white/22 bg-[#071128]/35 px-3.5 py-3 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-400/20 text-emerald-200">
              <WifiOff className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold text-white">Guardado local activo</p>
              <p className="text-[11px] text-white/72">Sincroniza al volver la señal</p>
            </div>
          </div>
          <span className="size-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
        </div>
      );
    case "tutor":
      return (
        <div className="mt-5 space-y-2 rounded-xl border border-white/22 bg-[#071128]/32 p-3 text-left backdrop-blur-md">
          <div className="flex items-center gap-2 text-[11px] font-medium text-sky-200">
            <BookOpen className="size-3.5" aria-hidden="true" />
            <span>Basado en las guías de tu profesor</span>
          </div>
          <p className="text-xs leading-relaxed text-white/86">
            &ldquo;¿Qué paso sigue para calcular la valoración aduanera antes de
            aplicar el arancel?&rdquo;
          </p>
        </div>
      );
    case "pasantias":
      return (
        <div className="mt-5 rounded-xl border border-white/22 bg-[#071128]/32 p-3.5 backdrop-blur-md">
          <div className="flex items-center justify-between text-xs text-white/90">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Briefcase className="size-3.5 text-amber-300" aria-hidden="true" />
              Práctica profesional · 6.º Año
            </span>
            <span className="font-semibold tabular-nums text-amber-200">1.440 h</span>
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/15">
            <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-sky-300 via-amber-300 to-emerald-300" />
          </div>
          <div className="mt-2 flex items-center justify-between text-[10.5px] text-white/75">
            <span>Carta de postulación</span>
            <span>Bitácora</span>
            <span>Evaluación empresa</span>
          </div>
        </div>
      );
    case "qr":
      return (
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/22 bg-white/14 p-3 backdrop-blur-md">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#071128] shadow-sm">
            <QrCode className="size-5" aria-hidden="true" />
          </span>
          <div className="text-left">
            <p className="text-xs font-semibold text-white">Documento auténtico</p>
            <p className="text-[11px] text-white/78">
              Escaneo inmediato para universidades y empresas
            </p>
          </div>
        </div>
      );
    case "portal":
      return (
        <div className="mt-5 flex items-center justify-between rounded-xl border border-white/22 bg-white/14 px-3.5 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <Image
              src="/images/institucion/logotipo.webp"
              alt='Escudo de la E.T.C. "Andrés Bello"'
              width={28}
              height={28}
              className="size-7 rounded-full bg-white object-contain p-0.5"
            />
            <div className="text-left">
              <p className="text-xs font-semibold text-white">etcandresbello.org</p>
              <p className="text-[10.5px] text-white/75">Historia, espacios y carreras</p>
            </div>
          </div>
          <Globe className="size-4 text-sky-200" aria-hidden="true" />
        </div>
      );
  }
}

/* ---------- Banda editorial de métricas (estilo cinético Air) ---------- */
function ImpactStatCard({
  stat,
  idx,
}: {
  stat: ImpactStatItem;
  idx: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.35 }}
      transition={{ duration: 0.65, delay: idx * 0.1, ease: EASE_AIR }}
      whileHover={{ y: -4 }}
      className="flex flex-col items-start gap-2.5"
    >
      <div
        className="w-full rounded-2xl px-6 py-5 shadow-[0_22px_50px_-20px_rgba(2,6,23,0.45)] sm:px-7 sm:py-6"
        style={{ backgroundColor: stat.bgColor, color: stat.textColor }}
      >
        <p className="font-compressed text-[3.3rem] leading-[0.9] tracking-[0.02em] sm:text-[4.1rem]">
          <AnimatedMetricNumber
            target={stat.value}
            prefix={stat.prefix}
            suffix={stat.suffix}
          />
        </p>
        <p className="mt-1.5 text-[11px] font-semibold tracking-[0.14em] uppercase opacity-90">
          {stat.label}
        </p>
      </div>
      <span
        className="inline-block rounded-lg px-3 py-1.5 text-xs font-medium shadow-sm"
        style={{ backgroundColor: stat.badgeBg, color: stat.badgeText }}
      >
        {stat.caption}
      </span>
    </motion.div>
  );
}

export function SigaBaselineLanding({
  initialNextPath = null,
}: {
  initialNextPath?: string | null;
}) {
  const [scrolledHeader, setScrolledHeader] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("dia");
  const [activeRoleIdx, setActiveRoleIdx] = useState(0);
  const [activeMentionIdx, setActiveMentionIdx] = useState(0);
  const [isAutoPlayPaused, setIsAutoPlayPaused] = useState(false);
  const [pillMorphing, setPillMorphing] = useState(false);
  const [pillMetrics, setPillMetrics] = useState<{ left: number; width: number }>({
    left: 6,
    width: 118,
  });
  const [activeSponsorIdx, setActiveSponsorIdx] = useState(0);
  const [carouselMounted, setCarouselMounted] = useState(false);
  const [heroCredsOpen, setHeroCredsOpen] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const [heroAuthError, setHeroAuthError] = useState<string | null>(null);
  const [introActive, setIntroActive] = useState(true);
  const [introFinished, setIntroFinished] = useState(false);
  const [headerBrandDocked, setHeaderBrandDocked] = useState(false);
  const [skipIntroDelays, setSkipIntroDelays] = useState(false);

  const lenisRef = useRef<Lenis | null>(null);
  const headerBrandRef = useRef<HTMLAnchorElement | null>(null);
  const tabButtonsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const stage3DRef = useRef<HTMLDivElement>(null);
  const carouselSlotRef = useRef<HTMLDivElement>(null);
  const googleLockRef = useRef(false);
  const heroIdentifierRef = useRef<HTMLInputElement | null>(null);
  const lastDaytimeTodRef = useRef<TimeOfDay>("dia");
  const syncingThemeRef = useRef(false);

  const activeRole = ROLE_MODULES[activeRoleIdx] ?? ROLE_MODULES[0];
  const activeMention =
    MENTION_SHOWCASE[activeMentionIdx] ?? MENTION_SHOWCASE[0];
  const activeSponsor = SPONSORS[activeSponsorIdx] ?? SPONSORS[0];
  const todConfig = TIME_OF_DAY_CONFIG[timeOfDay];

  /* Cambio coordinado de momento del día + clase .dark de <html> */
  const handleTimeOfDayChange = useCallback((next: TimeOfDay) => {
    setTimeOfDay(next);
    if (next !== "noche") {
      lastDaytimeTodRef.current = next;
    }

    syncingThemeRef.current = true;
    const isNight = next === "noche";
    document.documentElement.classList.toggle("dark", isNight);
    try {
      window.localStorage.setItem(TOD_STORAGE_KEY, next);
      window.localStorage.setItem("siga-theme", isNight ? "dark" : "light");
    } catch {
      // Ignorar si localStorage está restringido
    }
    window.setTimeout(() => {
      syncingThemeRef.current = false;
    }, 0);
  }, []);

  /* Inicializar ambiente del cielo respetando tema guardado y selector lateral */
  useEffect(() => {
    const syncInitial = () => {
      const rootDark = document.documentElement.classList.contains("dark");
      let savedTod: string | null = null;
      try {
        savedTod = window.localStorage.getItem(TOD_STORAGE_KEY);
      } catch {
        savedTod = null;
      }

      if (rootDark) {
        if (isValidTimeOfDay(savedTod) && savedTod !== "noche") {
          lastDaytimeTodRef.current = savedTod;
        }
        setTimeOfDay("noche");
      } else if (isValidTimeOfDay(savedTod) && savedTod !== "noche") {
        lastDaytimeTodRef.current = savedTod;
        setTimeOfDay(savedTod);
      } else {
        setTimeOfDay("dia");
      }
    };

    syncInitial();

    const observer = new MutationObserver(() => {
      if (syncingThemeRef.current) return;
      const rootDark = document.documentElement.classList.contains("dark");
      setTimeOfDay((prev) => {
        let nextTod: TimeOfDay;
        if (rootDark) {
          if (prev !== "noche") lastDaytimeTodRef.current = prev;
          nextTod = "noche";
        } else {
          nextTod = prev === "noche" ? lastDaytimeTodRef.current : prev;
        }
        try {
          window.localStorage.setItem(TOD_STORAGE_KEY, nextTod);
        } catch {
          // Ignorar si localStorage está restringido
        }
        return nextTod;
      });
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  /* Montar el carrusel 3D WebGL al acercarse al viewport para no competir con la hidratación del Hero */
  useEffect(() => {
    const slot = carouselSlotRef.current;
    if (!slot) return;
    if (typeof IntersectionObserver === "undefined") {
      const id = window.setTimeout(() => setCarouselMounted(true), 0);
      return () => window.clearTimeout(id);
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setCarouselMounted(true);
          io.disconnect();
        }
      },
      { rootMargin: "650px 0px" }
    );
    io.observe(slot);
    return () => io.disconnect();
  }, []);

  /* Si la página abre desplazada, con ancla, con auth_error o con movimiento reducido, mostrar todo sin espera */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shouldSkip =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      window.scrollY > 40 ||
      Boolean(window.location.hash) ||
      params.has("auth_error");

    if (!shouldSkip) return;
    const timer = window.setTimeout(() => {
      setSkipIntroDelays(true);
      setHeaderBrandDocked(true);
      setIntroActive(false);
      setIntroFinished(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const handleHeaderDock = useCallback(() => {
    setHeaderBrandDocked(true);
  }, []);

  const handleIntroComplete = useCallback((early = false) => {
    setHeaderBrandDocked(true);
    setIntroActive(false);
    setIntroFinished(true);
    if (early) {
      setSkipIntroDelays(true);
    }
  }, []);

  /* Detectar desplazamiento para vidrio sutil en el encabezado */
  useEffect(() => {
    const onScroll = () => {
      setScrolledHeader(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleDirectGoogleLogin = useCallback(async () => {
    if (googleLockRef.current) return;
    googleLockRef.current = true;
    setHeroAuthError(null);
    setGooglePending(true);

    const result = await startGoogleWorkspaceOAuth("/", initialNextPath);
    if (!result.ok) {
      setHeroAuthError(result.message);
      setGooglePending(false);
      googleLockRef.current = false;
      if (lenisRef.current) {
        lenisRef.current.scrollTo(0);
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  }, [initialNextPath]);

  const toggleHeroCreds = useCallback(() => {
    setHeroCredsOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          heroIdentifierRef.current?.focus({ preventScroll: true });
        }, 200);
      }
      return next;
    });
  }, []);

  const openHeroCredsFromSection = useCallback(() => {
    setHeroCredsOpen(true);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    window.setTimeout(() => {
      heroIdentifierRef.current?.focus({ preventScroll: true });
    }, 360);
  }, []);

  /* Si Google OAuth devolvió error (ej. dominio externo), mostrar aviso en el Hero */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("auth_error");
    if (!code) return;

    const msg = resolveAuthErrorMessage(code);
    params.delete("auth_error");
    const nextSearch = params.toString();
    const cleanedUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", cleanedUrl);

    if (!msg) return;
    const timer = window.setTimeout(() => {
      setHeroAuthError(msg);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  /* Permitir cerrar los campos desplegados con Esc */
  useEffect(() => {
    if (!heroCredsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setHeroCredsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [heroCredsOpen]);

  /* Inicializar desplazamiento suave (Lenis) en diferido tras el primer pintado */
  useEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion) {
      return;
    }

    let cancelled = false;
    let lenisInstance: Lenis | null = null;
    let lenisRafId = 0;
    let idleTimerId = 0;

    const startLenis = async () => {
      try {
        const { default: LenisCtor } = await import("lenis");
        if (cancelled) return;
        const lenis = new LenisCtor({ smoothWheel: true });
        lenisInstance = lenis;
        lenisRef.current = lenis;

        const raf = (time: number) => {
          if (cancelled || document.visibilityState !== "visible") {
            lenisRafId = 0;
            return;
          }
          lenis.raf(time);
          lenisRafId = window.requestAnimationFrame(raf);
        };

        const onVis = () => {
          if (
            document.visibilityState === "visible" &&
            !cancelled &&
            lenisRafId === 0
          ) {
            lenisRafId = window.requestAnimationFrame(raf);
          }
        };

        document.addEventListener("visibilitychange", onVis);
        lenisRafId = window.requestAnimationFrame(raf);

        return () => {
          document.removeEventListener("visibilitychange", onVis);
        };
      } catch {
        return undefined;
      }
    };

    let removeVisListener: (() => void) | undefined;
    if (typeof window.requestIdleCallback === "function") {
      idleTimerId = window.requestIdleCallback(
        () => {
          void startLenis().then((cleanup) => {
            removeVisListener = cleanup;
          });
        },
        { timeout: 600 }
      );
    } else {
      idleTimerId = window.setTimeout(() => {
        void startLenis().then((cleanup) => {
          removeVisListener = cleanup;
        });
      }, 180);
    }

    return () => {
      cancelled = true;
      if (typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleTimerId);
      } else {
        window.clearTimeout(idleTimerId);
      }
      removeVisListener?.();
      window.cancelAnimationFrame(lenisRafId);
      lenisInstance?.destroy();
      lenisRef.current = null;
    };
  }, []);

  /* Medir posición exacta de la píldora activa del TabBar de roles */
  const updatePillGeometry = useCallback((idx: number) => {
    const btn = tabButtonsRef.current[idx];
    if (!btn) return;
    setPillMetrics({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
    });
  }, []);

  useEffect(() => {
    updatePillGeometry(activeRoleIdx);
    const onResize = () => updatePillGeometry(activeRoleIdx);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [activeRoleIdx, updatePillGeometry]);

  const selectRole = useCallback((idx: number) => {
    setPillMorphing(true);
    setActiveRoleIdx(idx);
    window.setTimeout(() => setPillMorphing(false), 260);
  }, []);

  /* Auto-avance de 5 segundos entre roles */
  useEffect(() => {
    if (isAutoPlayPaused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let timer: number | null = null;
    const schedule = () => {
      if (timer !== null) window.clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      timer = window.setTimeout(() => {
        selectRole((activeRoleIdx + 1) % ROLE_MODULES.length);
      }, 5000);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        schedule();
      } else if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeRoleIdx, isAutoPlayPaused, selectRole]);

  /* Inclinación 3D del escenario flotante del Hero */
  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const el = stage3DRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
    const ry = (nx * 6.5).toFixed(2);
    const rx = (-ny * 5.2).toFixed(2);
    el.style.setProperty("--rx", `${rx}deg`);
    el.style.setProperty("--ry", `${ry}deg`);
  };

  const handleStageMouseLeave = () => {
    const el = stage3DRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  const handleAnchorClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      if (!href.startsWith("#")) return;
      e.preventDefault();
      const target = document.querySelector(href);
      if (target && lenisRef.current) {
        lenisRef.current.scrollTo(target as HTMLElement, { offset: -72 });
      } else if (target) {
        target.scrollIntoView({ behavior: "smooth" });
      }
    },
    []
  );

  const handleBackToTop = useCallback(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-clip text-white">
        {/* Cielo vivo persistente con nubes volumétricas y 4 momentos del día */}
        <LivingSkyCanvas timeOfDay={timeOfDay} />

        {/* Apertura escrita: dibuja "SIGA / E.T.C. Andrés Bello" en grande y se acopla idéntico al header */}
        {introActive && !skipIntroDelays ? (
          <SigaWrittenIntro
            headerTargetRef={headerBrandRef}
            onHeaderDock={handleHeaderDock}
            onComplete={handleIntroComplete}
          />
        ) : null}

        {/* Selector lateral derecho (Amanecer · Día · Tarde · Noche) */}
        <TimeOfDaySwitcher
          value={timeOfDay}
          onChange={handleTimeOfDayChange}
        />

        {/* ==================== ENCABEZADO MINIMALISTA FLOTANTE ==================== */}
        <header
          className={cn(
            "fixed inset-x-0 top-0 z-30 transition-all duration-300",
            scrolledHeader
              ? "border-b border-white/18 bg-[#061128]/58 py-3 shadow-[0_12px_32px_-16px_rgba(2,6,23,0.55)] backdrop-blur-xl"
              : "bg-transparent py-5 sm:py-6"
          )}
        >
          <div className="mx-auto grid w-full max-w-7xl grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 px-4 sm:px-8">
            <div aria-hidden="true" />

            {/* Marca central única: el mismo logo escrito SIGA / E.T.C. Andrés Bello */}
            <div className="flex items-center justify-center">
              <Link
                ref={headerBrandRef}
                href="/"
                aria-label='S.I.G.A. — E.T.C. "Andrés Bello"'
                className={cn(
                  "inline-flex items-center justify-center rounded-md text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white",
                  skipIntroDelays
                    ? "opacity-100"
                    : headerBrandDocked
                      ? "siga-header-brand-dock"
                      : "siga-header-brand-await"
                )}
              >
                <SigaWrittenLogo className="w-[132px] text-white sm:w-[150px]" />
                <span className="sr-only">S.I.G.A. — E.T.C. Andrés Bello</span>
              </Link>
            </div>

            {/* Derecha: únicamente selector de tema Claro/Oscuro (sin botón extra de entrada) */}
            <div className="flex shrink-0 items-center justify-end">
              <ThemeToggle className="size-8.5 shrink-0 border-white/25 bg-white/12 text-white backdrop-blur-md hover:bg-white/22 focus-visible:outline-white" />
            </div>
          </div>
        </header>

        <main className="relative z-10">
          {/* ==================== SECCIÓN 1: HERO ATMOSFÉRICO + ACCESO DIRECTO + ESCENARIO 3D ==================== */}
          <section
            aria-labelledby="hero-title"
            className="relative mx-auto flex min-h-[100svh] w-full max-w-6xl flex-col items-center px-4 pt-20 pb-10 sm:px-8 sm:pt-24 sm:pb-14"
          >
            {/* Titular principal sincronizado con la llegada del logo escrito al header */}
            <h1
              id="hero-title"
              className="font-hero max-w-4xl text-center text-[7.6vw] leading-[1.09] font-medium tracking-[-0.015em] text-white drop-shadow-[0_10px_30px_rgba(2,6,23,0.22)] sm:text-[3.1rem] md:text-[3.75rem]"
            >
              <span className="clip-line-wrap block">
                <span
                  className="siga-hero-clip-in block"
                  style={{
                    animationDelay: skipIntroDelays ? "0ms" : "2020ms",
                  }}
                >
                  El corazón académico del
                </span>
              </span>
              <span className="clip-line-wrap block">
                <span
                  className="siga-hero-clip-in block"
                  style={{
                    animationDelay: skipIntroDelays ? "60ms" : "2140ms",
                  }}
                >
                  Andrés Bello,{" "}
                  <em className="font-cursive font-normal text-white/95">
                    ahora
                  </em>{" "}
                  digital
                </span>
              </span>
            </h1>

            <p
              className="siga-hero-fade-in mt-4 max-w-xl text-center text-sm leading-relaxed text-white/92 drop-shadow-[0_2px_10px_rgba(2,6,23,0.28)] sm:text-[15.5px]"
              style={{ animationDelay: skipIntroDelays ? "100ms" : "2250ms" }}
            >
              Notas, aulas virtuales, pasantías de 6.º año y constancias
              verificables reunidas en una sola plataforma para la E.T.C.
              &ldquo;Andrés Bello&rdquo; en Ciudad Guayana.
            </p>

            {/* Acceso minimalista directo debajo del titular (sin modales ni auto-registro) */}
            <div
              className="siga-hero-fade-in mt-7 flex w-full max-w-[21rem] flex-col items-center"
              style={{ animationDelay: skipIntroDelays ? "140ms" : "2340ms" }}
            >
              {heroAuthError ? (
                <div
                  role="alert"
                  aria-live="polite"
                  className="mb-3.5 flex w-full items-start gap-2 rounded-xl border border-red-300/45 bg-red-950/75 px-3 py-2 text-left text-xs leading-relaxed text-red-100 backdrop-blur-md"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0 text-red-300"
                    aria-hidden="true"
                  />
                  <span>{heroAuthError}</span>
                </div>
              ) : null}

              <button
                type="button"
                onClick={handleDirectGoogleLogin}
                disabled={googlePending}
                className="air-btn-primary inline-flex h-11.5 cursor-pointer items-center justify-center rounded-full bg-white px-6.5 text-[14px] font-medium text-[#020617] shadow-[0_16px_38px_-12px_rgba(2,6,23,0.58)] transition-all hover:bg-white/95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:pointer-events-none disabled:opacity-60"
              >
                <span className="!gap-2.5 whitespace-nowrap">
                  {googlePending ? (
                    <Loader2
                      className="size-4 animate-spin text-[#1c47c4]"
                      aria-hidden="true"
                    />
                  ) : (
                    <GoogleWorkspaceGlyph />
                  )}
                  <span>Ingresar con Google</span>
                </span>
              </button>

              <button
                type="button"
                onClick={toggleHeroCreds}
                aria-expanded={heroCredsOpen}
                aria-controls="siga-hero-creds-panel"
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium tracking-[0.01em] text-white/95 drop-shadow-[0_2px_8px_rgba(2,6,23,0.5)] transition-colors hover:bg-[#071128]/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                <span>Usar correo y contraseña</span>
                <ChevronDown
                  className={cn(
                    "size-3.5 transition-transform duration-300",
                    heroCredsOpen && "rotate-180"
                  )}
                  aria-hidden="true"
                />
              </button>

              {/* Despliegue limpio in-place con únicamente correo/cédula y contraseña */}
              <div
                id="siga-hero-creds-panel"
                data-state={heroCredsOpen ? "open" : "closed"}
                aria-hidden={!heroCredsOpen}
                inert={!heroCredsOpen ? true : undefined}
                className="siga-creds-fold w-full"
              >
                <div className="siga-creds-fold-inner">
                  <div className="siga-creds-fold-content pt-3.5">
                    <div className="siga-sheen-card relative overflow-hidden rounded-2xl border border-white/25 bg-[#06112d]/82 p-5 text-left shadow-[0_24px_60px_-16px_rgba(2,6,23,0.75)] backdrop-blur-xl">
                      <SigaCredentialsFields
                        identifierInputRef={heroIdentifierRef}
                        onErrorMessage={setHeroAuthError}
                        disabled={googlePending}
                        nextPath={initialNextPath}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Escenario 3D Flotante sobre el cielo (formación desde el centro como en 00:04.5 -> 00:05.0) */}
            <div
              id="funciones"
              onMouseEnter={() => setIsAutoPlayPaused(true)}
              onMouseLeave={() => setIsAutoPlayPaused(false)}
              className="mt-8 w-full max-w-5xl sm:mt-10"
            >
              <div
                onMouseMove={handleStageMouseMove}
                onMouseLeave={handleStageMouseLeave}
                style={{
                  animationDelay: skipIntroDelays ? "180ms" : "2380ms",
                }}
                className="siga-stage-center-form air-3d-perspective relative"
              >
                <div ref={stage3DRef} className="air-3d-card relative">
                  {/* Marco flotante del entorno S.I.G.A. */}
                  <div className="overflow-hidden rounded-[26px] border border-white/40 bg-[#f8fafc]/95 text-[#0f172a] shadow-[0_38px_90px_-24px_rgba(2,6,23,0.52)] backdrop-blur-xl dark:border-white/18 dark:bg-[#0b1326]/92 dark:text-slate-100">
                    {/* Barra superior tipo aplicación */}
                    <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/80 px-4 py-3 sm:px-6 dark:border-white/10 dark:bg-[#0f1a33]/85">
                      <div className="flex items-center gap-2">
                        <span className="size-2.5 rounded-full bg-rose-400/85" />
                        <span className="size-2.5 rounded-full bg-amber-400/85" />
                        <span className="size-2.5 rounded-full bg-emerald-400/85" />
                        <span className="ml-2 hidden text-xs font-medium text-slate-500 sm:inline dark:text-slate-400">
                          S.I.G.A. · E.T.C. &ldquo;Andrés Bello&rdquo;
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1c47c4]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#1c47c4] dark:bg-sky-400/15 dark:text-sky-300">
                          <Sparkles className="size-3" aria-hidden="true" />
                          <span>{activeRole.label}</span>
                        </span>
                        <span className="text-[11px] font-medium tabular-nums text-slate-400">
                          0{activeRoleIdx + 1} / 0{ROLE_MODULES.length}
                        </span>
                      </div>
                    </div>

                    {/* Cuerpo interactivo con barra lateral de roles + panel activo */}
                    <div className="grid lg:grid-cols-12">
                      {/* Mini sidebar interactiva en escritorio */}
                      <div className="hidden border-r border-slate-200/80 bg-slate-50/80 p-4 lg:col-span-3 lg:flex lg:flex-col lg:justify-between dark:border-white/10 dark:bg-[#091124]/80">
                        <div className="space-y-1">
                          <p className="px-2.5 pb-2 text-[10.5px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                            Perfiles del plantel
                          </p>
                          {ROLE_MODULES.map((role, idx) => {
                            const selected = idx === activeRoleIdx;
                            return (
                              <button
                                key={role.id}
                                type="button"
                                onClick={() => selectRole(idx)}
                                className={cn(
                                  "flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition-all",
                                  selected
                                    ? "bg-[#1c47c4] text-white shadow-sm dark:bg-sky-500 dark:text-[#020617]"
                                    : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white"
                                )}
                              >
                                <span>{role.label}</span>
                                <ChevronRight
                                  className={cn(
                                    "size-3.5 transition-transform",
                                    selected ? "translate-x-0.5 opacity-100" : "opacity-35"
                                  )}
                                  aria-hidden="true"
                                />
                              </button>
                            );
                          })}
                        </div>

                        <div className="rounded-xl border border-slate-200/90 bg-white p-3 text-left dark:border-white/10 dark:bg-[#0f1a33]">
                          <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                            Código DEA
                          </p>
                          <p className="mt-0.5 text-xs font-semibold tracking-[0.06em] text-slate-900 dark:text-white">
                            OD01340701
                          </p>
                          <p className="mt-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                            Unare II · Puerto Ordaz
                          </p>
                        </div>
                      </div>

                      {/* Contenido principal del perfil con transición de velo y profundidad estilo Air */}
                      <div className="p-5 sm:p-8 lg:col-span-9">
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={activeRole.id}
                            initial={{
                              opacity: 0,
                              y: 14,
                              scale: 0.975,
                              filter: "blur(6px)",
                            }}
                            animate={{
                              opacity: 1,
                              y: 0,
                              scale: 1,
                              filter: "blur(0px)",
                            }}
                            exit={{
                              opacity: 0,
                              y: -10,
                              scale: 0.985,
                              filter: "blur(5px)",
                            }}
                            transition={{ duration: 0.4, ease: EASE_AIR }}
                            className="grid items-stretch gap-6 md:grid-cols-12"
                          >
                            <div className="flex flex-col justify-between gap-4 text-left md:col-span-7">
                              <div>
                                <span className="inline-flex rounded-full bg-slate-900/6 px-3 py-1 text-[11px] font-medium text-[#1c47c4] dark:bg-white/10 dark:text-sky-300">
                                  {activeRole.eyebrow}
                                </span>
                                <h2 className="mt-3 font-hero text-xl leading-snug font-semibold tracking-[-0.015em] text-slate-900 sm:text-2xl dark:text-white">
                                  {activeRole.title}
                                </h2>
                                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                                  {activeRole.summary}
                                </p>
                              </div>

                              <ul className="space-y-2.5 pt-1">
                                {activeRole.features.map((feat) => (
                                  <li
                                    key={feat}
                                    className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700 sm:text-[13px] dark:text-slate-200"
                                  >
                                    <CheckCircle2
                                      className="mt-0.5 size-4 shrink-0 text-[#1c47c4] dark:text-sky-400"
                                      aria-hidden="true"
                                    />
                                    <span>{feat}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {/* Tarjeta derecha flotante con indicadores de ejemplo del flujo */}
                            <div className="air-3d-layer-front flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-sm sm:p-5 md:col-span-5 dark:border-white/12 dark:bg-[#0f1a33]">
                              <div className="border-b border-slate-200/80 pb-3.5 text-left dark:border-white/10">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {activeRole.previewTitle}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                  {activeRole.previewSubtitle}
                                </p>
                              </div>

                              <div className="my-4 space-y-2.5">
                                {activeRole.previewItems.map((item, itemIdx) => (
                                  <div
                                    key={item.label}
                                    style={{
                                      animationDelay:
                                        introFinished || skipIntroDelays
                                          ? `${itemIdx * 45}ms`
                                          : `${2440 + itemIdx * 70}ms`,
                                    }}
                                    className="siga-stage-pill-cascade flex items-center justify-between gap-2 rounded-xl border border-slate-200/75 bg-slate-50/85 px-3 py-2 text-left dark:border-white/8 dark:bg-[#091124]/80"
                                  >
                                    <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
                                      {item.label}
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 text-right text-[11.5px] font-semibold text-slate-900 dark:text-white">
                                      <span
                                        className={cn(
                                          "size-1.5 rounded-full",
                                          STATUS_DOT[item.status ?? "neutral"]
                                        )}
                                        aria-hidden="true"
                                      />
                                      {item.value}
                                    </span>
                                  </div>
                                ))}
                              </div>

                              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                <span>Vista interactiva</span>
                                <button
                                  type="button"
                                  onClick={handleDirectGoogleLogin}
                                  disabled={googlePending}
                                  className="cursor-pointer font-semibold text-[#1c47c4] hover:underline disabled:opacity-60 dark:text-sky-300"
                                >
                                  Ingresar →
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Barra flotante de roles debajo del escenario 3D (con progreso de 5s) */}
              <div
                style={{
                  animationDelay: skipIntroDelays ? "240ms" : "2620ms",
                }}
                className="siga-hero-fade-in mt-5 flex flex-wrap items-center justify-center gap-3"
              >
                <div
                  role="tablist"
                  aria-label="Roles de S.I.G.A."
                  className="relative inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/30 bg-[#071128]/35 p-1.5 shadow-lg backdrop-blur-xl"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 bottom-1.5 left-0 overflow-hidden rounded-full bg-white shadow-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      transform: `translate3d(${pillMetrics.left}px, 0, 0) scale(${
                        pillMorphing ? "1.06, 0.92" : "1, 1"
                      })`,
                      width: `${pillMetrics.width}px`,
                    }}
                  >
                    <span
                      key={`${activeRole.id}-${isAutoPlayPaused ? "paused" : "play"}`}
                      className={cn(
                        "air-tab-progress-bar absolute inset-x-0 bottom-0 h-[2.5px] bg-[#1c47c4]",
                        isAutoPlayPaused && "air-tab-progress-paused"
                      )}
                    />
                  </div>

                  {ROLE_MODULES.map((role, idx) => {
                    const isActive = idx === activeRoleIdx;
                    return (
                      <button
                        key={role.id}
                        ref={(el) => {
                          tabButtonsRef.current[idx] = el;
                        }}
                        role="tab"
                        type="button"
                        aria-selected={isActive}
                        onClick={() => selectRole(idx)}
                        className={cn(
                          "relative z-10 shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:px-4 sm:py-2 sm:text-[13px]",
                          isActive
                            ? "text-[#071128]"
                            : "text-white/85 hover:text-white"
                        )}
                      >
                        {role.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setIsAutoPlayPaused((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-[#071128]/35 px-3.5 py-2 text-[11px] font-medium text-white/90 backdrop-blur-xl transition-colors hover:bg-[#071128]/52"
                >
                  {isAutoPlayPaused ? (
                    <>
                      <Play className="size-3 text-sky-300" aria-hidden="true" />
                      <span>Reanudar</span>
                    </>
                  ) : (
                    <>
                      <Pause className="size-3 text-sky-300" aria-hidden="true" />
                      <span>Auto (5s)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* ==================== SECCIÓN 2: MANIFIESTO MONUMENTAL SOBRE LAS NUBES ==================== */}
          <MonumentalSkyStatement />

          {/* ==================== SECCIÓN 3: GALERÍA VISUAL DE MENCIONES TÉCNICAS ==================== */}
          <section
            id="menciones"
            aria-labelledby="menciones-title"
            className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 sm:py-16"
          >
            <div className="flex flex-col items-center text-center">
              {/* Selector segmentado flotante de las 3 menciones reales */}
              <div
                role="tablist"
                aria-label="Menciones técnicas de la E.T.C. Andrés Bello"
                className="inline-flex items-center gap-1 rounded-full border border-white/28 bg-[#071128]/32 p-1.5 shadow-lg backdrop-blur-xl"
              >
                {MENTION_SHOWCASE.map((mention, idx) => {
                  const isActive = idx === activeMentionIdx;
                  return (
                    <button
                      key={mention.id}
                      role="tab"
                      type="button"
                      aria-selected={isActive}
                      onClick={() => setActiveMentionIdx(idx)}
                      className={cn(
                        "relative cursor-pointer rounded-full px-4 py-2 text-xs font-medium transition-colors sm:px-5 sm:text-sm",
                        isActive ? "text-[#071128]" : "text-white/85 hover:text-white"
                      )}
                    >
                      {isActive ? (
                        <motion.span
                          layoutId="siga-mention-pill"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 32,
                          }}
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full bg-white shadow-sm"
                        />
                      ) : null}
                      <span className="relative z-10">{mention.label}</span>
                    </button>
                  );
                })}
              </div>

              <h2
                id="menciones-title"
                className="mt-7 font-hero text-3xl leading-[1.12] font-medium tracking-[-0.015em] text-white drop-shadow-[0_6px_22px_rgba(2,6,23,0.2)] sm:text-4xl md:text-[2.85rem]"
              >
                Formación técnica que se{" "}
                <em className="font-cursive font-normal">vive en el plantel</em>
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/88 sm:text-base">
                Tres carreras de 1.º a 6.º año con aulas virtuales, laboratorios
                y prácticas profesionales conectadas a Ciudad Guayana.
              </p>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeMention.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.42, ease: EASE_AIR }}
                className="siga-sky-glass mt-7 rounded-[28px] p-4 sm:p-6"
              >
                <div className="mb-6 flex flex-col justify-between gap-4 border-b border-white/18 pb-6 md:flex-row md:items-end">
                  <div className="max-w-2xl text-left">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-white/90 uppercase">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: activeMention.badgeColor }}
                        aria-hidden="true"
                      />
                      {activeMention.space}
                    </span>
                    <h3 className="mt-2 font-hero text-2xl font-semibold text-white sm:text-3xl">
                      {activeMention.label} — {activeMention.tagline}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-white/86">
                      {activeMention.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 md:justify-end">
                    {activeMention.highlights.map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-white/22 bg-[#071128]/34 px-3 py-1 text-[11.5px] font-medium text-white/92 backdrop-blur-md"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Galería visual con fotografías reales del plantel */}
                <div className="grid gap-4 sm:grid-cols-3">
                  {activeMention.gallery.map((photo, pIdx) => (
                    <motion.figure
                      key={photo.src}
                      initial={{ opacity: 0, y: 16, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        duration: 0.45,
                        delay: pIdx * 0.08,
                        ease: EASE_AIR,
                      }}
                      className="group relative overflow-hidden rounded-2xl border border-white/25 bg-[#071128]/40 shadow-lg"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden">
                        <Image
                          src={photo.src}
                          alt={photo.alt}
                          fill
                          sizes="(max-width: 640px) 100vw, 33vw"
                          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040c1f]/75 via-transparent to-transparent" />
                      </div>
                      <figcaption className="absolute right-3 bottom-3 left-3 flex items-center justify-between text-xs font-medium text-white">
                        <span>{photo.caption}</span>
                        <span className="rounded-full bg-white/18 px-2 py-0.5 text-[10px] backdrop-blur-md">
                          {activeMention.label}
                        </span>
                      </figcaption>
                    </motion.figure>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
          </section>

          {/* ==================== SECCIÓN 4: BENTO TRASLÚCIDO SOBRE LAS NUBES ==================== */}
          <section
            id="pilares"
            aria-labelledby="bento-title"
            className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 sm:py-16"
          >
            <div className="mx-auto mb-8 max-w-2xl text-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-3.5 py-1 text-[11px] font-medium tracking-[0.16em] text-white/95 uppercase backdrop-blur-md">
                Diseñado para la realidad venezolana
              </span>
              <h2
                id="bento-title"
                className="mt-4 font-hero text-3xl leading-[1.12] font-medium tracking-[-0.015em] text-white drop-shadow-[0_6px_24px_rgba(2,6,23,0.2)] sm:text-4xl md:text-[2.85rem]"
              >
                S.I.G.A. libera el tiempo{" "}
                <em className="font-cursive font-normal">para enseñar</em>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/88 sm:text-base">
                Cada módulo sustituye procesos manuales y colas presenciales por
                herramientas rápidas, auditables y accesibles desde cualquier
                teléfono.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-12">
              {BENTO_CAPABILITIES.map((card, idx) => {
                const spanClass =
                  idx === 0
                    ? "md:col-span-7"
                    : idx === 1
                      ? "md:col-span-5"
                      : idx === 2
                        ? "md:col-span-5"
                        : idx === 3
                          ? "md:col-span-7"
                          : "md:col-span-6";

                const cardInner = (
                  <div className="flex h-full flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold tracking-[0.16em] text-sky-200 uppercase">
                          {card.index} · {card.eyebrow}
                        </span>
                        {card.href || card.actionLabel ? (
                          <span className="inline-flex size-8 items-center justify-center rounded-full border border-white/25 bg-white/12 text-white transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                            <ArrowUpRight className="size-4" aria-hidden="true" />
                          </span>
                        ) : null}
                      </div>

                      <h3 className="mt-3 font-hero text-xl leading-snug font-semibold text-white sm:text-2xl">
                        {card.title}
                      </h3>

                      <p className="mt-2.5 text-sm leading-relaxed text-white/84">
                        {card.description}
                      </p>
                    </div>

                    <div>
                      <BentoCardVisual type={card.visualType} />

                      <div className="mt-4 flex flex-wrap items-center gap-1.5">
                        {card.chips.map((chip) => (
                          <span
                            key={chip}
                            className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                );

                return (
                  <motion.div
                    key={card.id}
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      duration: 0.58,
                      delay: (idx % 2) * 0.08,
                      ease: EASE_AIR,
                    }}
                    className={spanClass}
                  >
                    {card.href ? (
                      card.external ? (
                        <a
                          href={card.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="siga-sky-glass group block h-full rounded-[24px] p-5 transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:p-6"
                        >
                          {cardInner}
                        </a>
                      ) : (
                        <Link
                          href={card.href}
                          className="siga-sky-glass group block h-full rounded-[24px] p-5 transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:p-6"
                        >
                          {cardInner}
                        </Link>
                      )
                    ) : card.actionLabel ? (
                      <button
                        type="button"
                        onClick={handleDirectGoogleLogin}
                        className="siga-sky-glass group block h-full w-full cursor-pointer rounded-[24px] p-5 text-left transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:p-6"
                      >
                        {cardInner}
                      </button>
                    ) : (
                      <div className="siga-sky-glass group h-full rounded-[24px] p-5 sm:p-6">
                        {cardInner}
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </section>

          {/* ==================== SECCIÓN 5: PISTA HORIZONTAL (REGISTRA → ACOMPAÑA → CERTIFICA) ==================== */}
          <HorizontalPillarTrack chapters={PILLAR_CHAPTERS} />

          {/* ==================== SECCIÓN 6: MÉTRICAS INSTITUCIONALES CINÉTICAS ==================== */}
          <section
            aria-label="Alcance institucional real"
            className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14"
          >
            <div className="grid gap-6 md:grid-cols-3">
              {IMPACT_STATS.map((stat, idx) => (
                <ImpactStatCard key={stat.id} stat={stat} idx={idx} />
              ))}
            </div>
          </section>

          {/* ==================== SECCIÓN 7: CARRUSEL 3D DE ALIADOS (CONSERVADO) ==================== */}
          <section
            id="aliados"
            aria-labelledby="aliados-title"
            className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 sm:py-16"
          >
            <div className="mb-7 flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-3.5 py-1 text-[11px] font-medium tracking-[0.16em] text-white/95 uppercase backdrop-blur-md">
                  Impulsado por
                </span>
                <h2
                  id="aliados-title"
                  className="mt-3.5 font-hero text-3xl leading-[1.12] font-medium tracking-[-0.015em] text-white drop-shadow-[0_6px_22px_rgba(2,6,23,0.2)] sm:text-4xl"
                >
                  Plataformas de clase mundial al servicio del liceo
                </h2>
              </div>

              <p className="max-w-sm text-sm leading-relaxed text-white/86">
                Herramientas de ingeniería, seguridad e infraestructura abierta
                que sostienen S.I.G.A. sin fines de lucro.
              </p>
            </div>

            {/* Escenario del carrusel 3D WebGL armonizado con el momento del día */}
            <div
              ref={carouselSlotRef}
              className="overflow-hidden rounded-[30px] border border-white/25 shadow-[0_34px_84px_-24px_rgba(2,6,23,0.62)] transition-colors duration-700"
              style={{ backgroundColor: todConfig.carouselBg, minHeight: 430 }}
            >
              {carouselMounted ? (
                <SponsorWarpCarousel
                  sponsors={SPONSORS}
                  index={activeSponsorIdx}
                  onIndexChange={setActiveSponsorIdx}
                  background={todConfig.carouselBg}
                  isDark={true}
                  className="w-full"
                  style={{ height: 430 }}
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-[430px] w-full items-center justify-center text-xs tracking-[0.14em] text-white/60 uppercase"
                >
                  Cargando plataformas aliadas...
                </div>
              )}
            </div>

            {/* Selector rápido de aliados + enlace externo */}
            <div className="mt-6 flex w-full flex-col items-center justify-between gap-4 sm:flex-row">
              <div
                role="group"
                aria-label="Seleccionar plataforma tecnológica"
                className="flex flex-wrap items-center justify-center gap-2 sm:justify-start"
              >
                {SPONSORS.map((item, idx) => {
                  const isCurrent = idx === activeSponsorIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isCurrent}
                      onClick={() => setActiveSponsorIdx(idx)}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium backdrop-blur-md transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                        isCurrent
                          ? "border-white/60 bg-white text-[#071128] shadow-sm"
                          : "border-white/25 bg-[#071128]/30 text-white/88 hover:border-white/45 hover:text-white"
                      )}
                    >
                      <span
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: item.accent }}
                        aria-hidden="true"
                      />
                      <span>{item.name}</span>
                    </button>
                  );
                })}
              </div>

              <a
                href={activeSponsor.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 bg-[#071128]/32 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-white hover:text-[#071128] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>Visitar {activeSponsor.name}</span>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </section>

          {/* ==================== SECCIÓN 8: TARJETA FINAL DE ACCESO ELEVADA ==================== */}
          <section
            id="siga-cta-acceso"
            aria-labelledby="cta-acceso-title"
            className="mx-auto w-full max-w-4xl px-5 pt-10 pb-12 text-center sm:px-8 sm:pt-14 sm:pb-16"
          >
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.65, ease: EASE_AIR }}
            >
              <h2
                id="cta-acceso-title"
                className="font-hero text-3xl leading-[1.12] font-medium tracking-[-0.015em] text-white drop-shadow-[0_6px_24px_rgba(2,6,23,0.22)] sm:text-5xl"
              >
                Dale un{" "}
                <em className="font-cursive font-normal">respiro</em> al día a
                día escolar.
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-white/88 sm:text-base">
                Estudiantes, representantes, docentes y coordinación acceden al
                instante desde el teléfono o la computadora.
              </p>

              <div className="mx-auto mt-6 max-w-2xl rounded-[28px] border border-white/45 bg-white/95 p-5 text-[#091229] shadow-[0_32px_80px_-24px_rgba(2,6,23,0.52)] backdrop-blur-xl sm:p-7 dark:border-white/18 dark:bg-[#0b1326]/92 dark:text-white">
                <div className="flex flex-col items-center gap-4">
                  <div className="flex items-center gap-2.5">
                    <Image
                      src="/images/institucion/logotipo.webp"
                      alt='Escudo de la E.T.C. "Andrés Bello"'
                      width={34}
                      height={34}
                      className="size-8.5 rounded-full bg-white object-contain p-0.5 shadow-sm"
                    />
                    <div className="text-left">
                      <p className="text-sm font-semibold">
                        Acceso Institucional S.I.G.A.
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Cuentas @etcandresbello.org o cédula registrada en el
                        plantel
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex w-full flex-col items-center justify-center gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleDirectGoogleLogin}
                      disabled={googlePending}
                      className="air-btn-primary inline-flex h-11.5 w-full cursor-pointer items-center justify-center rounded-full bg-[#1c47c4] px-6 text-sm font-medium text-white shadow-md transition-all hover:bg-[#173ba6] disabled:opacity-60 sm:w-auto"
                    >
                      <span className="!gap-2.5 whitespace-nowrap">
                        {googlePending ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <GoogleWorkspaceGlyph className="rounded-full bg-white p-0.5" />
                        )}
                        <span>Ingresar con Google</span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={openHeroCredsFromSection}
                      className="inline-flex h-11.5 w-full cursor-pointer items-center justify-center rounded-full border border-slate-300 bg-transparent px-6 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 sm:w-auto dark:border-white/20 dark:text-white dark:hover:bg-white/10"
                    >
                      Usar correo y contraseña ↑
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-200/80 pt-4 text-xs text-slate-600 dark:border-white/10 dark:text-slate-300">
                    <Link
                      href="/verificar"
                      className="inline-flex items-center gap-1.5 font-medium text-[#1c47c4] hover:underline dark:text-sky-300"
                    >
                      <QrCode className="size-3.5" aria-hidden="true" />
                      <span>Verificar constancia o documento</span>
                    </Link>
                    <a
                      href="https://www.etcandresbello.org"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium hover:underline"
                    >
                      <span>Portal oficial del liceo</span>
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>
          </section>
        </main>

        {/* ==================== FOOTER ILUSTRADO Y ANIMADO DE CIUDAD GUAYANA ==================== */}
        <CiudadGuayanaFooter
          timeOfDay={timeOfDay}
          onGoogleLogin={handleDirectGoogleLogin}
          onBackToTop={handleBackToTop}
          onAnchorNavigate={handleAnchorClick}
        />
      </div>
    </MotionConfig>
  );
}
