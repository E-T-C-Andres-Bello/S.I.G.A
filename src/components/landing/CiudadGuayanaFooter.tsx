"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useInView, useReducedMotion } from "motion/react";
import { ArrowUp, ArrowUpRight, MapPin } from "lucide-react";
import { SigaWrittenLogo } from "./SigaWrittenLogo";
import {
  FOOTER_IMAGE_SCALE,
  TIME_OF_DAY_CONFIG,
  projectCoverBottomPoint,
  type TimeOfDay,
} from "./time-of-day";

export interface CiudadGuayanaFooterProps {
  timeOfDay: TimeOfDay;
  onGoogleLogin: () => void;
  onBackToTop: () => void;
  onAnchorNavigate: (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => void;
}

interface Bird {
  x: number;
  y: number;
  vx: number;
  size: number;
  wingPhase: number;
  wingSpeed: number;
  color: string;
}

interface FloatingMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  phase: number;
}

interface WaterShimmer {
  x: number;
  y: number;
  width: number;
  phase: number;
  speed: number;
}

/**
 * Footer ilustrado y animado de Ciudad Guayana (Parque La Llovizna, Araguaneyes,
 * Puente Orinoquia, confluencia Orinoco–Caroní y perfil de Puerto Ordaz)
 * que reacciona al selector de Amanecer, Día, Tarde y Noche.
 */
export function CiudadGuayanaFooter({
  timeOfDay,
  onGoogleLogin,
  onBackToTop,
  onAnchorNavigate,
}: CiudadGuayanaFooterProps) {
  const footerRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgLayerRef = useRef<HTMLDivElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const todRef = useRef<TimeOfDay>(timeOfDay);
  const redrawRef = useRef<() => void>(() => {});
  const reducedMotionRef = useRef(false);
  const targetParallaxRef = useRef({ x: 0, y: 0 });
  const currentParallaxRef = useRef({ x: 0, y: 0 });
  const footerLogoInView = useInView(wordmarkRef, { once: true, amount: 0.3 });
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    todRef.current = timeOfDay;
    redrawRef.current();
  }, [timeOfDay]);

  /* Capa viva sobre la ilustración de Ciudad Guayana: aves, agua, neblina, pétalos y luces */
  useEffect(() => {
    const container = footerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = mq.matches;
    reducedMotionRef.current = reducedMotion;

    let width = 1280;
    let height = 680;
    let dpr = 1;
    let inView = false;
    let visible = document.visibilityState === "visible";
    let rafId = 0;
    let disposed = false;

    const birds: Bird[] = [
      { x: 0.14, y: 0.24, vx: 0.015, size: 7.5, wingPhase: 0.2, wingSpeed: 5.2, color: "#1e3a8a" },
      { x: 0.21, y: 0.27, vx: 0.0135, size: 6.2, wingPhase: 1.7, wingSpeed: 5.7, color: "#b91c1c" },
      { x: 0.68, y: 0.19, vx: 0.0115, size: 5.5, wingPhase: 3.1, wingSpeed: 4.8, color: "#0369a1" },
      { x: 0.74, y: 0.22, vx: 0.0105, size: 4.8, wingPhase: 4.4, wingSpeed: 5.0, color: "#ca8a04" },
    ];

    const motes: FloatingMote[] = Array.from({ length: 24 }, (_, idx) => ({
      x: ((idx * 37) % 100) / 100,
      y: 0.36 + (((idx * 53) % 55) / 100),
      vx: 0.004 + (idx % 5) * 0.0014,
      vy: 0.002 + (idx % 3) * 0.0012,
      size: 2.2 + (idx % 4) * 1.1,
      rot: idx * 0.8,
      vRot: 0.8 + (idx % 3) * 0.5,
      phase: idx * 1.13,
    }));

    // Coordenadas calibradas en espacio de la ilustración (1344x756) sobre el río Caroní–Orinoco
    const shimmers: WaterShimmer[] = [
      { x: 0.49, y: 0.585, width: 22, phase: 0.1, speed: 1.2 },
      { x: 0.55, y: 0.595, width: 28, phase: 0.8, speed: 1.4 },
      { x: 0.62, y: 0.582, width: 24, phase: 1.5, speed: 1.1 },
      { x: 0.69, y: 0.598, width: 20, phase: 2.2, speed: 1.5 },
      { x: 0.51, y: 0.628, width: 32, phase: 2.9, speed: 1.3 },
      { x: 0.58, y: 0.635, width: 26, phase: 3.6, speed: 1.6 },
      { x: 0.65, y: 0.624, width: 22, phase: 4.1, speed: 1.2 },
      { x: 0.45, y: 0.675, width: 30, phase: 4.8, speed: 1.4 },
      { x: 0.54, y: 0.682, width: 34, phase: 5.3, speed: 1.1 },
      { x: 0.61, y: 0.668, width: 24, phase: 0.5, speed: 1.5 },
      { x: 0.49, y: 0.725, width: 28, phase: 1.2, speed: 1.3 },
      { x: 0.57, y: 0.738, width: 26, phase: 1.9, speed: 1.2 },
      { x: 0.44, y: 0.768, width: 32, phase: 2.6, speed: 1.5 },
      { x: 0.52, y: 0.785, width: 28, phase: 3.3, speed: 1.4 },
      { x: 0.36, y: 0.835, width: 30, phase: 4.0, speed: 1.6 },
      { x: 0.28, y: 0.865, width: 26, phase: 4.7, speed: 1.3 },
      { x: 0.41, y: 0.878, width: 24, phase: 5.4, speed: 1.2 },
      { x: 0.23, y: 0.905, width: 28, phase: 0.4, speed: 1.4 },
    ];

    // Zonas de bruma exacta al pie de las cascadas de Parque La Llovizna (espacio de imagen 1344x756)
    const waterfallMists = [
      { ix: 0.168, iy: 0.588, radius: 34 },
      { ix: 0.175, iy: 0.812, radius: 52 },
      { ix: 0.342, iy: 0.768, radius: 46 },
      { ix: 0.382, iy: 0.742, radius: 36 },
    ];

    // Coordenadas exactas calibradas sobre 1344x756: torres del Puente Orinoquia y edificios de Puerto Ordaz
    const cityLights = [
      // Balizas superiores de las dos torres del Puente Orinoquia
      { ix: 0.514, iy: 0.436, beacon: true, scale: 1.0 },
      { ix: 0.671, iy: 0.436, beacon: true, scale: 1.0 },
      // Faroles sutiles sobre la calzada del puente
      { ix: 0.442, iy: 0.531, beacon: false, scale: 0.75 },
      { ix: 0.592, iy: 0.524, beacon: false, scale: 0.75 },
      { ix: 0.742, iy: 0.522, beacon: false, scale: 0.75 },
      // Perfil urbano lejano de Puerto Ordaz (derecha superior)
      { ix: 0.755, iy: 0.486, beacon: false, scale: 0.85 },
      { ix: 0.808, iy: 0.488, beacon: false, scale: 0.85 },
      { ix: 0.840, iy: 0.520, beacon: false, scale: 0.9 },
      { ix: 0.880, iy: 0.492, beacon: false, scale: 0.95 },
      { ix: 0.928, iy: 0.495, beacon: false, scale: 0.85 },
      { ix: 0.905, iy: 0.538, beacon: false, scale: 0.8 },
      // Edificios y casas en la colina de Puerto Ordaz (primer plano derecha)
      { ix: 0.768, iy: 0.672, beacon: false, scale: 1.1 },
      { ix: 0.779, iy: 0.692, beacon: false, scale: 1.0 },
      { ix: 0.874, iy: 0.665, beacon: false, scale: 0.95 },
      { ix: 0.830, iy: 0.708, beacon: false, scale: 0.95 },
      { ix: 0.884, iy: 0.728, beacon: false, scale: 0.95 },
      { ix: 0.745, iy: 0.748, beacon: false, scale: 1.0 },
      { ix: 0.785, iy: 0.768, beacon: false, scale: 0.95 },
      { ix: 0.680, iy: 0.805, beacon: false, scale: 1.05 },
      { ix: 0.755, iy: 0.818, beacon: false, scale: 1.0 },
      { ix: 0.835, iy: 0.798, beacon: false, scale: 1.0 },
    ];

    const resize = () => {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      width = Math.max(320, Math.round(rect.width));
      height = Math.max(420, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeSec: number, dt: number) => {
      ctx.clearRect(0, 0, width, height);
      const cfg = TIME_OF_DAY_CONFIG[todRef.current].footer;

      // Suavizado de paralaje sincronizado entre imagen DOM, wordmark y canvas (0 con movimiento reducido)
      const pSmooth = reducedMotion ? 1 : 1 - Math.exp(-7.5 * dt);
      const targetP = reducedMotion ? { x: 0, y: 0 } : targetParallaxRef.current;
      currentParallaxRef.current.x +=
        (targetP.x - currentParallaxRef.current.x) * pSmooth;
      currentParallaxRef.current.y +=
        (targetP.y - currentParallaxRef.current.y) * pSmooth;

      const bgPx = -currentParallaxRef.current.x * 0.35;
      const bgPy = -currentParallaxRef.current.y * 0.25;

      if (bgLayerRef.current) {
        bgLayerRef.current.style.transform = reducedMotion
          ? `scale(${FOOTER_IMAGE_SCALE})`
          : `translate3d(${bgPx.toFixed(2)}px, ${bgPy.toFixed(2)}px, 0) scale(${FOOTER_IMAGE_SCALE})`;
      }
      if (wordmarkRef.current) {
        wordmarkRef.current.style.transform = reducedMotion
          ? "none"
          : `translate3d(${(currentParallaxRef.current.x * 0.7).toFixed(2)}px, ${(currentParallaxRef.current.y * 0.5).toFixed(2)}px, 0)`;
      }

      const projOpts = {
        parallaxX: bgPx,
        parallaxY: bgPy,
      };

      // 1. Neblina suave que asciende sobre el Salto La Llovizna (proyectada a la imagen real)
      for (let i = 0; i < waterfallMists.length; i++) {
        const wf = waterfallMists[i];
        const phase = reducedMotion ? 0.45 : (timeSec * 0.14 + i * 0.25) % 1;
        const pt = projectCoverBottomPoint(
          wf.ix,
          wf.iy - phase * 0.085,
          width,
          height,
          { ...projOpts, margin: 90 }
        );
        if (!pt.visible) continue;
        const mx = pt.x + (reducedMotion ? 0 : Math.sin(timeSec * 0.5 + i) * 10);
        const my = pt.y;
        const rad = wf.radius * pt.scale * (0.72 + phase * 0.52);
        const alpha = Math.sin(phase * Math.PI) * (cfg.fireflies ? 0.1 : 0.2);
        const g = ctx.createRadialGradient(mx, my, 2, mx, my, rad);
        g.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(mx, my, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Destellos suaves sobre la confluencia de los ríos Caroní y Orinoco (proyectados al cauce)
      ctx.save();
      ctx.lineCap = "round";
      for (const s of shimmers) {
        const pt = projectCoverBottomPoint(s.x, s.y, width, height, {
          ...projOpts,
          margin: 40,
        });
        if (!pt.visible) continue;
        const pulse =
          0.22 + 0.78 * (0.5 + 0.5 * Math.sin(timeSec * s.speed + s.phase));
        const sx =
          pt.x + (reducedMotion ? 0 : Math.sin(timeSec * 0.45 + s.phase) * 5);
        const sy = pt.y;
        const halfW = s.width * pt.scale * 0.5;
        ctx.strokeStyle = cfg.waterTint;
        ctx.globalAlpha = pulse * 0.62;
        ctx.lineWidth = Math.max(1.2, 1.5 * pt.scale);
        ctx.beginPath();
        ctx.moveTo(sx - halfW, sy);
        ctx.lineTo(sx + halfW, sy);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Luces encendidas en Puente Orinoquia y Puerto Ordaz al atardecer y en la noche
      if (cfg.nightLightsOpacity > 0.02) {
        ctx.save();
        for (let i = 0; i < cityLights.length; i++) {
          const lt = cityLights[i];
          const pt = projectCoverBottomPoint(lt.ix, lt.iy, width, height, {
            ...projOpts,
            margin: 24,
          });
          if (!pt.visible) continue;
          const lx = pt.x;
          const ly = pt.y;
          const blink = reducedMotion
            ? 0.85
            : lt.beacon
              ? 0.45 + 0.55 * Math.sin(timeSec * 2.6 + i * 1.4)
              : 0.72 + 0.28 * Math.sin(timeSec * 1.1 + i * 2.1);
          const op = cfg.nightLightsOpacity * blink;
          const glowR = (lt.beacon ? 15 : 8.5) * lt.scale * Math.min(pt.scale, 1.25);
          const grad = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, glowR);
          if (lt.beacon) {
            grad.addColorStop(0, `rgba(254, 240, 138, ${op.toFixed(3)})`);
            grad.addColorStop(0.35, `rgba(249, 115, 22, ${(op * 0.65).toFixed(3)})`);
            grad.addColorStop(1, "rgba(249, 115, 22, 0)");
          } else {
            grad.addColorStop(0, `rgba(255, 247, 204, ${op.toFixed(3)})`);
            grad.addColorStop(0.5, `rgba(251, 191, 36, ${(op * 0.45).toFixed(3)})`);
            grad.addColorStop(1, "rgba(251, 191, 36, 0)");
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(lx, ly, glowR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Guacamayas / aves guayanesas cruzando serenamente el cielo
      ctx.save();
      for (const b of birds) {
        if (!reducedMotion) {
          b.x += b.vx * dt;
          if (b.x > 1.08) b.x = -0.08;
        }
        const bx = b.x * width;
        const by =
          b.y * height + (reducedMotion ? 0 : Math.sin(timeSec * 1.1 + b.wingPhase) * 9);
        const flap = reducedMotion
          ? b.size * 0.25
          : Math.sin(timeSec * b.wingSpeed + b.wingPhase) * (b.size * 0.75);
        ctx.strokeStyle = cfg.fireflies
          ? "rgba(226, 232, 240, 0.42)"
          : b.color;
        ctx.lineWidth = 1.65;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bx - b.size, by + flap * 0.6);
        ctx.quadraticCurveTo(bx - b.size * 0.45, by - Math.abs(flap) * 0.75, bx, by);
        ctx.quadraticCurveTo(bx + b.size * 0.45, by - Math.abs(flap) * 0.75, bx + b.size, by + flap * 0.6);
        ctx.stroke();
      }
      ctx.restore();

      // 5. Pétalos dorados de Araguaney (día/amanecer/tarde) o luciérnagas (noche)
      ctx.save();
      for (const m of motes) {
        if (!reducedMotion) {
          m.x += m.vx * dt;
          m.y += (cfg.fireflies ? -m.vy * 0.4 : m.vy) * dt;
          m.rot += m.vRot * dt;
          if (m.x > 1.04) m.x = -0.04;
          if (m.y > 0.96) m.y = 0.34;
          if (m.y < 0.32) m.y = 0.92;
        }
        const mx =
          m.x * width + (reducedMotion ? 0 : Math.sin(timeSec * 1.2 + m.phase) * 10);
        const my =
          m.y * height + (reducedMotion ? 0 : Math.cos(timeSec * 0.9 + m.phase) * 6);

        if (cfg.fireflies) {
          const glow = reducedMotion
            ? 0.68
            : 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(timeSec * 2.4 + m.phase));
          const rad = m.size * 3.2;
          const grad = ctx.createRadialGradient(mx, my, 0.5, mx, my, rad);
          grad.addColorStop(0, `rgba(254, 240, 138, ${(glow * 0.95).toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(250, 204, 21, ${(glow * 0.35).toFixed(3)})`);
          grad.addColorStop(1, "rgba(250, 204, 21, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(mx, my, rad, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(m.rot);
          ctx.fillStyle = cfg.petalColor;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.ellipse(0, 0, m.size, m.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    };

    let lastTs = performance.now();
    const tick = (now: number) => {
      rafId = 0;
      if (disposed || !inView || !visible) return;
      const dt = Math.min((now - lastTs) / 1000, 0.08);
      lastTs = now;
      drawFrame(now / 1000, dt);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startIfVisible = () => {
      if (disposed || !inView || !visible) return;
      if (reducedMotion) {
        drawFrame(1.4, 0);
        return;
      }
      if (rafId === 0) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    redrawRef.current = () => {
      if (disposed) return;
      if (reducedMotion) {
        drawFrame(1.4, 0);
      } else {
        startIfVisible();
      }
    };

    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotion = ev.matches;
      reducedMotionRef.current = reducedMotion;
      if (reducedMotion) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        targetParallaxRef.current = { x: 0, y: 0 };
        drawFrame(1.4, 0);
      } else {
        startIfVisible();
      }
    };
    mq.addEventListener("change", onReducedMotionChange);

    const io = new IntersectionObserver(
      ([entry]) => {
        inView = Boolean(entry?.isIntersecting);
        if (inView) {
          startIfVisible();
        } else if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const ro = new ResizeObserver(() => {
      resize();
      if (inView) drawFrame(performance.now() / 1000, 0);
    });
    ro.observe(container);

    const onVis = () => {
      visible = document.visibilityState === "visible";
      if (visible) startIfVisible();
      else if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    document.addEventListener("visibilitychange", onVis);

    resize();
    drawFrame(1.4, 0);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      mq.removeEventListener("change", onReducedMotionChange);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const footerMood = TIME_OF_DAY_CONFIG[timeOfDay].footer;

  const handleMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    if (reducedMotionRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
    const ny = (event.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
    targetParallaxRef.current = { x: nx * 16, y: ny * 10 };
  };

  const handleMouseLeave = () => {
    targetParallaxRef.current = { x: 0, y: 0 };
  };

  return (
    <footer
      ref={footerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      aria-label='Pie de página institucional S.I.G.A. — Ciudad Guayana'
      className="relative isolate flex min-h-[600px] w-full flex-col justify-between overflow-hidden pt-20 sm:min-h-[690px] sm:pt-28"
    >
      {/* Capa 1: Ilustración panorámica dibujada de Ciudad Guayana fundida suavemente con el cielo vivo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 top-0 z-0 overflow-hidden"
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.22) 15%, rgba(0,0,0,0.86) 33%, #000 46%, #000 100%)",
          maskImage:
            "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.22) 15%, rgba(0,0,0,0.86) 33%, #000 46%, #000 100%)",
        }}
      >
        <div
          ref={bgLayerRef}
          className="absolute inset-0 transition-[filter] duration-700 ease-out will-change-transform"
          style={{
            filter: footerMood.imageFilter,
            transform: `scale(${FOOTER_IMAGE_SCALE})`,
          }}
        >
          <Image
            src="/images/institucion/ciudad-guayana-footer.jpg"
            alt="Ilustración panorámica de Ciudad Guayana con el Parque La Llovizna, araguaneyes en flor, Puente Orinoquia y Puerto Ordaz"
            fill
            sizes="100vw"
            quality={88}
            className="object-cover object-bottom"
          />
        </div>

        {/* Baño atmosférico según Amanecer / Día / Tarde / Noche */}
        <div
          className="absolute inset-0 transition-all duration-700"
          style={{ background: footerMood.ambientWash }}
        />
      </div>

      {/* Capa 2: Animación viva sobre Ciudad Guayana (río, neblina, aves, araguaneyes/luciérnagas y luces) */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 size-full"
      />

      {/* Viñeta inferior suave para contraste perfecto de los enlaces */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-60 bg-gradient-to-t from-[#030b16]/90 via-[#04101f]/58 to-transparent"
      />

      {/* Capa 3: Mismo logo escrito SIGA / E.T.C. Andrés Bello con revelación en perspectiva sobre Guayana */}
      <div className="relative z-20 mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-5 pb-12 text-center">
        <div
          ref={wordmarkRef}
          className="select-none will-change-transform"
          style={{ perspective: "900px" }}
        >
          <motion.div
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, y: 32, scale: 0.78, rotateY: -48 }
            }
            animate={
              footerLogoInView || prefersReducedMotion
                ? { opacity: 1, y: 0, scale: 1, rotateY: 0 }
                : undefined
            }
            transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformStyle: "preserve-3d" }}
          >
            <SigaWrittenLogo
              animated={!prefersReducedMotion && footerLogoInView}
              className="w-[260px] text-white drop-shadow-[0_14px_34px_rgba(2,6,23,0.42)] sm:w-[390px] md:w-[480px]"
            />
            <span className="sr-only">S.I.G.A. — E.T.C. Andrés Bello</span>
          </motion.div>
        </div>

        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#061124]/42 px-4 py-1.5 text-xs font-medium tracking-[0.06em] text-white/95 shadow-sm backdrop-blur-md">
          <MapPin className="size-3.5 text-[#fde047]" aria-hidden="true" />
          <span>Unare II · Ciudad Guayana, Estado Bolívar</span>
        </p>
      </div>

      {/* Capa 4: Navegación institucional limpia y accesible sobre la ribera */}
      <div className="relative z-20 mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8 xl:pb-10">
        <div className="flex flex-col gap-6 border-t border-white/18 pt-6 md:flex-row md:items-end md:justify-between">
          {/* Identidad institucional */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <Image
                src="/images/institucion/logotipo.webp"
                alt='Escudo de la E.T.C. "Andrés Bello"'
                width={28}
                height={28}
                className="size-7 rounded-full bg-white/95 object-contain p-0.5 shadow-sm"
              />
              <span className="font-hero text-sm font-semibold tracking-[0.14em] text-white uppercase">
                S.I.G.A. · E.T.C. &ldquo;Andrés Bello&rdquo;
              </span>
            </div>
            <p className="text-xs leading-relaxed text-white/80">
              © 1998–2026 · Código DEA OD01340701 · Plataforma académica abierta
              para la educación técnica pública venezolana.
            </p>
          </div>

          {/* Enlaces principales */}
          <nav
            aria-label="Enlaces del pie de página"
            className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-medium text-white/88"
          >
            <a
              href="#funciones"
              onClick={(e) => onAnchorNavigate(e, "#funciones")}
              className="air-link-underline transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              Explorar SIGA
            </a>
            <a
              href="#menciones"
              onClick={(e) => onAnchorNavigate(e, "#menciones")}
              className="air-link-underline transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              Menciones
            </a>
            <a
              href="#aliados"
              onClick={(e) => onAnchorNavigate(e, "#aliados")}
              className="air-link-underline transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              Impulsado por
            </a>
            <Link
              href="/verificar"
              className="air-link-underline transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              Verificar constancia
            </Link>
            <a
              href="https://www.etcandresbello.org"
              target="_blank"
              rel="noopener noreferrer"
              className="air-link-underline inline-flex items-center gap-1 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              <span>Portal del Liceo</span>
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </a>
            <Link
              href="/legal"
              className="air-link-underline transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              Aviso legal
            </Link>
            <button
              type="button"
              onClick={onGoogleLogin}
              className="air-link-underline cursor-pointer transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              Ingresar
            </button>
            <a
              href="mailto:admin@etcandresbello.org"
              className="air-link-underline transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              admin@etcandresbello.org
            </a>
            <button
              type="button"
              onClick={onBackToTop}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/25 bg-white/12 px-3 py-1 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-white/22 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span>Arriba</span>
              <ArrowUp className="size-3" aria-hidden="true" />
            </button>
          </nav>
        </div>
      </div>
    </footer>
  );
}
