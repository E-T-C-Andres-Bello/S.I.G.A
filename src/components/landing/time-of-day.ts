export type TimeOfDay = "amanecer" | "dia" | "tarde" | "noche";

export interface TimeOfDayConfig {
  id: TimeOfDay;
  label: string;
  shortDesc: string;
  isDarkSurface: boolean;
  /** CSS fallback gradient while WebGL initializes or under reduced motion */
  fallbackGradient: string;
  /** RGB 0..1 tuples for the WebGL living sky shader */
  shader: {
    skyTop: [number, number, number];
    skyMid: [number, number, number];
    skyHorizon: [number, number, number];
    cloudLit: [number, number, number];
    cloudShadow: [number, number, number];
    sunColor: [number, number, number];
    sunPos: [number, number];
    starIntensity: number;
    cloudDensity: number;
  };
  /** Harmonized WebGL background hex for the preserved 3D SponsorWarpCarousel */
  carouselBg: string;
  /** Footer atmospheric filter & lighting overlays for the Ciudad Guayana panorama */
  footer: {
    imageFilter: string;
    ambientWash: string;
    nightLightsOpacity: number;
    waterTint: string;
    petalColor: string;
    fireflies: boolean;
  };
}

export const TIME_OF_DAY_ORDER: TimeOfDay[] = [
  "amanecer",
  "dia",
  "tarde",
  "noche",
];

/** Dimensiones reales de public/images/institucion/ciudad-guayana-footer.jpg */
export const FOOTER_IMAGE_SIZE = {
  width: 1344,
  height: 756,
} as const;

export const FOOTER_IMAGE_SCALE = 1.03;

export interface ProjectedPoint {
  x: number;
  y: number;
  /** Factor de escala aplicado respecto a la imagen original */
  scale: number;
  /** True si el punto cae dentro del viewport del footer con margen */
  visible: boolean;
}

/**
 * Proyecta una coordenada normalizada (ix, iy) en espacio de la ilustración
 * (0..1 sobre 1344x756) hacia píxeles reales del contenedor del footer usando
 * la geometría exacta de CSS `object-cover object-bottom` + `scale(1.03)` +
 * paralaje centrado, garantizando alineación de luces, neblina y reflejos
 * en cualquier proporción de pantalla (escritorio, tablet o móvil).
 */
export function projectCoverBottomPoint(
  ix: number,
  iy: number,
  containerW: number,
  containerH: number,
  options?: {
    imgW?: number;
    imgH?: number;
    zoom?: number;
    parallaxX?: number;
    parallaxY?: number;
    margin?: number;
  }
): ProjectedPoint {
  const imgW = options?.imgW ?? FOOTER_IMAGE_SIZE.width;
  const imgH = options?.imgH ?? FOOTER_IMAGE_SIZE.height;
  const zoom = options?.zoom ?? FOOTER_IMAGE_SCALE;
  const parallaxX = options?.parallaxX ?? 0;
  const parallaxY = options?.parallaxY ?? 0;
  const margin = options?.margin ?? 32;

  const coverScale = Math.max(containerW / imgW, containerH / imgH);
  const drawW = imgW * coverScale;
  const drawH = imgH * coverScale;

  // object-bottom: centrado horizontalmente (50%) y anclado al borde inferior (100%)
  const offsetX = (containerW - drawW) * 0.5;
  const offsetY = containerH - drawH;

  const rawX = offsetX + ix * drawW;
  const rawY = offsetY + iy * drawH;

  // Mismo transform-origin: center + scale(zoom) + translate3d(parallaxX, parallaxY, 0)
  const cx = containerW * 0.5;
  const cy = containerH * 0.5;
  const x = (rawX - cx) * zoom + cx + parallaxX;
  const y = (rawY - cy) * zoom + cy + parallaxY;

  const visible =
    x >= -margin &&
    x <= containerW + margin &&
    y >= -margin &&
    y <= containerH + margin;

  return {
    x,
    y,
    scale: coverScale * zoom,
    visible,
  };
}

export const TIME_OF_DAY_CONFIG: Record<TimeOfDay, TimeOfDayConfig> = {
  amanecer: {
    id: "amanecer",
    label: "Amanecer",
    shortDesc: "Brisa suave sobre el Caroní",
    isDarkSurface: false,
    fallbackGradient:
      "linear-gradient(180deg, #524aa8 0%, #8f6fc4 36%, #cf8998 70%, #e4aa8f 100%)",
    shader: {
      skyTop: [0.320, 0.290, 0.660],
      skyMid: [0.560, 0.435, 0.770],
      skyHorizon: [0.895, 0.665, 0.560],
      cloudLit: [0.990, 0.915, 0.875],
      cloudShadow: [0.460, 0.375, 0.620],
      sunColor: [1.0, 0.78, 0.58],
      sunPos: [0.76, 0.24],
      starIntensity: 0.1,
      cloudDensity: 0.94,
    },
    carouselBg: "#1a1730",
    footer: {
      imageFilter: "brightness(0.96) saturate(1.06) hue-rotate(-6deg)",
      ambientWash:
        "linear-gradient(180deg, rgba(142,110,200,0.24) 0%, rgba(228,154,126,0.28) 46%, rgba(36,24,62,0.56) 100%)",
      nightLightsOpacity: 0.28,
      waterTint: "rgba(255, 224, 188, 0.46)",
      petalColor: "#fde047",
      fireflies: false,
    },
  },
  dia: {
    id: "dia",
    label: "Día",
    shortDesc: "Cielo abierto en Puerto Ordaz",
    isDarkSurface: false,
    fallbackGradient:
      "linear-gradient(180deg, #0d3ba8 0%, #1a5ee0 38%, #3288f2 74%, #6db6fb 100%)",
    shader: {
      skyTop: [0.055, 0.235, 0.705],
      skyMid: [0.105, 0.385, 0.865],
      skyHorizon: [0.360, 0.665, 0.945],
      cloudLit: [1.0, 1.0, 1.0],
      cloudShadow: [0.465, 0.640, 0.865],
      sunColor: [1.0, 0.97, 0.88],
      sunPos: [0.74, 0.78],
      starIntensity: 0.0,
      cloudDensity: 0.9,
    },
    carouselBg: "#0a1c46",
    footer: {
      imageFilter: "brightness(1.0) saturate(1.08) contrast(1.02)",
      ambientWash:
        "linear-gradient(180deg, rgba(44,132,240,0.10) 0%, rgba(16,86,184,0.08) 52%, rgba(6,28,44,0.62) 100%)",
      nightLightsOpacity: 0,
      waterTint: "rgba(255, 255, 255, 0.48)",
      petalColor: "#facc15",
      fireflies: false,
    },
  },
  tarde: {
    id: "tarde",
    label: "Tarde",
    shortDesc: "Atardecer dorado en Guayana",
    isDarkSurface: false,
    fallbackGradient:
      "linear-gradient(180deg, #2d2664 0%, #7d4c8a 36%, #dc7b67 70%, #f7be79 100%)",
    shader: {
      skyTop: [0.180, 0.145, 0.395],
      skyMid: [0.530, 0.305, 0.545],
      skyHorizon: [0.960, 0.670, 0.435],
      cloudLit: [1.0, 0.840, 0.680],
      cloudShadow: [0.355, 0.215, 0.425],
      sunColor: [1.0, 0.66, 0.38],
      sunPos: [0.26, 0.24],
      starIntensity: 0.16,
      cloudDensity: 1.05,
    },
    carouselBg: "#1d142c",
    footer: {
      imageFilter: "brightness(0.88) saturate(1.18) sepia(0.18) hue-rotate(-10deg)",
      ambientWash:
        "linear-gradient(180deg, rgba(132,72,138,0.22) 0%, rgba(235,126,76,0.26) 45%, rgba(36,16,38,0.68) 100%)",
      nightLightsOpacity: 0.58,
      waterTint: "rgba(253, 186, 116, 0.52)",
      petalColor: "#fbbf24",
      fireflies: false,
    },
  },
  noche: {
    id: "noche",
    label: "Noche",
    shortDesc: "Cielo estrellado del Orinoco",
    isDarkSurface: true,
    fallbackGradient:
      "linear-gradient(180deg, #020617 0%, #091538 42%, #122961 76%, #1c3a73 100%)",
    shader: {
      skyTop: [0.008, 0.024, 0.095],
      skyMid: [0.038, 0.092, 0.245],
      skyHorizon: [0.095, 0.195, 0.410],
      cloudLit: [0.335, 0.455, 0.720],
      cloudShadow: [0.035, 0.068, 0.175],
      sunColor: [0.76, 0.88, 1.0],
      sunPos: [0.78, 0.76],
      starIntensity: 1.0,
      cloudDensity: 0.82,
    },
    carouselBg: "#020617",
    footer: {
      imageFilter: "brightness(0.46) contrast(1.12) saturate(0.85) hue-rotate(8deg)",
      ambientWash:
        "linear-gradient(180deg, rgba(8,19,52,0.45) 0%, rgba(10,25,64,0.42) 50%, rgba(2,6,23,0.82) 100%)",
      nightLightsOpacity: 1,
      waterTint: "rgba(147, 197, 253, 0.42)",
      petalColor: "#fef08a",
      fireflies: true,
    },
  },
};
