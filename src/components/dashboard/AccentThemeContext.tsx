"use client";

import * as React from "react";

export type AppThemeMode = "light" | "dark";
export type NavLayoutMode = "sidebar" | "dock";
export type WeekStartDay = 0 | 1;

export interface AccentPreset {
  id: string;
  label: string;
  tagline: string;
  hex: string;
}

export const DEFAULT_ACCENT_HEX = "#1c47c4";

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  {
    id: "cobalto",
    label: "Cobalto Andrés Bello",
    tagline: "Azul institucional oficial del plantel.",
    hex: "#1c47c4",
  },
  {
    id: "laurel",
    label: "Laurel Bellista",
    tagline: "Verde bosque sereno inspirado en el escudo.",
    hex: "#1d7347",
  },
  {
    id: "orinoco",
    label: "Esmeralda Orinoco",
    tagline: "Verde azulado fluvial de Ciudad Guayana.",
    hex: "#0f766e",
  },
  {
    id: "guayana",
    label: "Ámbar Guayana",
    tagline: "Terracota cálido con alto contraste.",
    hex: "#b1491d",
  },
  {
    id: "indigo",
    label: "Índigo Telemática",
    tagline: "Violeta técnico de lectura nítida.",
    hex: "#4f46e5",
  },
  {
    id: "carmesi",
    label: "Carmesí Editorial",
    tagline: "Rojo sobrio con acentos suaves.",
    hex: "#be123c",
  },
] as const;

const ACCENT_STORAGE_KEY = "siga-accent-hex-v1";
const LEGACY_PALETTE_KEY = "siga-color-palette-v1";
const THEME_STORAGE_KEY = "siga-theme";
const NAV_LAYOUT_STORAGE_KEY = "siga-nav-layout-v1";
const WEEK_START_STORAGE_KEY = "siga-week-start-v1";

const LEGACY_PALETTE_HEX: Record<string, string> = {
  cobalto: "#1c47c4",
  orinoco: "#0f766e",
  nebula: "#4f46e5",
  aurum: "#b1491d",
  carmesi: "#be123c",
  grafito: "#334155",
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizeAccentHex(raw: string | null | undefined): string {
  if (!raw) return DEFAULT_ACCENT_HEX;
  const trimmed = raw.trim();
  if (HEX_RE.test(trimmed)) return trimmed.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed.toLowerCase()}`;
  return DEFAULT_ACCENT_HEX;
}

export interface AccentThemeContextValue {
  accent: string;
  setAccent: (hex: string) => void;
  theme: AppThemeMode;
  setTheme: (next: AppThemeMode) => void;
  toggleTheme: () => void;
  navLayout: NavLayoutMode;
  setNavLayout: (next: NavLayoutMode) => void;
  toggleNavLayout: () => void;
  weekStart: WeekStartDay;
  setWeekStart: (next: WeekStartDay) => void;
  resetDefaults: () => void;
}

const AccentThemeContext = React.createContext<AccentThemeContextValue | null>(
  null
);

export function AccentThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [accent, setAccentState] = React.useState<string>(DEFAULT_ACCENT_HEX);
  const [theme, setThemeState] = React.useState<AppThemeMode>("light");
  const [navLayout, setNavLayoutState] =
    React.useState<NavLayoutMode>("sidebar");
  const [weekStart, setWeekStartState] = React.useState<WeekStartDay>(1);

  React.useEffect(() => {
    const root = document.documentElement;
    setThemeState(root.classList.contains("dark") ? "dark" : "light");

    try {
      const savedHex = window.localStorage.getItem(ACCENT_STORAGE_KEY);
      if (savedHex && HEX_RE.test(savedHex)) {
        const normalized = savedHex.toLowerCase();
        setAccentState(normalized);
        root.style.setProperty("--siga-accent", normalized);
      } else {
        const legacy = window.localStorage.getItem(LEGACY_PALETTE_KEY);
        if (legacy && LEGACY_PALETTE_HEX[legacy]) {
          const mapped = LEGACY_PALETTE_HEX[legacy];
          setAccentState(mapped);
          root.style.setProperty("--siga-accent", mapped);
        }
      }

      const savedLayout = window.localStorage.getItem(NAV_LAYOUT_STORAGE_KEY);
      if (savedLayout === "dock" || savedLayout === "sidebar") {
        setNavLayoutState(savedLayout);
      }

      const savedWeek = window.localStorage.getItem(WEEK_START_STORAGE_KEY);
      if (savedWeek === "0" || savedWeek === "1") {
        setWeekStartState(savedWeek === "0" ? 0 : 1);
      }
    } catch {
      // Ignorar si almacenamiento local está restringido.
    }

    const observer = new MutationObserver(() => {
      setThemeState(root.classList.contains("dark") ? "dark" : "light");
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const setAccent = React.useCallback((hex: string) => {
    const normalized = normalizeAccentHex(hex);
    setAccentState(normalized);
    document.documentElement.style.setProperty("--siga-accent", normalized);
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, normalized);
    } catch {
      // Ignorar cuota en navegación privada.
    }
  }, []);

  const setTheme = React.useCallback((next: AppThemeMode) => {
    const isDark = next === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignorar cuota en navegación privada.
    }
  }, []);

  const toggleTheme = React.useCallback(() => {
    const next: AppThemeMode = document.documentElement.classList.contains(
      "dark"
    )
      ? "light"
      : "dark";
    setTheme(next);
  }, [setTheme]);

  const setNavLayout = React.useCallback((next: NavLayoutMode) => {
    setNavLayoutState(next);
    try {
      window.localStorage.setItem(NAV_LAYOUT_STORAGE_KEY, next);
    } catch {
      // Ignorar cuota en navegación privada.
    }
  }, []);

  const toggleNavLayout = React.useCallback(() => {
    setNavLayoutState((prev) => {
      const next: NavLayoutMode = prev === "sidebar" ? "dock" : "sidebar";
      try {
        window.localStorage.setItem(NAV_LAYOUT_STORAGE_KEY, next);
      } catch {
        // Ignorar cuota en navegación privada.
      }
      return next;
    });
  }, []);

  const setWeekStart = React.useCallback((next: WeekStartDay) => {
    setWeekStartState(next);
    try {
      window.localStorage.setItem(WEEK_START_STORAGE_KEY, String(next));
    } catch {
      // Ignorar cuota en navegación privada.
    }
  }, []);

  const resetDefaults = React.useCallback(() => {
    setAccent(DEFAULT_ACCENT_HEX);
    setNavLayout("sidebar");
    setWeekStart(1);
  }, [setAccent, setNavLayout, setWeekStart]);

  const value = React.useMemo<AccentThemeContextValue>(
    () => ({
      accent,
      setAccent,
      theme,
      setTheme,
      toggleTheme,
      navLayout,
      setNavLayout,
      toggleNavLayout,
      weekStart,
      setWeekStart,
      resetDefaults,
    }),
    [
      accent,
      navLayout,
      resetDefaults,
      setAccent,
      setNavLayout,
      setTheme,
      setWeekStart,
      theme,
      toggleNavLayout,
      toggleTheme,
      weekStart,
    ]
  );

  return <AccentThemeContext value={value}>{children}</AccentThemeContext>;
}

export function useAccentTheme(): AccentThemeContextValue {
  const ctx = React.use(AccentThemeContext);
  if (!ctx) {
    throw new Error(
      "useAccentTheme debe usarse dentro de AccentThemeProvider."
    );
  }
  return ctx;
}
