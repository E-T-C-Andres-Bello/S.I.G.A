"use client";

import * as React from "react";
import { Flame, Target } from "lucide-react";
import { cn } from "cn";
import { useAccentTheme } from "@/components/dashboard/AccentThemeContext";
import { AppCard, AppCardTitle } from "@/components/dashboard/AppPrimitives";
import type { StudyHeatmapCell } from "@/features/estudio/metrics";
import {
  barHeight,
  buildStudySkylineModel,
  buildStudySkylineTheme,
  camera,
  easeInOutCubic,
  ELEV_3D,
  ELEV_RANGE,
  lerp,
  mixRGB,
  project,
  riseAt,
  smoothstep,
  YAW_3D,
  YAW_RANGE,
  type Cam,
  type RGB,
  type StudyHeatmapViewMode,
} from "@/features/estudio/study-heatmap-model";

export interface StudyConsistencySkylineProps {
  heatmapDays: StudyHeatmapCell[];
  weeklyGoalMinutes: number;
  onChangeWeeklyGoal: (minutes: number) => void;
}

const VIEW_STORAGE_KEY = "siga.study.heatmap.view.v1";
const LEVEL_NAMES = [
  "Sin actividad",
  "Ligero",
  "Constante",
  "Profundo",
  "Élite",
] as const;

const GOAL_OPTIONS = [90, 150, 210, 300, 420, 600] as const;
const DAY_FONT =
  '600 10.5px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif';

let memoryViewMode: StudyHeatmapViewMode = "3d";
const viewListeners = new Set<() => void>();

function readStoredViewMode(): StudyHeatmapViewMode {
  if (typeof window === "undefined") return "3d";
  try {
    const raw = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (raw === "2d" || raw === "3d") {
      memoryViewMode = raw;
      return raw;
    }
  } catch {
    // Almacenamiento restringido: usar respaldo en memoria.
  }
  return memoryViewMode;
}

function writeStoredViewMode(next: StudyHeatmapViewMode): void {
  memoryViewMode = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Ignorar cuota en navegación privada.
    }
  }
  for (const listener of viewListeners) {
    listener();
  }
}

function subscribeViewMode(listener: () => void): () => void {
  viewListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      viewListeners.delete(listener);
    };
  }
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === VIEW_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    viewListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getServerViewSnapshot(): StudyHeatmapViewMode {
  return "3d";
}

const rgbString = (r: number, g: number, b: number): string =>
  `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;

function pointInQuad(
  p: Float32Array,
  o: number,
  x: number,
  y: number
): boolean {
  let sign = 0;
  for (let k = 0; k < 4; k++) {
    const ax = p[o + k * 2];
    const ay = p[o + k * 2 + 1];
    const bx = p[o + ((k + 1) % 4) * 2];
    const by = p[o + ((k + 1) % 4) * 2 + 1];
    const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (Math.abs(cross) < 1e-9) continue;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return sign !== 0;
}

function quadPath(
  ctx: CanvasRenderingContext2D,
  p: Float32Array,
  o: number,
  r: number
): void {
  if (r < 0.3) {
    ctx.moveTo(p[o], p[o + 1]);
    ctx.lineTo(p[o + 2], p[o + 3]);
    ctx.lineTo(p[o + 4], p[o + 5]);
    ctx.lineTo(p[o + 6], p[o + 7]);
    ctx.closePath();
    return;
  }
  ctx.moveTo((p[o + 6] + p[o]) / 2, (p[o + 7] + p[o + 1]) / 2);
  for (let k = 0; k < 4; k++) {
    const b = (k + 1) % 4;
    ctx.arcTo(
      p[o + k * 2],
      p[o + k * 2 + 1],
      p[o + b * 2],
      p[o + b * 2 + 1],
      r
    );
  }
  ctx.closePath();
}

function formatShortDate(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
  }).format(dt);
}

function formatLongDate(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("es-VE", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

const GridIcon = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.2" fill="currentColor" />
    <rect x="9" y="1.5" width="5.5" height="5.5" rx="1.2" fill="currentColor" />
    <rect x="1.5" y="9" width="5.5" height="5.5" rx="1.2" fill="currentColor" />
    <rect x="9" y="9" width="5.5" height="5.5" rx="1.2" fill="currentColor" />
  </svg>
);

const CubeIcon = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path
      d="M8 1.2 14.2 4.6v6.8L8 14.8 1.8 11.4V4.6Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M1.8 4.6 8 8l6.2-3.4M8 8v6.8"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export function StudyConsistencySkyline({
  heatmapDays,
  weeklyGoalMinutes,
  onChangeWeeklyGoal,
}: StudyConsistencySkylineProps) {
  const { accent, theme, weekStart } = useAccentTheme();
  const isDark = theme === "dark";

  const view = React.useSyncExternalStore(
    subscribeViewMode,
    readStoredViewMode,
    getServerViewSnapshot
  );

  const model = React.useMemo(
    () => buildStudySkylineModel(heatmapDays, weekStart),
    [heatmapDays, weekStart]
  );
  const palette = React.useMemo(
    () => buildStudySkylineTheme(accent, isDark),
    [accent, isDark]
  );

  const [active, setActive] = React.useState(-1);
  const [legendLevel, setLegendLevel] = React.useState(-1);
  const [editingGoal, setEditingGoal] = React.useState(false);
  const [announce, setAnnounce] = React.useState("");

  const stageRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const tipRef = React.useRef<HTMLDivElement>(null);
  const engine = React.useRef<{
    kick: () => void;
    load: () => void;
    retheme: () => void;
    tipWidth: (w: number) => void;
  } | null>(null);

  const describe = React.useCallback(
    (index: number) => {
      const cell = model.cells[index];
      if (!cell) return "";
      const dateStr = formatLongDate(cell.dateIso);
      if (cell.minutes <= 0) {
        return `${dateStr}: sin sesiones de estudio registradas.`;
      }
      const sessLabel = cell.sessionsCount === 1 ? "sesión" : "sesiones";
      return `${dateStr}: ${cell.minutes} minutos en ${cell.sessionsCount} ${sessLabel}.`;
    },
    [model.cells]
  );

  const cfg = React.useRef({
    model,
    palette,
    legendLevel,
    target: view === "3d" ? 1 : 0,
    setActive,
    setAnnounce,
    describe,
  });

  React.useLayoutEffect(() => {
    cfg.current = {
      model,
      palette,
      legendLevel,
      target: view === "3d" ? 1 : 0,
      setActive,
      setAnnounce,
      describe,
    };
  }, [model, palette, legendLevel, view, describe]);

  React.useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const tip = tipRef.current;
    if (!stage || !canvas || !tip) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reduceMq.matches;

    let t = cfg.current.target;
    let target = t;
    let yaw = 0;
    let elev = 0;
    let yawGoal = 0;
    let elevGoal = 0;
    let W = 0;
    let H2 = 160;
    let H3 = 260;
    let Hmax = 260;
    let lastH = -1;
    let dpr = 1;
    let gutter = 38;
    let monthFont = '500 10.5px "Plus Jakarta Sans", sans-serif';

    const col = new Float32Array(15);
    const colGoal = new Float32Array(15);
    let colReady = false;
    let fg: RGB = [18, 23, 33];
    let bg: RGB = [253, 253, 254];
    let accentRgb: RGB = [28, 71, 196];

    let n = 0;
    let weeks = 0;
    let rows = 7;
    let wk = new Float32Array(0);
    let rw = new Float32Array(0);
    let lv = new Uint8Array(0);
    let isTodayArr = new Uint8Array(0);
    let hgt = new Float32Array(0);
    let zs = new Float32Array(0);
    let hover = new Float32Array(0);
    let dim = new Float32Array(0);
    let polys = new Float32Array(0);
    let faces = new Uint8Array(0);
    let order: number[] = [];
    let months: Array<{ week: number; label: string }> = [];
    let rowLabels: readonly string[] = [];

    let hovered = -1;
    let pinned = -1;
    let activeIdx = -1;
    let tipW = 0;
    let raf = 0;
    let last = 0;

    const load = () => {
      const m = cfg.current.model;
      n = m.cells.length;
      weeks = m.weeks;
      rows = m.rows;
      if (wk.length !== n) {
        wk = new Float32Array(n);
        rw = new Float32Array(n);
        lv = new Uint8Array(n);
        isTodayArr = new Uint8Array(n);
        hgt = new Float32Array(n);
        zs = new Float32Array(n);
        hover = new Float32Array(n);
        dim = new Float32Array(n);
        polys = new Float32Array(n * 24);
        faces = new Uint8Array(n);
        order = Array.from({ length: n }, (_, i) => i);
      }
      for (let i = 0; i < n; i++) {
        const c = m.cells[i];
        wk[i] = c.week;
        rw[i] = c.row;
        lv[i] = c.level;
        isTodayArr[i] = c.isToday ? 1 : 0;
        hgt[i] = barHeight(c.minutes, m.maxMinutes);
      }
      months = m.months;
      rowLabels = m.rowLabels;
      if (hovered >= n) hovered = -1;
      if (pinned >= n) pinned = -1;
      if (activeIdx >= n) {
        activeIdx = -1;
        cfg.current.setActive(-1);
      }
    };

    const retheme = () => {
      const pal = cfg.current.palette;
      fg = pal.fg;
      bg = pal.bg;
      accentRgb = pal.accent;
      const stageFont = getComputedStyle(stage).fontFamily || "sans-serif";
      monthFont = `500 10.5px ${stageFont}`;
      for (let k = 0; k < 5; k++) {
        const swatch = pal.swatches[k];
        colGoal[k * 3] = swatch[0];
        colGoal[k * 3 + 1] = swatch[1];
        colGoal[k * 3 + 2] = swatch[2];
      }
      if (!colReady || reduced) {
        col.set(colGoal);
        colReady = true;
      }
      ctx.font = DAY_FONT;
      const labelWidths = rowLabels.map((l) => ctx.measureText(l).width);
      gutter = Math.ceil(Math.max(26, ...labelWidths)) + 10;
      kick();
    };

    const extent = (cam: Cam, e: number, full: boolean) => {
      const w = lerp(0.84, 0.9, e);
      const off = (1 - w) / 2;
      let minx = Infinity;
      let maxx = -Infinity;
      let miny = Infinity;
      let maxy = -Infinity;
      const add = (x: number, y: number, z: number) => {
        const p = project(cam, x, y, z);
        if (p[0] < minx) minx = p[0];
        if (p[0] > maxx) maxx = p[0];
        if (p[1] < miny) miny = p[1];
        if (p[1] > maxy) maxy = p[1];
      };
      for (let i = 0; i < n; i++) {
        const x0 = wk[i] + off;
        const y0 = rw[i] + off;
        const z = full ? hgt[i] * e : zs[i];
        add(x0, y0, z);
        add(x0 + w, y0, z);
        add(x0, y0 + w, z);
        add(x0 + w, y0 + w, 0);
        add(x0, y0 + w, 0);
        add(x0 + w, y0, 0);
      }
      // Espacio reservado para etiquetas de mes (frente) y días (borde derecho) en 3D
      add(0, rows + 1.5 * e, 0);
      add(weeks, rows + 1.5 * e, 0);
      add(weeks + 2.2 * e, 0, 0);
      add(weeks + 2.2 * e, rows, 0);
      return { minx, maxx, miny, maxy };
    };

    const draw = () => {
      if (!W || !n) return;
      const e = easeInOutCubic(t);
      const cam = camera(e, yaw, elev);
      const Hc = lerp(H2, H3, e);
      if (Math.abs(Hc - lastH) > 0.2) {
        stage.style.height = `${Hc.toFixed(1)}px`;
        lastH = Hc;
      }

      for (let i = 0; i < n; i++) {
        zs[i] = riseAt(t, wk[i], weeks, rw[i], rows) * hgt[i];
      }

      const b = extent(cam, e, false);
      const pad = lerp(2, 16, e);
      const left = pad + gutter * (1 - e);
      const top = pad + 18 * (1 - e);
      const aw = Math.max(40, W - left - pad);
      const ah = Math.max(40, Hc - top - pad);
      const bw = Math.max(1e-6, b.maxx - b.minx);
      const bh = Math.max(1e-6, b.maxy - b.miny);
      const s = Math.min(aw / bw, ah / bh);
      const ox = left + (aw - bw * s) / 2 - b.minx * s;
      const oy = top + (ah - bh * s) / 2 - b.miny * s;
      const { cs, sn, se, ce } = cam;
      const px = (x: number, y: number) => ox + (x * cs - y * sn) * s;
      const py = (x: number, y: number, z: number) =>
        oy + ((x * sn + y * cs) * se - z * ce) * s;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, Hmax);

      order.sort(
        (a, c) =>
          (wk[a] + 0.5) * sn +
          (rw[a] + 0.5) * cs -
          ((wk[c] + 0.5) * sn + (rw[c] + 0.5) * cs)
      );

      const w = lerp(0.84, 0.9, e);
      const off = (1 - w) / 2;
      const radius = lerp(0.16, 0.04, e) * s;
      const outline = (1 - e) * 0.06;
      const lift = 0.5 * e;
      const ex = col[0];
      const ey = col[1];
      const ez = col[2];

      for (let k = 0; k < n; k++) {
        const i = order[k];
        const x0 = wk[i] + off;
        const y0 = rw[i] + off;
        const x1 = x0 + w;
        const y1 = y0 + w;
        const z = zs[i] + hover[i] * lift;
        const o = i * 24;

        polys[o] = px(x0, y0);
        polys[o + 1] = py(x0, y0, z);
        polys[o + 2] = px(x1, y0);
        polys[o + 3] = py(x1, y0, z);
        polys[o + 4] = px(x1, y1);
        polys[o + 5] = py(x1, y1, z);
        polys[o + 6] = px(x0, y1);
        polys[o + 7] = py(x0, y1, z);

        polys[o + 8] = px(x0, y1);
        polys[o + 9] = py(x0, y1, 0);
        polys[o + 10] = px(x1, y1);
        polys[o + 11] = py(x1, y1, 0);
        polys[o + 12] = polys[o + 4];
        polys[o + 13] = polys[o + 5];
        polys[o + 14] = polys[o + 6];
        polys[o + 15] = polys[o + 7];

        polys[o + 16] = px(x1, y0);
        polys[o + 17] = py(x1, y0, 0);
        polys[o + 18] = polys[o + 10];
        polys[o + 19] = polys[o + 11];
        polys[o + 20] = polys[o + 4];
        polys[o + 21] = polys[o + 5];
        polys[o + 22] = polys[o + 2];
        polys[o + 23] = polys[o + 3];

        const tall = z * ce * s;
        let f = 0;
        if (tall > 0.35 && w * cs * s > 0.35) f |= 1;
        if (tall > 0.35 && w * sn * s > 0.35) f |= 2;
        faces[i] = f;

        const L = lv[i] * 3;
        let r = col[L];
        let g = col[L + 1];
        let bl = col[L + 2];
        const d = dim[i];
        if (d > 0.002) {
          r += (ex - r) * 0.72 * d;
          g += (ey - g) * 0.72 * d;
          bl += (ez - bl) * 0.72 * d;
        }
        const hv = hover[i];
        if (hv > 0.002) {
          const m = 0.14 * hv;
          r += (fg[0] - r) * m;
          g += (fg[1] - g) * m;
          bl += (fg[2] - bl) * m;
        }

        if (f & 1) {
          ctx.beginPath();
          quadPath(ctx, polys, o + 8, 0);
          ctx.fillStyle = rgbString(r * 0.84, g * 0.84, bl * 0.84);
          ctx.fill();
        }
        if (f & 2) {
          ctx.beginPath();
          quadPath(ctx, polys, o + 16, 0);
          ctx.fillStyle = rgbString(r * 0.68, g * 0.68, bl * 0.68);
          ctx.fill();
        }

        ctx.beginPath();
        quadPath(ctx, polys, o, radius);
        ctx.fillStyle = rgbString(r, g, bl);
        ctx.fill();

        if (outline > 0.004) {
          ctx.strokeStyle = `rgba(${fg[0]},${fg[1]},${fg[2]},${outline.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        if (hv > 0.02) {
          ctx.strokeStyle = `rgba(${fg[0]},${fg[1]},${fg[2]},${(0.85 * hv).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else if (isTodayArr[i] === 1) {
          ctx.strokeStyle = `rgba(${Math.round(accentRgb[0])},${Math.round(accentRgb[1])},${Math.round(accentRgb[2])},0.85)`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Etiquetas: arriba/izquierda en 2D, bordes frontales en 3D
      const muted = mixRGB(bg, fg, 0.56);
      const mutedStr = (a: number) =>
        `rgba(${Math.round(muted[0])},${Math.round(muted[1])},${Math.round(muted[2])},${a.toFixed(3)})`;
      const a2 = 1 - smoothstep(0, 0.4, e);
      const a3 = smoothstep(0.62, 1, e);

      if (a2 > 0.004) {
        ctx.font = monthFont;
        ctx.fillStyle = mutedStr(a2);
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        let edge = -Infinity;
        for (const m of months) {
          const x = px(m.week + off, -0.25);
          const tw = ctx.measureText(m.label).width;
          if (x < edge || x + tw > W) continue;
          ctx.fillText(m.label, x, py(m.week + off, -0.25, 0) - 3);
          edge = x + tw + 8;
        }

        ctx.font = DAY_FONT;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        for (let r = 0; r < rows; r++) {
          const lx = px(0, r + 0.5) - 7;
          const ly = py(0, r + 0.5, 0);
          ctx.fillStyle = mutedStr(a2);
          ctx.fillText(rowLabels[r] ?? "", lx, ly);
        }
      }

      if (a3 > 0.004) {
        ctx.font = monthFont;
        ctx.fillStyle = mutedStr(a3);
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        let edge = -Infinity;
        for (const m of months) {
          const x = px(m.week + 0.5, rows + 0.3);
          const tw = ctx.measureText(m.label).width;
          if (x < edge || x + tw > W) continue;
          ctx.fillText(m.label, x, py(m.week + 0.5, rows + 0.3, 0) + 2);
          edge = x + tw + 10;
        }

        ctx.font = DAY_FONT;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        for (let r = 0; r < rows; r++) {
          // En vista 3D mostramos días alternos si el espacio es compacto, o los 7 si hay altura
          if (rows === 7 && r % 2 === 1 && W < 420) continue;
          ctx.fillStyle = mutedStr(a3);
          ctx.fillText(
            rowLabels[r] ?? "",
            px(weeks + 0.35, r + 0.5) + 2,
            py(weeks + 0.35, r + 0.5, 0)
          );
        }
      }

      // El tooltip acompaña a la celda activa durante transiciones y órbitas
      if (activeIdx >= 0 && activeIdx < n) {
        const i = activeIdx;
        const z = zs[i] + hover[i] * lift;
        const tx = px(wk[i] + 0.5, rw[i] + 0.5);
        const ty = Math.min(
          py(wk[i] + off, rw[i] + off, z),
          py(wk[i] + off + w, rw[i] + off, z),
          py(wk[i] + off, rw[i] + off + w, z)
        );
        const half = tipW / 2;
        const cx = Math.min(W - half - 4, Math.max(half + 4, tx));
        tip.style.transform = `translate(${(cx - half).toFixed(1)}px, ${(ty - 8).toFixed(1)}px) translateY(-100%)`;
        tip.style.setProperty("--arrow", `${(tx - cx + half).toFixed(1)}px`);
      }
    };

    const relayout = () => {
      const w = Math.round(stage.clientWidth);
      if (!w || !n) return;
      W = w;
      dpr = Math.min(2, window.devicePixelRatio || 1);

      const b2 = extent(camera(0), 0, true);
      const naturalH2 =
        20 +
        4 +
        ((b2.maxy - b2.miny) / Math.max(1e-6, b2.maxx - b2.minx)) *
          Math.max(120, W - gutter - 4);
      H2 = Math.max(132, Math.min(naturalH2, 196));

      const b3 = extent(camera(1), 1, true);
      const naturalH3 =
        ((b3.maxy - b3.miny) / Math.max(1e-6, b3.maxx - b3.minx)) *
          Math.max(160, W - 32) +
        32;
      H3 = Math.max(
        Math.min(naturalH3, W * 0.56, 350),
        Math.min(naturalH3, 235)
      );

      Hmax = Math.ceil(Math.max(H2, H3));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(Hmax * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${Hmax}px`;
      lastH = -1;
      draw();
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      let moving = false;

      if (t !== target) {
        const step = reduced ? 1 : (dt * 1000) / 1150;
        t =
          target > t
            ? Math.min(target, t + step)
            : Math.max(target, t - step);
        moving = true;
      }

      const ko = reduced ? 1 : 1 - Math.exp(-dt * 12);
      yaw += (yawGoal - yaw) * ko;
      elev += (elevGoal - elev) * ko;
      if (
        Math.abs(yawGoal - yaw) > 1e-4 ||
        Math.abs(elevGoal - elev) > 1e-4
      ) {
        moving = true;
      } else {
        yaw = yawGoal;
        elev = elevGoal;
      }

      const kc = reduced ? 1 : 1 - Math.exp(-dt * 7);
      for (let k = 0; k < 15; k++) {
        const d = colGoal[k] - col[k];
        if (Math.abs(d) > 0.4) {
          col[k] += d * kc;
          moving = true;
        } else {
          col[k] = colGoal[k];
        }
      }

      const kh = reduced ? 1 : 1 - Math.exp(-dt * 16);
      const kd = reduced ? 1 : 1 - Math.exp(-dt * 10);
      const leg = cfg.current.legendLevel;

      for (let i = 0; i < n; i++) {
        const hg = i === activeIdx ? 1 : 0;
        const dg = leg >= 0 && lv[i] !== leg ? 1 : 0;
        const h = hover[i];
        const d = dim[i];
        if (h !== hg) {
          hover[i] = Math.abs(hg - h) < 0.003 ? hg : h + (hg - h) * kh;
          moving = true;
        }
        if (d !== dg) {
          dim[i] = Math.abs(dg - d) < 0.003 ? dg : d + (dg - d) * kd;
          moving = true;
        }
      }

      draw();
      if (moving) raf = requestAnimationFrame(tick);
    };

    function kick() {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }

    const refreshActive = () => {
      const next = hovered >= 0 ? hovered : pinned;
      if (next === activeIdx) return;
      activeIdx = next;
      cfg.current.setActive(next);
      kick();
    };

    const hit = (x: number, y: number): number => {
      for (let k = n - 1; k >= 0; k--) {
        const i = order[k];
        const o = i * 24;
        if (pointInQuad(polys, o, x, y)) return i;
        if (faces[i] & 1 && pointInQuad(polys, o + 8, x, y)) return i;
        if (faces[i] & 2 && pointInQuad(polys, o + 16, x, y)) return i;
      }
      return -1;
    };

    const local = (ev: PointerEvent | MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      return [ev.clientX - r.left, ev.clientY - r.top] as const;
    };

    let drag: {
      id: number;
      x: number;
      y: number;
      yaw: number;
      elev: number;
      moved: boolean;
      orbit: boolean;
      mouse: boolean;
    } | null = null;

    const onDown = (ev: PointerEvent) => {
      if (ev.button !== 0) return;
      const canOrbit = target === 1;
      drag = {
        id: ev.pointerId,
        x: ev.clientX,
        y: ev.clientY,
        yaw: yawGoal,
        elev: elevGoal,
        moved: false,
        orbit: canOrbit,
        mouse: ev.pointerType === "mouse",
      };
      if (canOrbit) {
        try {
          canvas.setPointerCapture(ev.pointerId);
        } catch {
          // La captura es opcional.
        }
      }
    };

    const onMove = (ev: PointerEvent) => {
      if (drag && drag.orbit && ev.pointerId === drag.id) {
        const dx = ev.clientX - drag.x;
        const dy = ev.clientY - drag.y;
        if (drag.moved || Math.hypot(dx, dy) > 4) {
          drag.moved = true;
          yawGoal = Math.min(
            YAW_RANGE[1] - YAW_3D,
            Math.max(YAW_RANGE[0] - YAW_3D, drag.yaw + dx * 0.006)
          );
          if (drag.mouse) {
            elevGoal = Math.min(
              ELEV_RANGE[1] - ELEV_3D,
              Math.max(ELEV_RANGE[0] - ELEV_3D, drag.elev + dy * 0.004)
            );
          }
          canvas.style.cursor = "grabbing";
          hovered = -1;
          refreshActive();
          kick();
          return;
        }
      }
      if (ev.pointerType !== "mouse") return;
      const [x, y] = local(ev);
      const i = hit(x, y);
      if (i !== hovered) {
        hovered = i;
        refreshActive();
      }
      canvas.style.cursor =
        target === 1 ? "grab" : i >= 0 ? "pointer" : "default";
    };

    const onUp = (ev: PointerEvent) => {
      if (!drag || ev.pointerId !== drag.id) return;
      const wasMoved = drag.moved;
      drag = null;
      if (canvas.hasPointerCapture(ev.pointerId)) {
        canvas.releasePointerCapture(ev.pointerId);
      }
      canvas.style.cursor = target === 1 ? "grab" : "default";
      if (wasMoved) return;

      const [x, y] = local(ev);
      const i = hit(x, y);
      pinned = i === pinned ? -1 : i;
      if (ev.pointerType !== "mouse") hovered = -1;
      refreshActive();
      if (i >= 0) {
        cfg.current.setAnnounce(cfg.current.describe(i));
      }
    };

    const onCancel = () => {
      drag = null;
    };

    const onLeave = () => {
      if (drag) return;
      hovered = -1;
      refreshActive();
    };

    const onDbl = () => {
      yawGoal = 0;
      elevGoal = 0;
      kick();
    };

    const onKey = (ev: KeyboardEvent) => {
      const keys = [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
        "Escape",
        "Enter",
        " ",
      ];
      if (!keys.includes(ev.key) || !n) return;
      ev.preventDefault();
      if (ev.key === "Escape") {
        pinned = -1;
        hovered = -1;
        refreshActive();
        return;
      }
      let i = pinned >= 0 ? pinned : activeIdx >= 0 ? activeIdx : n - 1;
      if (ev.key === "Enter" || ev.key === " ") {
        pinned = i === pinned ? -1 : i;
        refreshActive();
        cfg.current.setAnnounce(cfg.current.describe(i));
        return;
      }
      if (pinned >= 0 || activeIdx >= 0) {
        if (ev.key === "ArrowLeft") i -= 7;
        if (ev.key === "ArrowRight") i += 7;
        if (ev.key === "ArrowUp") i -= 1;
        if (ev.key === "ArrowDown") i += 1;
        if (ev.key === "Home") i = 0;
        if (ev.key === "End") i = n - 1;
      }
      i = Math.max(0, Math.min(n - 1, i));
      pinned = i;
      hovered = -1;
      refreshActive();
      cfg.current.setAnnounce(cfg.current.describe(i));
    };

    const onBlur = () => {
      pinned = -1;
      refreshActive();
    };

    const setTarget = () => {
      const goal = cfg.current.target;
      if (goal !== target) {
        target = goal;
        if (goal === 0) {
          yawGoal = 0;
          elevGoal = 0;
        }
        canvas.style.cursor = target === 1 ? "grab" : "default";
        kick();
      }
    };

    load();
    retheme();
    relayout();
    canvas.style.cursor = target === 1 ? "grab" : "default";

    const ro = new ResizeObserver(() => {
      if (Math.round(stage.clientWidth) !== W) relayout();
    });
    ro.observe(stage);

    const onReduce = () => {
      reduced = reduceMq.matches;
      kick();
    };
    reduceMq.addEventListener("change", onReduce);

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onCancel);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("dblclick", onDbl);
    canvas.addEventListener("keydown", onKey);
    canvas.addEventListener("blur", onBlur);

    engine.current = {
      kick: () => {
        setTarget();
        kick();
        draw();
      },
      load: () => {
        load();
        retheme();
        relayout();
      },
      retheme,
      tipWidth: (w: number) => {
        tipW = w;
        draw();
      },
    };

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      reduceMq.removeEventListener("change", onReduce);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("dblclick", onDbl);
      canvas.removeEventListener("keydown", onKey);
      canvas.removeEventListener("blur", onBlur);
      engine.current = null;
    };
  }, []);

  React.useEffect(() => {
    engine.current?.kick();
  }, [view, legendLevel]);

  React.useEffect(() => {
    engine.current?.load();
  }, [model]);

  React.useEffect(() => {
    engine.current?.retheme();
  }, [palette]);

  React.useLayoutEffect(() => {
    const tip = tipRef.current;
    if (tip && active >= 0) {
      engine.current?.tipWidth(tip.offsetWidth);
    }
  }, [active, model]);

  const is3d = view === "3d";
  const activeCell = active >= 0 ? model.cells[active] ?? null : null;

  const subtitle = activeCell
    ? `${formatShortDate(activeCell.dateIso)}: ${
        activeCell.minutes > 0
          ? `${activeCell.minutes} min (${activeCell.sessionsCount} ${
              activeCell.sessionsCount === 1 ? "sesión" : "sesiones"
            })`
          : "Sin sesiones registradas"
      }`
    : `Últimas 18 semanas · ${model.activeDaysCount} ${
        model.activeDaysCount === 1 ? "día" : "días"
      } con estudio`;

  const hint = is3d
    ? "Arrastra para girar · doble clic para centrar"
    : "Explora cada día o usa las flechas";

  return (
    <AppCard>
      {/* Cabecera: Título + Meta semanal + Selector 2D/3D */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <AppCardTitle>Mapa de constancia</AppCardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editingGoal ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1">
              <Target
                className="size-3.5 text-[var(--fy-mark)]"
                aria-hidden="true"
              />
              <select
                aria-label="Meta semanal de estudio"
                value={weeklyGoalMinutes}
                onChange={(e) => {
                  onChangeWeeklyGoal(Number(e.target.value));
                  setEditingGoal(false);
                }}
                onBlur={() => setEditingGoal(false)}
                className="bg-transparent text-xs font-semibold text-foreground outline-none"
              >
                {GOAL_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m} min / sem
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setEditingGoal(true)}
              className="siga-focus inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-[11.5px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <Flame
                className="size-3.5 text-[var(--fy-mark)]"
                aria-hidden="true"
              />
              <span>Meta: {weeklyGoalMinutes} min/sem</span>
            </button>
          )}

          <div
            role="group"
            aria-label="Vista del mapa de constancia"
            className="relative inline-flex rounded-full bg-muted p-0.5"
          >
            <span
              aria-hidden="true"
              className="absolute top-0.5 bottom-0.5 left-0.5 w-8 rounded-full bg-[var(--fy-700)] transition-transform duration-500 motion-reduce:transition-none"
              style={{
                transform: is3d ? "translateX(100%)" : "translateX(0)",
                transitionTimingFunction: "cubic-bezier(0.65, 0, 0.35, 1)",
              }}
            />
            {(["2d", "3d"] as const).map((mode) => {
              const selected = view === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={selected}
                  aria-label={
                    mode === "2d" ? "Vista plana 2D" : "Vista skyline 3D"
                  }
                  title={mode === "2d" ? "Vista plana 2D" : "Vista 3D"}
                  onClick={() => writeStoredViewMode(mode)}
                  className={cn(
                    "siga-focus relative z-10 grid h-7 w-8 place-items-center rounded-full transition-colors duration-300",
                    selected
                      ? "text-white"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {mode === "2d" ? <GridIcon /> : <CubeIcon />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Escenario Canvas 2D / 3D */}
      {model.cells.length === 0 ? (
        <div className="mt-4 rounded-[14px] bg-muted p-6 text-center text-xs text-muted-foreground">
          Aún no hay registros de sesiones para construir el mapa de constancia.
        </div>
      ) : (
        <>
          <div className="relative mt-3">
            <div
              ref={stageRef}
              className="relative w-full overflow-hidden rounded-[14px] outline-offset-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--fy-600)]"
              style={{ height: is3d ? 260 : 160 }}
            >
              <canvas
                ref={canvasRef}
                tabIndex={0}
                role="img"
                aria-label={`Mapa de constancia de las últimas 18 semanas en vista ${
                  is3d ? "3D" : "plana"
                }. Usa las flechas del teclado para recorrer cada día.`}
                className="absolute top-0 left-0 block outline-none"
                style={{
                  maxWidth: "none",
                  touchAction: is3d ? "pan-y" : "auto",
                }}
              />
            </div>

            <div
              ref={tipRef}
              role="tooltip"
              aria-hidden={!activeCell}
              className="pointer-events-none absolute top-0 left-0 z-20 whitespace-nowrap rounded-xl bg-foreground px-3 py-2 text-[11.5px] leading-tight text-background shadow-[var(--fy-pop)] transition-opacity duration-150 motion-reduce:transition-none"
              style={{ opacity: activeCell ? 1 : 0 }}
            >
              {activeCell ? (
                <>
                  <div className="flex items-center gap-1.5 font-semibold">
                    <span className="capitalize">
                      {formatLongDate(activeCell.dateIso)}
                    </span>
                    {activeCell.isToday ? (
                      <span className="rounded-full bg-[var(--fy-700)] px-1.5 py-0.5 text-[9.5px] font-semibold text-white">
                        Hoy
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] opacity-90 tabular-nums">
                    {activeCell.minutes > 0 ? (
                      <span>
                        {activeCell.minutes} min · {activeCell.sessionsCount}{" "}
                        {activeCell.sessionsCount === 1 ? "sesión" : "sesiones"}
                      </span>
                    ) : (
                      <span>Sin sesiones registradas</span>
                    )}
                    <span className="opacity-60">·</span>
                    <span>{LEVEL_NAMES[activeCell.level]}</span>
                  </div>
                </>
              ) : (
                " "
              )}
              <span
                aria-hidden="true"
                className="absolute top-full h-0 w-0 border-t-foreground"
                style={{
                  left: "var(--arrow, 50%)",
                  marginLeft: -5,
                  borderLeft: "5px solid transparent",
                  borderRight: "5px solid transparent",
                  borderTopWidth: 5,
                  borderTopStyle: "solid",
                }}
              />
            </div>
          </div>

          {/* Pie de ayuda + Leyenda interactiva */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[11px] text-muted-foreground">
            <span>{hint}</span>
            <div
              className="flex items-center gap-1.5"
              onMouseLeave={() => setLegendLevel(-1)}
            >
              <span>Menos</span>
              {palette.swatchCss.map((color, idx) => (
                <button
                  key={LEVEL_NAMES[idx]}
                  type="button"
                  aria-label={`Resaltar días de nivel ${LEVEL_NAMES[idx].toLowerCase()}`}
                  aria-pressed={legendLevel === idx}
                  title={LEVEL_NAMES[idx]}
                  onMouseEnter={() => setLegendLevel(idx)}
                  onFocus={() => setLegendLevel(idx)}
                  onBlur={() => setLegendLevel(-1)}
                  onClick={() =>
                    setLegendLevel((prev) => (prev === idx ? -1 : idx))
                  }
                  className={cn(
                    "siga-focus size-3 rounded-[3px] transition-transform duration-200 hover:scale-125 motion-reduce:transition-none",
                    legendLevel === idx && "ring-1 ring-[var(--fy-700)]"
                  )}
                  style={{ backgroundColor: color }}
                />
              ))}
              <span>Más</span>
            </div>
          </div>

          <p aria-live="polite" className="sr-only">
            {announce}
          </p>
        </>
      )}
    </AppCard>
  );
}
