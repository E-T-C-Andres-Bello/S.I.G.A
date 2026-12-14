import type { StudyHeatmapCell } from "./metrics";

export type StudyHeatmapViewMode = "2d" | "3d";
export type RGB = [number, number, number];
export type Cam = { cs: number; sn: number; se: number; ce: number };

export interface StudySkylineCell {
  index: number;
  week: number;
  row: number;
  dateIso: string;
  minutes: number;
  sessionsCount: number;
  level: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
}

export interface StudySkylineModel {
  cells: StudySkylineCell[];
  rows: number;
  weeks: number;
  maxMinutes: number;
  activeDaysCount: number;
  rowLabels: readonly string[];
  months: Array<{ week: number; label: string }>;
  todayIso: string | null;
}

export interface StudySkylineTheme {
  bg: RGB;
  fg: RGB;
  accent: RGB;
  swatches: readonly [RGB, RGB, RGB, RGB, RGB];
  swatchCss: readonly [string, string, string, string, string];
}

const DAY_MS = 86_400_000;
const HEX_RE = /^#?[0-9a-fA-F]{6}$/;
const DEFAULT_ACCENT_RGB: RGB = [28, 71, 196];
const ROW_LABELS_MON = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;
const ROW_LABELS_SUN = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;

export const WAVE = 0.42;
export const YAW_3D = Math.PI / 4;
export const ELEV_3D = (34 * Math.PI) / 180;
export const YAW_RANGE: [number, number] = [
  (8 * Math.PI) / 180,
  (82 * Math.PI) / 180,
];
export const ELEV_RANGE: [number, number] = [
  (18 * Math.PI) / 180,
  (62 * Math.PI) / 180,
];

export const clamp01 = (v: number): number => (v > 0 ? (v < 1 ? v : 1) : 0);

export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;

export const easeInOutCubic = (x: number): number => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

export const easeOutCubic = (x: number): number =>
  1 - Math.pow(1 - clamp01(x), 3);

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Altura de la barra en unidades de celda. Días sin estudio = losa base delgada. */
export const barHeight = (
  minutes: number,
  maxMinutes: number,
  scale = 1
): number => {
  if (minutes <= 0) return 0.18;
  const effectiveMax = Math.max(60, maxMinutes);
  return 0.35 + Math.pow(minutes / effectiveMax, 0.85) * 3.85 * scale;
};

/** Ola de elevación progresiva desde la semana más antigua a la más reciente. */
export const riseAt = (
  t: number,
  week: number,
  weeks: number,
  row: number,
  rows: number
): number => {
  const d =
    (weeks > 1 ? week / (weeks - 1) : 0) * 0.36 +
    (rows > 1 ? row / (rows - 1) : 0) * 0.06;
  return easeOutCubic((t - d) / (1 - WAVE));
};

export const camera = (e: number, dYaw = 0, dElev = 0): Cam => {
  const yaw = Math.min(YAW_RANGE[1], Math.max(0, lerp(0, YAW_3D + dYaw, e)));
  const elev = lerp(
    Math.PI / 2,
    Math.min(ELEV_RANGE[1], Math.max(ELEV_RANGE[0], ELEV_3D + dElev)),
    e
  );
  return {
    cs: Math.cos(yaw),
    sn: Math.sin(yaw),
    se: Math.sin(elev),
    ce: Math.cos(elev),
  };
};

/** Mundo (x = semana, y = día, z = altura) → pantalla antes de escala/desplazamiento. */
export const project = (
  c: Cam,
  x: number,
  y: number,
  z: number
): [number, number] => [
  x * c.cs - y * c.sn,
  (x * c.sn + y * c.cs) * c.se - z * c.ce,
];

export const hexToRGB = (hex: string): RGB => {
  const trimmed = hex.trim();
  if (!HEX_RE.test(trimmed)) return [...DEFAULT_ACCENT_RGB];
  const clean = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
};

export const mixRGB = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export const rgbToCss = (rgb: RGB): string =>
  `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;

/** Deriva los 5 niveles del skyline a partir de `--siga-accent` y del tema activo. */
export function buildStudySkylineTheme(
  accentHex: string,
  isDark: boolean
): StudySkylineTheme {
  const accentRgb = hexToRGB(accentHex);

  if (!isDark) {
    const swatches: readonly [RGB, RGB, RGB, RGB, RGB] = [
      mixRGB([236, 239, 244], accentRgb, 0.05),
      mixRGB([245, 247, 251], accentRgb, 0.24),
      mixRGB([245, 247, 251], accentRgb, 0.48),
      mixRGB([245, 247, 251], accentRgb, 0.74),
      accentRgb,
    ];
    return {
      bg: [253, 253, 254],
      fg: [18, 23, 33],
      accent: mixRGB(accentRgb, [0, 0, 0], 0.24),
      swatches,
      swatchCss: [
        rgbToCss(swatches[0]),
        rgbToCss(swatches[1]),
        rgbToCss(swatches[2]),
        rgbToCss(swatches[3]),
        rgbToCss(swatches[4]),
      ],
    };
  }

  const swatches: readonly [RGB, RGB, RGB, RGB, RGB] = [
    mixRGB([34, 42, 56], accentRgb, 0.1),
    mixRGB([30, 38, 52], accentRgb, 0.34),
    mixRGB([30, 38, 52], accentRgb, 0.58),
    mixRGB(accentRgb, [255, 255, 255], 0.16),
    mixRGB(accentRgb, [255, 255, 255], 0.4),
  ];

  return {
    bg: mixRGB([22, 28, 38], accentRgb, 0.09),
    fg: [232, 237, 245],
    accent: mixRGB(accentRgb, [255, 255, 255], 0.4),
    swatches,
    swatchCss: [
      rgbToCss(swatches[0]),
      rgbToCss(swatches[1]),
      rgbToCss(swatches[2]),
      rgbToCss(swatches[3]),
      rgbToCss(swatches[4]),
    ],
  };
}

function parseUtcDayInfo(dateIso: string): {
  dayNumber: number;
  dow: number;
} | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const dt = new Date(`${dateIso.trim()}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return null;
  return {
    dayNumber: Math.floor(utcMs / DAY_MS),
    dow: dt.getUTCDay(),
  };
}

/** Construye el modelo semanal (7 filas × N semanas) preservando cada día real del estudio. */
export function buildStudySkylineModel(
  heatmapDays: StudyHeatmapCell[],
  weekStart: 0 | 1
): StudySkylineModel {
  const rowLabels = weekStart === 1 ? ROW_LABELS_MON : ROW_LABELS_SUN;
  if (heatmapDays.length === 0) {
    return {
      cells: [],
      rows: 7,
      weeks: 0,
      maxMinutes: 0,
      activeDaysCount: 0,
      rowLabels,
      months: [],
      todayIso: null,
    };
  }

  const parsed: Array<{
    source: StudyHeatmapCell;
    dayNumber: number;
    row: number;
    weekStartDay: number;
  }> = [];

  for (const cell of heatmapDays) {
    const info = parseUtcDayInfo(cell.dateIso);
    if (!info) continue;
    const row = weekStart === 1 ? (info.dow + 6) % 7 : info.dow;
    parsed.push({
      source: cell,
      dayNumber: info.dayNumber,
      row,
      weekStartDay: info.dayNumber - row,
    });
  }

  if (parsed.length === 0) {
    return {
      cells: [],
      rows: 7,
      weeks: 0,
      maxMinutes: 0,
      activeDaysCount: 0,
      rowLabels,
      months: [],
      todayIso: null,
    };
  }

  let firstWeekStart = parsed[0].weekStartDay;
  let lastWeekStart = parsed[0].weekStartDay;
  for (const item of parsed) {
    if (item.weekStartDay < firstWeekStart) firstWeekStart = item.weekStartDay;
    if (item.weekStartDay > lastWeekStart) lastWeekStart = item.weekStartDay;
  }

  const weeks = Math.round((lastWeekStart - firstWeekStart) / 7) + 1;
  const todayIso = heatmapDays[heatmapDays.length - 1]?.dateIso ?? null;

  let maxMinutes = 0;
  let activeDaysCount = 0;

  const cells: StudySkylineCell[] = parsed
    .map((item) => {
      const week = Math.round((item.weekStartDay - firstWeekStart) / 7);
      if (item.source.minutes > maxMinutes) maxMinutes = item.source.minutes;
      if (item.source.minutes > 0) activeDaysCount += 1;
      return {
        index: 0,
        week,
        row: item.row,
        dateIso: item.source.dateIso,
        minutes: item.source.minutes,
        sessionsCount: item.source.sessionsCount,
        level: item.source.level,
        isToday: item.source.dateIso === todayIso,
      };
    })
    .sort((a, b) => (a.week !== b.week ? a.week - b.week : a.row - b.row))
    .map((cell, index) => ({ ...cell, index }));

  const monthFmt = new Intl.DateTimeFormat("es-VE", {
    month: "short",
    timeZone: "UTC",
  });
  const months: Array<{ week: number; label: string }> = [];
  let prevMonth = -1;

  for (let w = 0; w < weeks; w++) {
    const ms = (firstWeekStart + w * 7) * DAY_MS;
    const m = new Date(ms).getUTCMonth();
    if (m !== prevMonth) {
      const raw = monthFmt.format(ms).replace(".", "").trim();
      const label = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw;
      months.push({ week: w, label });
      prevMonth = m;
    }
  }

  if (months.length > 1 && months[1].week - months[0].week < 2) {
    months.shift();
  }

  return {
    cells,
    rows: 7,
    weeks,
    maxMinutes,
    activeDaysCount,
    rowLabels,
    months,
    todayIso,
  };
}
