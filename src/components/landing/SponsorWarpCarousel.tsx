"use client";

// Warp Carousel por Louis Studios, adaptado para las plataformas que impulsan S.I.G.A.

import * as React from "react";
import { SPONSORS, type SponsorItem } from "./siga-landing-data";

export interface SponsorWarpCarouselProps {
  sponsors?: SponsorItem[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  autoplay?: boolean;
  interval?: number;
  step?: number;
  background?: string;
  glow?: string;
  warp?: number;
  font?: string;
  seconds?: number;
  isDark?: boolean;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
}

const DEFAULT_FONT =
  '"Inter", "SF Pro Display", "SF Pro Text", -apple-system, BlinkMacSystemFont, system-ui, "Helvetica Neue", Arial, sans-serif';

/* ------------------------------------------------------------------ */
/* Geometry: measured from the reference and fitted frame by frame.    */
/* Stage units: the stage is 720 units wide; a card is 256 by 320.     */
/* ------------------------------------------------------------------ */

const CW = 256;
const CH = 320;
const CR = 10;
const FOCAL = 734.103;
const G = {
  qA: 0.46401,
  XLA: 165.774,
  zA: 35.354,
  psiA: 1.44638,
  a1: 1.31454,
  a2: 1.10948,
  qB: 0.74999,
  XB: 204.525,
  ZB: 355.405,
  bB: 0.69311,
  bE: 0.04614,
  vC: 203.134,
  aC: 229.26,
  kB: 0.01087,
  bP: 0.99129,
  qPR: 1.01828,
  bPL: 1.0092,
  qPL: 1.07139,
};

type Pose = [number, number, number];

function poseAt(q0: number): Pose {
  let q = q0;
  if (Math.abs(q) < 1) q -= G.kB * Math.sin(Math.PI * q) ** 2;
  const s = q < 0 ? -1 : 1;
  const a = Math.abs(q);
  const half = CW / 2;
  if (a <= G.qA) {
    const t = a / G.qA;
    const xl = -half + (G.XLA + half) * Math.pow(t, G.a1);
    const zl = G.zA * t ** 4;
    const psi = G.psiA * Math.pow(t, G.a2);
    return [s * (xl + half * Math.cos(psi)), zl + half * Math.sin(psi), s * psi];
  }
  const dXL = ((G.XLA + half) * G.a1) / G.qA;
  const dZL = (G.zA * 4) / G.qA;
  const dps = (G.psiA * G.a2) / G.qA;
  let Hx: number;
  let Hz: number;
  if (a <= G.qB) {
    const L = G.qB - G.qA;
    const t = (a - G.qA) / L;
    const hx = G.XLA + CW * Math.cos(G.psiA);
    const hz = G.zA + CW * Math.sin(G.psiA);
    const dhx = dXL - CW * Math.sin(G.psiA) * dps;
    const dhz = dZL + CW * Math.cos(G.psiA) * dps;
    const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
    const h10 = t ** 3 - 2 * t ** 2 + t;
    const h01 = -2 * t ** 3 + 3 * t ** 2;
    const h11 = t ** 3 - t ** 2;
    Hx = h00 * hx + h10 * L * dhx * G.bB + h01 * G.XB + h11 * L * G.vC * G.bE;
    Hz = h00 * hz + h10 * L * dhz * G.bB + h01 * G.ZB;
  } else {
    const d = a - G.qB;
    Hx = G.XB + G.vC * d + G.aC * d * d;
    Hz = G.ZB;
  }
  const qP = s < 0 ? G.qPL : G.qPR;
  const bP = s < 0 ? G.bPL : G.bP;
  const LP = qP - G.qA;
  const tp = Math.min(1, (a - G.qA) / LP);
  const psi =
    (2 * tp ** 3 - 3 * tp ** 2 + 1) * G.psiA +
    (tp ** 3 - 2 * tp ** 2 + tp) * LP * dps * bP +
    (-2 * tp ** 3 + 3 * tp ** 2) * Math.PI;
  return [s * (Hx - half * Math.cos(psi)), Hz - half * Math.sin(psi), s * psi];
}

/* Spin curve: ring progress over one autoplay step, in reference frames (30 fps). */
const TK = [
  0, 3, 6, 8, 10, 11, 12, 13, 14, 16, 18, 21, 25, 30, 36, 45, 55, 70, 88, 110,
];
const TB = [
  0, 0.02175, 0.12069, 0.22549, 0.35493, 0.43254, 0.51436, 0.5952, 0.6751,
  0.83199, 0.9709, 1.12669, 1.27958, 1.40975, 1.53561, 1.68385, 1.79183,
  1.89191, 1.95233, 2,
];
const DRIFT = 0.06511;
const REST_PHASE = 81.828;
const STEP_FRAMES = 110;

const SLOPES = (() => {
  const n = TK.length;
  const h = TK.slice(1).map((x, i) => x - TK[i]);
  const dl = h.map((hi, i) => (TB[i + 1] - TB[i]) / hi);
  const d = new Array<number>(n).fill(0);
  for (let k = 1; k < n - 1; k++) {
    if (dl[k - 1] * dl[k] <= 0) d[k] = 0;
    else {
      const w1 = 2 * h[k] + h[k - 1];
      const w2 = h[k] + 2 * h[k - 1];
      d[k] = (w1 + w2) / (w1 / dl[k - 1] + w2 / dl[k]);
    }
  }
  const v = (dl[0] + dl[n - 2]) / 2;
  d[0] = v;
  d[n - 1] = v;
  return d;
})();

function spin(frames: number): number {
  if (frames <= 0) return 0;
  if (frames >= STEP_FRAMES) return 1;
  let i = 0;
  while (i < TK.length - 2 && frames > TK[i + 1]) i++;
  const h = TK[i + 1] - TK[i];
  const t = (frames - TK[i]) / h;
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
  const h10 = t ** 3 - 2 * t ** 2 + t;
  const h01 = -2 * t ** 3 + 3 * t ** 2;
  const h11 = t ** 3 - t ** 2;
  return (
    (h00 * TB[i] +
      h10 * h * SLOPES[i] +
      h01 * TB[i + 1] +
      h11 * h * SLOPES[i + 1]) /
    2
  );
}

function spinN(frames: number, n: number): number {
  if (n <= STEP_FRAMES + 0.5)
    return spin((frames * STEP_FRAMES) / Math.max(1, n));
  const knee = 80;
  if (frames <= knee) return spin(frames);
  return spin(
    knee + ((frames - knee) * (STEP_FRAMES - knee)) / (n - knee)
  );
}

const LEAD = (STEP_FRAMES - REST_PHASE) / 30;

function autoplayProgress(
  t: number,
  start: number,
  step: number,
  interval: number
): number {
  if (t < LEAD) return start - step + DRIFT + step * spin(REST_PHASE + t * 30);
  const k = Math.floor((t - LEAD) / interval);
  const tau = (t - LEAD - k * interval) * 30;
  return start + k * step + DRIFT + step * spinN(tau, interval * 30);
}

/* ------------------------------------------------------------------ */
/* Colour helpers                                                      */
/* ------------------------------------------------------------------ */

function parseColor(
  c: string,
  fallback: [number, number, number] = [0, 0, 0]
): [number, number, number] {
  const s = (c || "").trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    let h = m[1];
    if (h.length <= 4)
      h = h
        .split("")
        .map((x) => x + x)
        .join("");
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const p = m[1]
      .split(/[ ,/]+/)
      .filter(Boolean)
      .map((x) => parseFloat(x));
    return [p[0] || 0, p[1] || 0, p[2] || 0];
  }
  if (typeof document !== "undefined" && s) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const cx = cv.getContext("2d");
    if (cx) {
      cx.fillStyle = s;
      cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2]];
    }
  }
  return fallback;
}

function rgba(c: [number, number, number], a: number) {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
}

/* ------------------------------------------------------------------ */
/* Card painter                                                        */
/* ------------------------------------------------------------------ */

function bspline(t: number, out: number[]) {
  const it = 1 - t;
  out[0] = (it * it * it) / 6;
  out[1] = (3 * t * t * t - 6 * t * t + 4) / 6;
  out[2] = (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6;
  out[3] = (t * t * t) / 6;
}

function meshGrid(mesh: string[] | undefined): [number, number, number][] {
  const fallback = ["#1d1d3a", "#3b2f8f", "#2a6fd6", "#0d0d24"];
  const src = mesh && mesh.length ? mesh : fallback;
  const cols = src.map((c) => parseColor(c));
  const out: [number, number, number][] = [];
  for (let j = 0; j < 7; j++) {
    for (let i = 0; i < 6; i++) {
      if (cols.length === 42) out.push(cols[j * 6 + i]);
      else {
        const k = Math.min(
          cols.length - 1,
          Math.round(((j * 6 + i) / 41) * (cols.length - 1))
        );
        out.push(cols[k]);
      }
    }
  }
  return out;
}

function paintMesh(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mesh: string[] | undefined
) {
  const grid = meshGrid(mesh);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const wx = new Float32Array(w * 4);
  const ix = new Int32Array(w * 4);
  const tmp = [0, 0, 0, 0];
  for (let x = 0; x < w; x++) {
    const u = ((x + 0.5) / w) * 5;
    const i = Math.floor(u);
    bspline(u - i, tmp);
    for (let k = 0; k < 4; k++) {
      wx[x * 4 + k] = tmp[k];
      ix[x * 4 + k] = Math.min(5, Math.max(0, i - 1 + k));
    }
  }
  const row = new Float32Array(6 * 3);
  let seed = 1234567;
  for (let y = 0; y < h; y++) {
    const v = ((y + 0.5) / h) * 6;
    const j = Math.floor(v);
    bspline(v - j, tmp);
    row.fill(0);
    for (let k = 0; k < 4; k++) {
      const jj = Math.min(6, Math.max(0, j - 1 + k));
      const wy = tmp[k];
      for (let i = 0; i < 6; i++) {
        const c = grid[jj * 6 + i];
        row[i * 3] += c[0] * wy;
        row[i * 3 + 1] += c[1] * wy;
        row[i * 3 + 2] += c[2] * wy;
      }
    }
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < 4; k++) {
        const wgt = wx[x * 4 + k];
        const i3 = ix[x * 4 + k] * 3;
        r += row[i3] * wgt;
        g += row[i3 + 1] * wgt;
        b += row[i3 + 2] * wgt;
      }
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = (seed / 0x7fffffff - 0.5) * 1.6;
      const o = (y * w + x) * 4;
      d[o] = r + n;
      d[o + 1] = g + n;
      d[o + 2] = b + n;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function fontStr(weight: number, px: number, family: string) {
  return `${weight} ${px}px ${family}`;
}

function sizeForCap(
  ctx: CanvasRenderingContext2D,
  weight: number,
  family: string,
  cap: number,
  sample = "0"
) {
  ctx.font = fontStr(weight, 100, family);
  const m = ctx.measureText(sample);
  const asc = m.actualBoundingBoxAscent || 71;
  return (cap / asc) * 100;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines - 1) {
        let tail = words.slice(i).join(" ");
        while (ctx.measureText(tail).width > maxWidth && tail.length > 4) {
          tail = `${tail.slice(0, -2)}…`;
        }
        lines.push(tail);
        return lines;
      }
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function paintCard(
  cv: HTMLCanvasElement,
  card: SponsorItem,
  family: string,
  images: Map<string, HTMLImageElement>
) {
  const w = cv.width;
  const h = cv.height;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const k = w / CW;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  paintMesh(ctx, w, h, card.mesh);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.textBaseline = "alphabetic";

  const white: [number, number, number] = [255, 255, 255];
  const accent = parseColor(card.accent || "#ffffff");
  const detail = card.detail;

  // Velo central sutil para garantizar contraste del logotipo, nombre y descripción sobre cualquier malla
  const scrim = ctx.createRadialGradient(128, 152, 8, 128, 152, 148);
  scrim.addColorStop(0, "rgba(2, 6, 23, 0.34)");
  scrim.addColorStop(0.65, "rgba(2, 6, 23, 0.16)");
  scrim.addColorStop(1, "rgba(2, 6, 23, 0)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, CW, CH);

  // Encabezado superior izquierdo (categoría y programa)
  const headPx = sizeForCap(ctx, 300, family, 7.5, "H");
  ctx.font = fontStr(300, headPx, family);
  ctx.fillStyle = rgba(white, 0.84);
  ctx.fillText(card.category, 17, 34);
  ctx.fillStyle = rgba(accent, 0.9);
  ctx.fillText(card.programTag, 17, 48);

  // Detalle procedural de fondo integrado sin tapar el bloque central
  if (detail === "ring") {
    const cx0 = 128;
    const cy0 = 152;
    for (let i = 0; i < 132; i++) {
      const a = (i / 132) * Math.PI * 2 - Math.PI / 2;
      const seedLen =
        0.5 + 0.5 * Math.sin(i * 12.9898) * Math.sin(i * 4.1414 + 1.3);
      const top = 0.5 + 0.5 * Math.cos(a + Math.PI / 2);
      const len = 3.5 + 4.0 * Math.abs(seedLen) + 1.5 * top;
      const fade = 0.12 + 0.28 * top * top;
      ctx.strokeStyle = rgba(accent, fade);
      ctx.lineWidth = 0.9 + 0.5 * top;
      const r1 = 84;
      ctx.beginPath();
      ctx.moveTo(cx0 + Math.cos(a) * r1, cy0 + Math.sin(a) * r1);
      ctx.lineTo(
        cx0 + Math.cos(a) * (r1 + len),
        cy0 + Math.sin(a) * (r1 + len)
      );
      ctx.stroke();
    }
  } else if (detail === "slider") {
    const pct = Math.max(
      0.22,
      Math.min(0.95, (parseFloat(card.value) || 75) / 100)
    );
    const xa = 24;
    const xb = 232;
    const y = 256;
    const kx = xa + 4 + (xb - xa - 8) * pct * 0.86;
    const lg = ctx.createLinearGradient(xa, 0, xb, 0);
    lg.addColorStop(0, rgba(accent, 0.14));
    lg.addColorStop(
      Math.max(0.01, (kx - xa) / (xb - xa)),
      rgba(accent, 0.72)
    );
    lg.addColorStop(1, rgba(accent, 0.3));
    ctx.fillStyle = lg;
    ctx.fillRect(xa, y - 0.6, xb - xa, 1.2);
    ctx.save();
    ctx.shadowColor = rgba(accent, 0.9);
    ctx.shadowBlur = 8 * k;
    ctx.fillStyle = rgba(white, 0.95);
    ctx.beginPath();
    ctx.arc(kx, y, 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const lab = card.labels || [];
    const lpx = sizeForCap(ctx, 400, family, 5.0, "H");
    ctx.font = fontStr(400, lpx, family);
    ctx.fillStyle = rgba(white, 0.58);
    if (lab[0]) ctx.fillText(lab[0], xa, 268);
    if (lab[1]) {
      ctx.textAlign = "right";
      ctx.fillText(lab[1], xb, 268);
      ctx.textAlign = "left";
    }
  } else if (detail === "wave") {
    ctx.strokeStyle = rgba(white, 0.25);
    ctx.lineWidth = 0.85;
    const plus = (px: number, py: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(px - r, py);
      ctx.lineTo(px + r, py);
      ctx.moveTo(px, py - r);
      ctx.lineTo(px, py + r);
      ctx.stroke();
    };
    plus(27, 152, 3);
    plus(229, 152, 3);
    for (let i = 0; i < 56; i++) {
      const x = 43 + i * 3;
      const r1 = Math.abs(Math.sin(i * 1.7 + 0.4) * Math.cos(i * 0.53));
      const hh = 1.2 + 4.5 * r1;
      const mark = i === 28;
      ctx.fillStyle = mark ? rgba(accent, 0.9) : rgba(white, 0.26);
      ctx.fillRect(
        x,
        256 - (mark ? 6 : hh),
        mark ? 1.4 : 0.9,
        mark ? 12 : hh * 2
      );
    }
  } else if (detail === "cross") {
    ctx.fillStyle = rgba(white, 0.14);
    ctx.fillRect(127.6, 64, 0.8, 184);
    ctx.fillRect(18, 151.6, 220, 0.8);
    ctx.strokeStyle = rgba(accent, 0.35);
    ctx.lineWidth = 0.8;
    const cornerPlus = (px: number, py: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(px - r, py);
      ctx.lineTo(px + r, py);
      ctx.moveTo(px, py - r);
      ctx.lineTo(px, py + r);
      ctx.stroke();
    };
    cornerPlus(24, 72, 2.5);
    cornerPlus(232, 240, 2.5);
  }

  // Bloque central: Logotipo o mención compatible según Brand Guidelines de cada plataforma (sin sombras sobre logos)
  const logoImg = images.get(card.cardLogoSrc);
  ctx.save();
  if (card.id === "google-workspace") {
    // Regla de marca Google: en sitios de terceros se usa referencia textual ("Compatible con Google Workspace™") sin el ícono G corporativo
    ctx.strokeStyle = rgba(white, 0.28);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(36, 89, 184, 46, 23);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    const subPx = sizeForCap(ctx, 400, family, 5.4, "H");
    ctx.font = fontStr(400, subPx, family);
    ctx.fillStyle = rgba(white, 0.72);
    ctx.fillText("Compatible con", 128, 105);

    const tagPx = sizeForCap(ctx, 500, family, 7.8, "H");
    ctx.font = fontStr(500, tagPx, family);
    ctx.fillStyle = rgba(white, 0.98);
    ctx.fillText("Google Workspace™", 128, 121);
    ctx.textAlign = "left";
  } else if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    if (card.id === "figma") {
      // El SVG oficial de Figma incluye margen de resguardo en su viewBox
      const th = 56;
      const tw = th * (logoImg.naturalWidth / logoImg.naturalHeight);
      ctx.drawImage(logoImg, 128 - tw / 2, 112 - th / 2, tw, th);
    } else if (card.logoBadge) {
      // Badge oficial "Protected by Cloudflare" intacto sin sombras ni alteraciones
      const maxW = 156;
      const maxH = 46;
      const scale = Math.min(
        maxW / logoImg.naturalWidth,
        maxH / logoImg.naturalHeight
      );
      const dw = logoImg.naturalWidth * scale;
      const dh = logoImg.naturalHeight * scale;
      ctx.drawImage(logoImg, 128 - dw / 2, 112 - dh / 2, dw, dh);
    } else {
      const maxW = 152;
      const maxH = 40;
      const scale = Math.min(
        maxW / logoImg.naturalWidth,
        maxH / logoImg.naturalHeight
      );
      const dw = logoImg.naturalWidth * scale;
      const dh = logoImg.naturalHeight * scale;
      ctx.drawImage(logoImg, 128 - dw / 2, 112 - dh / 2, dw, dh);
    }
  }
  ctx.restore();

  // Nombre de la empresa centrado (y = 168)
  const namePx = sizeForCap(ctx, 500, family, 14.5, "H");
  ctx.font = fontStr(500, namePx, family);
  const nw = ctx.measureText(card.name).width;
  const n1 = parseColor(card.numeral[1] || card.accent || "#ffffff");
  const nameGrad = ctx.createLinearGradient(
    128 - Math.max(nw, 1) / 2,
    0,
    128 + Math.max(nw, 1) / 2,
    0
  );
  nameGrad.addColorStop(0, "#ffffff");
  nameGrad.addColorStop(1, rgba(n1, 1));

  ctx.save();
  ctx.shadowColor = rgba(n1, 0.35);
  ctx.shadowBlur = 8 * k;
  ctx.fillStyle = nameGrad;
  ctx.textAlign = "center";
  ctx.fillText(card.name, 128, 168);
  ctx.restore();

  // Descripción corta centrada hasta 3 líneas (y = 192)
  const descPx = sizeForCap(ctx, 300, family, 6.8, "H");
  ctx.font = fontStr(300, descPx, family);
  const descLines = wrapTextLines(ctx, card.role, 212, 3);
  ctx.fillStyle = rgba(white, 0.88);
  ctx.textAlign = "center";
  descLines.forEach((ln, idx) => {
    ctx.fillText(ln, 128, 192 + idx * 13.5);
  });
  ctx.textAlign = "left";

  // Pie de tarjeta: etiqueta inferior + flecha
  ctx.font = fontStr(300, headPx, family);
  if (card.footer) {
    ctx.fillStyle = rgba(white, 0.8);
    ctx.fillText(card.footer, 17, 296);
  }
  ctx.textAlign = "right";
  ctx.fillStyle = rgba(accent, 0.9);
  ctx.fillText("↗", CW - 17, 296);
  ctx.textAlign = "left";
}

function glowShape(pose: Pose): [number, number, number] {
  const [px, pz, ps] = pose;
  const c = Math.cos(ps);
  const sn = Math.sin(ps);
  if (c <= 0.02) return [0, 1, 0];
  const A = px;
  const B = FOCAL + pz;
  const tNear = B - 0.5 * CW * Math.abs(sn);
  let m = 0;
  let mx = 0;
  let mxx = 0;
  for (let u = -360; u <= 360; u += 3) {
    const h = Math.exp(-((Math.abs(u - 9) / 138) ** 4));
    if (h < 0.003) continue;
    const k = u / 1.8 / FOCAL;
    const den = sn * k - c;
    if (Math.abs(den) < 1e-4) continue;
    const s = (A - B * k) / den;
    const t = B + s * sn;
    if (t < 4) continue;
    if ((u / 1.8 / FOCAL) * t * sn - t * c >= 0) continue;
    const dsdk = (B * c - A * sn) / (den * den);
    const soft = Math.min(Math.abs(dsdk / FOCAL) * 2.2, 40) + 0.5;
    const cov = Math.max(
      0,
      Math.min(1, (CW * 0.5 - Math.abs(s)) / soft + 0.5)
    );
    if (cov <= 0) continue;
    const near = Math.min(1, FOCAL / t);
    const rel = Math.exp(-((Math.max(t - tNear, 0) / 36) ** 1.5));
    const w = cov * near * near * rel * c * h;
    m += w;
    mx += w * u;
    mxx += w * u * u;
  }
  if (m < 0.5) return [0, 1, 0];
  const mu = mx / m;
  const sd = Math.sqrt(Math.max(1, mxx / m - mu * mu));
  const r = Math.max(6, sd / 0.581);
  return [mu, r, (m * 3) / (1.813 * r)];
}

/* ------------------------------------------------------------------ */
/* WebGL renderer                                                      */
/* ------------------------------------------------------------------ */

const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform vec2 uRes;
uniform float uUnit;
uniform vec4 uPose[8];
uniform vec3 uGlowCol[8];
uniform vec3 uGlowShape[8];
uniform vec3 uBg;
uniform float uWarp;
uniform float uMix;
out vec4 outColor;

const float F = ${FOCAL.toFixed(2)};
const float CW = ${CW.toFixed(1)};
const float CH = ${CH.toFixed(1)};
const float CR = ${CR.toFixed(1)};

float lensH(float a){
  if (a <= 232.0) return a;
  float k[9] = float[9](232.0, 238.0, 245.0, 253.0, 262.0, 275.0, 295.0, 325.0, 360.0);
  float d[9] = float[9](1.1759, 1.0671, 1.0156, 1.0965, 0.6487, 0.2700, -0.1991, -0.4782, -0.0318);
  float s = 232.0;
  for (int i = 0; i < 8; i++){
    if (a <= k[i]) break;
    float x = min(a, k[i+1]);
    float t = (x - k[i]) / (k[i+1] - k[i]);
    s += (x - k[i]) * mix(1.0, mix(d[i], d[i+1], t * 0.5), uWarp);
  }
  if (a > 360.0) s += (a - 360.0) * mix(1.0, d[8], uWarp);
  return s;
}
float lensS(float a){
  float t = clamp((a - 262.0) / 93.0, 0.0, 2.0);
  return 1.0 + uWarp * (0.42 * pow(t, 1.5) + 0.045 * smoothstep(320.0, 360.0, a));
}

float sdRound(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec4 shadeCard(vec4 pose, vec2 ps, float fx, float fy, out float depth){
  depth = 1e9;
  if (pose.w < 0.0) return vec4(0.0);
  float k = ps.x / F;
  float c = cos(pose.z), sn = sin(pose.z);
  float den = sn * k - c;
  if (abs(den) < 1e-5) return vec4(0.0);
  float A = pose.x, B = F + pose.y;
  float s = (A - B * k) / den;
  float t = B + s * sn;
  if (t < 4.0) return vec4(0.0);
  float y = t * ps.y / F;
  float dsdk = (B * c - A * sn) / (den * den);
  float fs = min(abs(dsdk / F) * fx, 48.0);
  float fyc = min(t / F * fy, 48.0);
  vec2 p = vec2(s, y);
  float d = sdRound(p, vec2(CW, CH) * 0.5, CR);
  vec2 q = abs(p) - vec2(CW, CH) * 0.5 + CR;
  vec2 n = q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  if (q.x > 0.0 && q.y > 0.0) n = normalize(q);
  float fp = length(vec2(fs * n.x, fyc * n.y)) + 1e-4;
  if (d > fp) return vec4(0.0);
  float cov = clamp(0.5 - d / fp, 0.0, 1.0);
  if (cov <= 0.0) return vec4(0.0);
  vec2 uv = vec2(s / CW + 0.5, 0.5 - y / CH);
  vec4 tex = textureGrad(uTex, vec3(uv, pose.w), vec2(fs / CW, 0.0), vec2(0.0, fyc / CH));
  depth = t;
  return vec4(tex.rgb, 1.0) * cov;
}

vec4 scene(vec2 ps, float fx, float fy, int base){
  vec4 col[4];
  float dep[4];
  for (int i = 0; i < 4; i++) col[i] = shadeCard(uPose[base + i], ps, fx, fy, dep[i]);
  for (int i = 0; i < 3; i++)
    for (int j = 0; j < 3; j++)
      if (j < 3 - i && dep[j] > dep[j+1]) {
        float td = dep[j]; dep[j] = dep[j+1]; dep[j+1] = td;
        vec4 tc = col[j]; col[j] = col[j+1]; col[j+1] = tc;
      }
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 4; i++) acc += (1.0 - acc.a) * col[i];
  return acc;
}

vec4 glowAt(vec2 pu, float halfH, int base){
  vec4 sum = vec4(0.0);
  float gH = min(halfH, 288.0);
  float dy = min(abs((gH - 11.0) - pu.y), abs(pu.y + (gH - 12.0)));
  if (dy > 40.0) return sum;
  for (int i = 0; i < 4; i++){
    vec3 sh = uGlowShape[base + i];
    if (sh.z <= 0.0) continue;
    float E = exp(-pow(abs(pu.x - sh.x) / sh.y, 4.0));
    if (E < 0.002) continue;
    float v = exp(-pow(dy / (18.5 * (0.45 + 0.55 * sqrt(E))), 3.0));
    float w = sh.z * E * v;
    sum += vec4(uGlowCol[base + i] * w, w);
  }
  return sum;
}

vec3 stage(vec2 pu, float halfH, int base){
  vec4 g = glowAt(pu, halfH, base);
  if (g.a <= 0.0) return uBg;
  float I = clamp(g.a, 0.0, 1.0);
  vec3 drop = uBg - g.rgb / g.a;
  return uBg - drop * pow(vec3(I), vec3(0.8, 1.6, 1.0));
}

vec3 render(vec2 pu, float halfH, int base){
  float au = min(abs(pu.x), 360.0);
  float px = 1.0 / uUnit;
  vec3 bg = stage(pu, halfH, base);
  if (au < 236.0 || uWarp <= 0.0) {
    vec4 c = scene(pu, px, px, base);
    return c.rgb + (1.0 - c.a) * bg;
  }
  float e = 0.064 * uWarp * smoothstep(275.0, 360.0, au);
  float S0 = lensS(au);
  float sg = pu.x < 0.0 ? -1.0 : 1.0;
  float blur = 1.0 + 30.0 * pow(smoothstep(240.0, 340.0, au), 1.5) * uWarp;
  float fyb = 1.0 + 15.0 * smoothstep(280.0, 352.0, au) * uWarp;
  float gain = 1.0 + 0.17 * smoothstep(285.0, 350.0, au) * uWarp;
  vec3 acc;
  for (int ch = 0; ch < 3; ch++){
    float off = uWarp * (ch == 0 ? -20.92 : (ch == 1 ? 0.0 : 11.91));
    float h = lensH(au) + off * smoothstep(289.8, 344.9, au);
    float h0 = lensH(au - 0.5) + off * smoothstep(289.8, 344.9, au - 0.5);
    float h1 = lensH(au + 0.5) + off * smoothstep(289.8, 344.9, au + 0.5);
    float fx = px * max(abs(h1 - h0), 0.02) * blur;
    float S = S0 * (ch == 0 ? 1.0 + e : (ch == 1 ? 1.0 : 1.0 - e));
    vec4 c = scene(vec2(sg * h, pu.y / S), fx, px / S * fyb, base);
    c.rgb = min(c.rgb * gain, vec3(c.a));
    acc[ch] = (c.rgb + (1.0 - c.a) * bg)[ch];
  }
  return acc;
}

void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 pu = (fc - 0.5 * uRes) / uUnit;
  float halfH = 0.5 * uRes.y / uUnit;
  vec3 col = render(pu, halfH, 0);
  if (uMix > 0.0) col = mix(col, render(pu, halfH, 4), uMix);
  outColor = vec4(col, 1.0);
}`;

interface GLState {
  gl: WebGL2RenderingContext;
  prog: WebGLProgram;
  buf: WebGLBuffer | null;
  tex: WebGLTexture;
  loc: Record<string, WebGLUniformLocation | null>;
  layers: number;
  texW: number;
}

function createGL(canvas: HTMLCanvasElement): GLState | null {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      gl.deleteShader(s);
      return null;
    }
    return s;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT);
  const fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  if (!tex) {
    if (buf) gl.deleteBuffer(buf);
    gl.deleteProgram(prog);
    return null;
  }
  const loc: Record<string, WebGLUniformLocation | null> = {};
  for (const n of [
    "uTex",
    "uRes",
    "uUnit",
    "uPose",
    "uGlowCol",
    "uGlowShape",
    "uBg",
    "uWarp",
    "uMix",
  ]) {
    loc[n] = gl.getUniformLocation(prog, n);
  }
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  (tex as unknown as { aniso: unknown }).aniso = aniso;
  return { gl, prog, buf, tex, loc, layers: 0, texW: 0 };
}

function uploadCards(st: GLState, canvases: HTMLCanvasElement[]) {
  const { gl, tex } = st;
  if (!canvases.length) return;
  const w = canvases[0].width;
  const h = canvases[0].height;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texImage3D(
    gl.TEXTURE_2D_ARRAY,
    0,
    gl.RGBA8,
    w,
    h,
    canvases.length,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null
  );
  canvases.forEach((cv, i) => {
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      0,
      0,
      i,
      w,
      h,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      cv
    );
  });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(
    gl.TEXTURE_2D_ARRAY,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR
  );
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const an = (
    tex as unknown as { aniso: { TEXTURE_MAX_ANISOTROPY_EXT: number } | null }
  ).aniso;
  if (an)
    gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  st.layers = canvases.length;
  st.texW = w;
}

/* ------------------------------------------------------------------ */
/* Canvas 2D fallback                                                  */
/* ------------------------------------------------------------------ */

function drawFallback(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  unit: number,
  poses: { pose: Pose; layer: number }[],
  canvases: HTMLCanvasElement[],
  bg: string,
  glows: [number, number, number][]
) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const gH = Math.min(h / 2 / unit, 288);
  for (const p of poses) {
    if (p.layer < 0) continue;
    const [mu, r, amp] = glowShape(p.pose);
    const a = Math.min(1, amp) * 0.9;
    if (a < 0.01) continue;
    const rx = r * 1.35 * unit;
    const col = glows[p.layer] || [127, 208, 240];
    const rgb = `${col[0]}, ${col[1]}, ${col[2]}`;
    for (const yy of [
      h / 2 - (gH - 11) * unit,
      h / 2 + (gH - 12) * unit,
    ]) {
      ctx.save();
      ctx.translate(w / 2 + mu * unit, yy);
      ctx.scale(1, (20 * unit) / rx);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0, `rgba(${rgb}, ${a})`);
      rg.addColorStop(0.55, `rgba(${rgb}, ${a * 0.55})`);
      rg.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = rg;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    }
  }
  const proj = (X: number, Zb: number, Y: number) => {
    const D = FOCAL + Zb;
    return [
      w / 2 + ((X * FOCAL) / D) * unit,
      h / 2 - ((Y * FOCAL) / D) * unit,
    ];
  };
  const items = poses
    .filter((p) => p.layer >= 0)
    .map((p) => ({ ...p, depth: p.pose[1] }))
    .sort((a, b) => b.depth - a.depth);
  const strips = 32;
  const eps = 1.5 / Math.max(unit, 0.25);
  const half = CW / 2;
  const edgeY = (sv: number) => {
    const dx = Math.abs(sv) - (half - CR);
    if (dx <= 0) return CH / 2;
    return (
      CH / 2 - CR + Math.sqrt(Math.max(0, CR * CR - Math.min(dx, CR) ** 2))
    );
  };
  for (const it of items) {
    const [cx, zb, psi] = it.pose;
    const cv = canvases[it.layer];
    if (!cv) continue;
    const tpu = cv.width / CW;
    const cs = Math.cos(psi);
    const sn = Math.sin(psi);
    const at = (sv: number, y: number) => proj(cx + sv * cs, zb + sv * sn, y);
    for (let i = 0; i < strips; i++) {
      const s0 = -half + (CW * i) / strips - (i > 0 ? eps : 0);
      const s1 = -half + (CW * (i + 1)) / strips + (i < strips - 1 ? eps : 0);
      if (FOCAL + zb + s0 * sn < 10 || FOCAL + zb + s1 * sn < 10) continue;
      const n =
        Math.abs(s0) > half - CR - 1 || Math.abs(s1) > half - CR - 1 ? 6 : 1;
      ctx.save();
      ctx.beginPath();
      for (let k = 0; k <= n; k++) {
        const sv = Math.max(-half, Math.min(half, s0 + ((s1 - s0) * k) / n));
        const pt = at(sv, edgeY(sv));
        if (k === 0) ctx.moveTo(pt[0], pt[1]);
        else ctx.lineTo(pt[0], pt[1]);
      }
      for (let k = n; k >= 0; k--) {
        const sv = Math.max(-half, Math.min(half, s0 + ((s1 - s0) * k) / n));
        const pt = at(sv, -edgeY(sv));
        ctx.lineTo(pt[0], pt[1]);
      }
      ctx.closePath();
      ctx.clip();
      const sm = (s0 + s1) / 2;
      const tl = at(s0, CH / 2);
      const tr = at(s1, CH / 2);
      const mt = at(sm, CH / 2);
      const mb = at(sm, -CH / 2);
      const sx0 = (s0 + half) * tpu;
      const sw = (s1 - s0) * tpu;
      const ov = 1.025;
      const a = (tr[0] - tl[0]) / sw;
      const b = (tr[1] - tl[1]) / sw;
      const c = ((mb[0] - mt[0]) / cv.height) * ov;
      const d = ((mb[1] - mt[1]) / cv.height) * ov;
      const smx = (sm + half) * tpu;
      const ox = (mt[0] + mb[0]) / 2 - a * smx - c * (cv.height / 2);
      const oy = (mt[1] + mb[1]) / 2 - b * smx - d * (cv.height / 2);
      ctx.setTransform(a, b, c, d, ox, oy);
      const x0 = Math.max(0, sx0 - 1);
      const x1 = Math.min(cv.width, sx0 + sw + 1);
      ctx.drawImage(cv, x0, 0, x1 - x0, cv.height, x0, 0, x1 - x0, cv.height);
      ctx.restore();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

function usePrefersReducedMotion() {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

interface Live {
  P: number;
  from: number;
  to: number;
  t0: number;
  n: number;
  v: number;
  mode: "rest" | "spin" | "drag" | "spring" | "fade";
  nextAuto: number;
  autoPending: boolean;
  fadeFrom: number;
  fadeT0: number;
  dragX: number;
  dragP: number;
  downX: number;
  moved: boolean;
  lastT: number;
  visible: boolean;
  hiddenAt: number;
}

export function SponsorWarpCarousel({
  sponsors = SPONSORS,
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplay = true,
  interval = 3.6667,
  step = 1,
  background = "#efefef",
  glow,
  warp = 1,
  font = DEFAULT_FONT,
  seconds,
  isDark = false,
  ariaLabel = "Carrusel 3D de plataformas tecnológicas",
  className,
  style,
}: SponsorWarpCarouselProps) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();

  const list = React.useMemo(() => {
    const src = sponsors && sponsors.length ? sponsors : SPONSORS;
    const out: SponsorItem[] = [];
    while (out.length < 4 && src.length > 0) out.push(...src);
    return out;
  }, [sponsors]);

  const realCount = sponsors && sponsors.length ? sponsors.length : SPONSORS.length;
  const N = list.length;
  const stepN = Math.max(1, Math.round(step));
  const gap = Math.max(0.5, interval);

  const controlled = index !== undefined;
  const [inner, setInner] = React.useState(defaultIndex);
  const current = controlled ? (index as number) : inner;
  const startIdx = React.useRef(current).current;

  const live = React.useRef<Live>({
    P: current,
    from: current,
    to: current,
    t0: 0,
    n: STEP_FRAMES,
    v: 0,
    mode: "rest",
    nextAuto: Infinity,
    autoPending: false,
    fadeFrom: current,
    fadeT0: 0,
    dragX: 0,
    dragP: 0,
    downX: 0,
    moved: false,
    lastT: 0,
    visible: true,
    hiddenAt: 0,
  });

  const propsRef = React.useRef({
    onIndexChange,
    controlled,
    autoplay,
    gap,
    stepN,
    seconds,
    reduced,
    realCount,
    bgCss: background,
    bg: parseColor(background, isDark ? [5, 11, 26] : [239, 239, 239]),
    glowOverride: glow ? parseColor(glow) : null,
    warp,
  });
  propsRef.current = {
    onIndexChange,
    controlled,
    autoplay,
    gap,
    stepN,
    seconds,
    reduced,
    realCount,
    bgCss: background,
    bg: parseColor(background, isDark ? [5, 11, 26] : [239, 239, 239]),
    glowOverride: glow ? parseColor(glow) : null,
    warp,
  };

  const handles = React.useRef<{ kick: () => void; draw: () => void }>({
    kick: () => {},
    draw: () => {},
  });

  const lastIndex = React.useRef(current);
  const request = React.useCallback((next: number) => {
    const p = propsRef.current;
    if (p.onIndexChange) p.onIndexChange(mod(next, p.realCount));
    if (!p.controlled) setInner(next);
  }, []);

  React.useEffect(() => {
    const L = live.current;
    const prev = lastIndex.current;
    lastIndex.current = current;
    if (prev === current) return;

    const fromAuto = L.autoPending;
    L.autoPending = false;

    let delta = fromAuto ? propsRef.current.stepN : current - prev;
    if (
      !fromAuto &&
      propsRef.current.controlled &&
      Math.abs(delta) > realCount / 2
    ) {
      delta -= Math.sign(delta) * realCount;
    }

    const now = performance.now() / 1000;
    if (propsRef.current.reduced) {
      L.fadeFrom = L.P;
      L.P = Math.round(L.P) + delta;
      L.mode = "fade";
      L.fadeT0 = now;
    } else if (L.mode !== "spring") {
      const base = Math.round(L.P - DRIFT) + delta;
      L.from = L.P;
      L.to = base + DRIFT;
      L.t0 = now;
      L.n = fromAuto ? propsRef.current.gap * 30 : STEP_FRAMES;
      L.mode = "spin";
    }
    if (!fromAuto) L.nextAuto = now + propsRef.current.gap;
    handles.current.kick();
  }, [current, realCount]);

  React.useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas || N === 0) return;

    let gls: GLState | null = createGL(canvas);
    let ctx2d: CanvasRenderingContext2D | null = null;
    if (!gls) ctx2d = canvas.getContext("2d");

    let cardCanvases: HTMLCanvasElement[] = [];
    let texW = 0;
    let raf = 0;
    let disposed = false;
    const loadedImages = new Map<string, HTMLImageElement>();

    const paintAll = (w: number) => {
      if (w <= 0) return;
      cardCanvases = list.map((card) => {
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = Math.round((w * CH) / CW);
        paintCard(cv, card, font, loadedImages);
        return cv;
      });
      texW = w;
      if (gls) uploadCards(gls, cardCanvases);
    };

    const poseSet = (P: number) => {
      const ids = Array.from({ length: N }, (_, c) => ({
        c,
        q: mod(c - P + N / 2, N) - N / 2,
      }))
        .sort((a, b) => Math.abs(a.q) - Math.abs(b.q))
        .slice(0, 4);
      return ids.map(({ c, q }) =>
        Math.abs(q) > 2.05
          ? { pose: [0, 0, 0] as Pose, layer: -1 }
          : { pose: poseAt(q), layer: c }
      );
    };

    const L = live.current;
    const progressAt = (now: number) => {
      const p = propsRef.current;
      if (p.seconds !== undefined) {
        if (p.reduced) {
          const k =
            p.seconds < LEAD ? 0 : Math.floor((p.seconds - LEAD) / p.gap) + 1;
          return { P: startIdx + k * p.stepN, Pb: 0, mix: 0 };
        }
        return {
          P: autoplayProgress(p.seconds, startIdx, p.stepN, p.gap),
          Pb: 0,
          mix: 0,
        };
      }
      if (L.mode === "spin") {
        const f = (now - L.t0) * 30;
        L.P = L.from + (L.to - L.from) * spinN(f, L.n);
        if (f >= L.n) L.mode = "rest";
      } else if (L.mode === "spring") {
        const dt = Math.min(0.034, Math.max(0, now - L.lastT));
        L.lastT = now;
        const sub = 4;
        for (let i = 0; i < sub; i++) {
          const acc = -60 * (L.P - L.to) - 13 * L.v;
          L.v += (acc * dt) / sub;
          L.P += (L.v * dt) / sub;
        }
        if (Math.abs(L.P - L.to) < 4e-4 && Math.abs(L.v) < 3e-3) {
          L.P = L.to;
          L.v = 0;
          L.mode = "rest";
        }
      } else if (L.mode === "fade") {
        const m = Math.min(1, (now - L.fadeT0) / 0.45);
        if (m >= 1) L.mode = "rest";
        return { P: L.P, Pb: L.fadeFrom, mix: 1 - m * m * (3 - 2 * m) };
      }
      return { P: L.P, Pb: 0, mix: 0 };
    };

    const poseArr = new Float32Array(32);
    const glowArr = new Float32Array(24);
    const shapeArr = new Float32Array(24);
    const baseGlowCols = list.map((c) => parseColor(c.glow || "#7fd0f0"));

    const draw = (now: number) => {
      if (disposed) return;
      const { bg, bgCss, glowOverride, warp: wrp } = propsRef.current;
      const glowCols = glowOverride
        ? baseGlowCols.map(() => glowOverride)
        : baseGlowCols;
      const fill = (set: { pose: Pose; layer: number }[], off: number) => {
        set.forEach((s, i) => {
          const j = off + i;
          poseArr[j * 4] = s.pose[0];
          poseArr[j * 4 + 1] = s.pose[1];
          poseArr[j * 4 + 2] = s.pose[2];
          poseArr[j * 4 + 3] = s.layer;
          const gc = s.layer >= 0 ? glowCols[s.layer] : [255, 255, 255];
          glowArr[j * 3] = gc[0] / 255;
          glowArr[j * 3 + 1] = gc[1] / 255;
          glowArr[j * 3 + 2] = gc[2] / 255;
          const gs = s.layer >= 0 ? glowShape(s.pose) : [0, 1, 0];
          shapeArr[j * 3] = gs[0];
          shapeArr[j * 3 + 1] = gs[1];
          shapeArr[j * 3 + 2] = gs[2];
        });
      };

      const { P, Pb, mix } = progressAt(now);
      const setA = poseSet(P);
      if (gls) {
        const { gl, prog, loc } = gls;
        gl.viewport(0, 0, W, H);
        gl.useProgram(prog);
        fill(setA, 0);
        if (mix > 0) fill(poseSet(Pb), 4);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, gls.tex);
        gl.uniform1i(loc.uTex, 0);
        gl.uniform2f(loc.uRes, W, H);
        gl.uniform1f(loc.uUnit, unit);
        gl.uniform4fv(loc.uPose, poseArr);
        gl.uniform3fv(loc.uGlowCol, glowArr);
        gl.uniform3fv(loc.uGlowShape, shapeArr);
        gl.uniform3f(loc.uBg, bg[0] / 255, bg[1] / 255, bg[2] / 255);
        gl.uniform1f(loc.uWarp, Math.max(0, Math.min(1, wrp)));
        gl.uniform1f(loc.uMix, mix);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else if (ctx2d) {
        drawFallback(ctx2d, W, H, unit, setA, cardCanvases, bgCss, glowCols);
        if (mix > 0) {
          ctx2d.globalAlpha = mix;
          drawFallback(
            ctx2d,
            W,
            H,
            unit,
            poseSet(Pb),
            cardCanvases,
            bgCss,
            glowCols
          );
          ctx2d.globalAlpha = 1;
        }
      }
    };

    let W = 0;
    let H = 0;
    let unit = 1;
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(2, Math.round(r.width * dpr));
      H = Math.max(2, Math.round(r.height * dpr));
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
      unit = Math.min(W / 720, H / 440);
      const want = Math.min(1024, Math.max(256, Math.round(CW * unit * 1.25)));
      if (want !== texW) paintAll(want);
    };

    // Precarga de logos oficiales para incrustación en esquina superior derecha de la textura
    const urls = new Set<string>();
    list.forEach((s) => {
      if (s.cardLogoSrc) urls.add(s.cardLogoSrc);
    });
    let imgsLoaded = 0;
    const totalUrls = urls.size;
    urls.forEach((src) => {
      const img = new window.Image();
      img.decoding = "async";
      img.onload = () => {
        loadedImages.set(src, img);
        imgsLoaded += 1;
        if (
          !disposed &&
          texW > 0 &&
          (imgsLoaded === totalUrls || imgsLoaded % 2 === 0)
        ) {
          paintAll(texW);
          draw(performance.now() / 1000);
        }
      };
      img.onerror = () => {
        imgsLoaded += 1;
      };
      img.src = src;
    });

    const loop = () => {
      raf = 0;
      if (disposed || !L.visible) return;
      const now = performance.now() / 1000;
      const p = propsRef.current;
      if (
        p.seconds === undefined &&
        p.autoplay &&
        L.mode !== "drag" &&
        L.mode !== "spring" &&
        now >= L.nextAuto
      ) {
        L.nextAuto = Math.max(L.nextAuto + p.gap, now + p.gap * 0.5);
        L.autoPending = true;
        request(lastIndex.current + p.stepN);
      }
      draw(now);
      const busy =
        p.seconds === undefined && (L.mode !== "rest" || p.autoplay);
      if (busy) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf && !disposed && L.visible) raf = requestAnimationFrame(loop);
    };
    handles.current = { kick, draw: () => draw(performance.now() / 1000) };

    const t0 = performance.now() / 1000;
    if (
      propsRef.current.autoplay &&
      !propsRef.current.reduced &&
      propsRef.current.seconds === undefined
    ) {
      L.from = current - propsRef.current.stepN + DRIFT;
      L.to = current + DRIFT;
      L.t0 = t0 - REST_PHASE / 30;
      L.n = STEP_FRAMES;
      L.mode = "spin";
      L.P = L.from + (L.to - L.from) * spin(REST_PHASE);
      L.nextAuto = t0 + LEAD;
    } else {
      L.nextAuto = t0 + propsRef.current.gap;
    }

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now() / 1000);
    });
    ro.observe(wrap);

    const setVisible = (vis: boolean) => {
      const now = performance.now() / 1000;
      if (vis === L.visible) return;
      if (!vis) L.hiddenAt = now;
      else {
        const dt = now - L.hiddenAt;
        L.t0 += dt;
        L.fadeT0 += dt;
        L.nextAuto += dt;
        L.lastT = now;
      }
      L.visible = vis;
      if (vis) kick();
    };
    let inView = true;
    const io = new IntersectionObserver((ents) => {
      inView = ents.some((e) => e.isIntersecting);
      setVisible(inView && document.visibilityState === "visible");
    });
    io.observe(wrap);
    const onVis = () =>
      setVisible(inView && document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);

    let lost = false;
    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
    };
    const onRestored = () => {
      if (!lost) return;
      lost = false;
      gls = createGL(canvas);
      texW = 0;
      resize();
      kick();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    const fonts = (document as unknown as { fonts?: FontFaceSet }).fonts;
    const repaint = () => {
      if (disposed) return;
      texW = 0;
      resize();
      draw(performance.now() / 1000);
    };
    fonts?.addEventListener?.("loadingdone", repaint);

    draw(t0);
    kick();
    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      fonts?.removeEventListener?.("loadingdone", repaint);
      if (gls) {
        if (gls.buf) gls.gl.deleteBuffer(gls.buf);
        gls.gl.deleteTexture(gls.tex);
        gls.gl.deleteProgram(gls.prog);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, font, N]);

  // Repinta al vuelo cuando cambia el fondo claro/oscuro, glow o warp sin recrear texturas WebGL
  React.useEffect(() => {
    handles.current.draw();
  }, [background, glow, warp, isDark]);

  React.useEffect(() => {
    if (seconds !== undefined) handles.current.draw();
    else handles.current.kick();
  }, [seconds, autoplay, reduced]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (seconds !== undefined || e.button > 0) return;
    const L = live.current;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    L.mode = "drag";
    L.dragX = e.clientX;
    L.downX = e.clientX;
    L.dragP = L.P;
    L.v = 0;
    L.moved = false;
    L.lastT = performance.now() / 1000;
    handles.current.kick();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const L = live.current;
    if (L.mode !== "drag") return;
    const r = wrapRef.current!.getBoundingClientRect();
    const unitCss = Math.min(r.width / 720, r.height / 440);
    const now = performance.now() / 1000;
    const P = L.dragP - (e.clientX - L.dragX) / (unitCss * 300);
    const dt = Math.max(1 / 240, now - L.lastT);
    L.v = 0.6 * L.v + 0.4 * ((P - L.P) / dt);
    L.P = P;
    L.lastT = now;
    if (Math.abs(e.clientX - L.downX) > 5) L.moved = true;
    handles.current.draw();
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const L = live.current;
    if (L.mode !== "drag") return;
    const now = performance.now() / 1000;
    L.nextAuto = now + gap;
    if (!L.moved) {
      L.mode = "rest";
      const r = wrapRef.current!.getBoundingClientRect();
      const u =
        (e.clientX - r.left - r.width / 2) /
        Math.min(r.width / 720, r.height / 440);
      if (u > 168) request(lastIndex.current + 1);
      else if (u < -168) request(lastIndex.current - 1);
      return;
    }
    if (now - L.lastT > 0.08) L.v = 0;
    const target = Math.round(L.P + L.v * 0.16);
    const from = Math.round(L.dragP - DRIFT);
    L.to = target;
    L.mode = "spring";
    L.lastT = now;
    const next = lastIndex.current + (target - from);
    if (mod(next, realCount) !== mod(lastIndex.current, realCount)) {
      lastIndex.current = mod(next, realCount);
      const p = propsRef.current;
      if (p.onIndexChange) p.onIndexChange(mod(next, p.realCount));
      if (!p.controlled) setInner(next);
    }
    handles.current.kick();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    request(lastIndex.current + (e.key === "ArrowRight" ? 1 : -1));
  };

  const front = list[mod(current, N)];
  return (
    <div
      ref={wrapRef}
      className={className}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: 420,
        aspectRatio: "5 / 4",
        overflow: "hidden",
        background,
        touchAction: "pan-y",
        userSelect: "none",
        cursor: "grab",
        outline: "none",
        ...style,
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          display: "block",
        }}
      />
      <div
        aria-live="polite"
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clipPath: "inset(50%)",
        }}
      >
        {front
          ? `${front.name} (${front.category}): ${front.role}`
          : ""}
      </div>
    </div>
  );
}

export default SponsorWarpCarousel;
