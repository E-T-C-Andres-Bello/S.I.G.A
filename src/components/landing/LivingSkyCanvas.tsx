"use client";

import { useEffect, useRef } from "react";
import { TIME_OF_DAY_CONFIG, type TimeOfDay } from "./time-of-day";

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;

  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

/**
 * Cielo atmosférico vivo en WebGL con nubes volumétricas suaves,
 * halo solar/lunar, paralaje de desplazamiento/cursor y transición
 * fluida entre Amanecer, Día, Tarde y Noche.
 */
const LIVING_SKY_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif

  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_resolution;
  uniform vec2 u_mouse;
  uniform float u_scroll;
  uniform vec3 u_sky_top;
  uniform vec3 u_sky_mid;
  uniform vec3 u_sky_horizon;
  uniform vec3 u_cloud_lit;
  uniform vec3 u_cloud_shadow;
  uniform vec3 u_sun_color;
  uniform vec2 u_sun_pos;
  uniform float u_star_intensity;
  uniform float u_cloud_density;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  float cloudPuff(vec2 p, vec2 center, vec2 radii, float t) {
    vec2 q = (p - center) / radii;
    float dist = length(q);
    float warp = fbm(p * 1.45 + vec2(t * 0.06, -t * 0.02)) * 0.55;
    float edge = smoothstep(1.22, 0.18, dist + warp * 0.58 - 0.16);
    float detail = fbm(p * 3.1 - vec2(t * 0.09, 0.0));
    return clamp(edge * (0.68 + 0.55 * detail), 0.0, 1.0);
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);

    // 1. Gradiente atmosférico de 3 bandas
    float yBand = clamp(uv.y, 0.0, 1.0);
    vec3 sky = mix(u_sky_horizon, u_sky_mid, smoothstep(0.0, 0.56, yBand));
    sky = mix(sky, u_sky_top, smoothstep(0.40, 1.0, yBand));

    // 2. Halo solar o lunar suave
    vec2 pAspect = vec2((uv.x - 0.5) * aspect, uv.y);
    vec2 sunAspect = vec2((u_sun_pos.x - 0.5) * aspect, u_sun_pos.y);
    float sunDist = length(pAspect - sunAspect);
    float sunHalo = exp(-sunDist * 2.2) * 0.34 + exp(-sunDist * 7.5) * 0.22;
    sky += u_sun_color * sunHalo;

    // 3. Estrellas suaves en la noche y penumbra
    if (u_star_intensity > 0.01) {
      vec2 starGrid = floor(uv * vec2(aspect * 74.0, 74.0));
      vec2 starLocal = fract(uv * vec2(aspect * 74.0, 74.0)) - 0.5;
      float rnd = hash21(starGrid);
      if (rnd > 0.955) {
        float twinkle = 0.58 + 0.42 * sin(u_time * (1.4 + rnd * 3.0) + rnd * 40.0);
        float starDot = smoothstep(0.24, 0.02, length(starLocal));
        float altitudeMask = smoothstep(0.18, 0.85, uv.y);
        sky += vec3(0.88, 0.94, 1.0) * starDot * twinkle * altitudeMask * u_star_intensity * 0.9;
      }
    }

    // 4. Nubes volumétricas flotantes en dos planos de paralaje (sin saturar el centro de lectura)
    vec2 driftFar = vec2(u_time * 0.014, u_scroll * 0.09) + u_mouse * vec2(0.022, 0.014);
    vec2 driftNear = vec2(u_time * 0.026, u_scroll * 0.16) + u_mouse * vec2(0.048, 0.028);

    vec2 pFar = pAspect + driftFar;
    vec2 pNear = pAspect + driftNear;

    // Nubes lejanas envolventes (suaves y etéreas)
    float farField = fbm(pFar * vec2(1.2, 1.65) + vec2(3.4, 1.2));
    float farMask = smoothstep(0.46, 0.82, farField) * smoothstep(0.04, 0.35, uv.y) * 0.42;

    // Cúmulos escultóricos en los laterales y horizonte (estilo Air pero en cielo guayanés)
    float wrapFarX = mod(pNear.x + 1.55, 3.1) - 1.55;
    float wrapAltX = mod(pNear.x * 0.82 + 2.4, 3.2) - 1.6;
    float c1 = cloudPuff(vec2(wrapFarX, uv.y + u_scroll * 0.11), vec2(-0.88, 0.72), vec2(0.56, 0.24), u_time);
    float c2 = cloudPuff(vec2(wrapFarX, uv.y + u_scroll * 0.09), vec2(0.82, 0.62), vec2(0.62, 0.26), u_time * 0.85);
    float c3 = cloudPuff(vec2(wrapAltX, uv.y + u_scroll * 0.14), vec2(-0.72, 0.22), vec2(0.58, 0.22), u_time * 1.1);
    float c4 = cloudPuff(vec2(wrapAltX, uv.y + u_scroll * 0.12), vec2(0.86, 0.26), vec2(0.52, 0.20), u_time * 0.92);

    float nearCloud = clamp(max(max(c1, c2), max(c3, c4)) * 0.92, 0.0, 1.0);

    // Iluminación superior/inferior en las nubes
    float cloudShadeFar = clamp(fbm(pFar * 1.9 + vec2(0.0, 0.32)), 0.0, 1.0);
    vec3 colFar = mix(u_cloud_shadow, u_cloud_lit, smoothstep(0.25, 0.82, cloudShadeFar));
    sky = mix(sky, colFar, farMask * u_cloud_density);

    float litTop = clamp(uv.y * 0.65 + 0.32 + (1.0 - sunDist) * 0.22, 0.0, 1.0);
    float puffNoise = fbm(pNear * 2.6 + vec2(0.0, 0.25));
    vec3 colNear = mix(u_cloud_shadow, u_cloud_lit, smoothstep(0.22, 0.86, litTop * 0.7 + puffNoise * 0.45));
    colNear += u_sun_color * smoothstep(0.55, 0.95, nearCloud) * exp(-sunDist * 1.8) * 0.16;

    sky = mix(sky, colNear, nearCloud * 0.84 * u_cloud_density);

    // Grano imperceptible anti-banding
    float dither = (hash21(gl_FragCoord.xy + fract(u_time)) - 0.5) * 0.012;
    sky = clamp(sky + dither, 0.0, 1.0);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function lerpNum(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function lerpVec3(
  out: [number, number, number],
  target: [number, number, number],
  t: number
) {
  out[0] = lerpNum(out[0], target[0], t);
  out[1] = lerpNum(out[1], target[1], t);
  out[2] = lerpNum(out[2], target[2], t);
}

export interface LivingSkyCanvasProps {
  timeOfDay: TimeOfDay;
}

export function LivingSkyCanvas({ timeOfDay }: LivingSkyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetTodRef = useRef<TimeOfDay>(timeOfDay);
  const kickRenderRef = useRef<() => void>(() => {});

  useEffect(() => {
    targetTodRef.current = timeOfDay;
    kickRenderRef.current();
  }, [timeOfDay]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      powerPreference: "low-power",
    });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, LIVING_SKY_SHADER);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, "a_position");
    const loc = {
      time: gl.getUniformLocation(program, "u_time"),
      res: gl.getUniformLocation(program, "u_resolution"),
      mouse: gl.getUniformLocation(program, "u_mouse"),
      scroll: gl.getUniformLocation(program, "u_scroll"),
      skyTop: gl.getUniformLocation(program, "u_sky_top"),
      skyMid: gl.getUniformLocation(program, "u_sky_mid"),
      skyHorizon: gl.getUniformLocation(program, "u_sky_horizon"),
      cloudLit: gl.getUniformLocation(program, "u_cloud_lit"),
      cloudShadow: gl.getUniformLocation(program, "u_cloud_shadow"),
      sunColor: gl.getUniformLocation(program, "u_sun_color"),
      sunPos: gl.getUniformLocation(program, "u_sun_pos"),
      starIntensity: gl.getUniformLocation(program, "u_star_intensity"),
      cloudDensity: gl.getUniformLocation(program, "u_cloud_density"),
    };

    gl.useProgram(program);
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const initial = TIME_OF_DAY_CONFIG[targetTodRef.current].shader;
    const current = {
      skyTop: [...initial.skyTop] as [number, number, number],
      skyMid: [...initial.skyMid] as [number, number, number],
      skyHorizon: [...initial.skyHorizon] as [number, number, number],
      cloudLit: [...initial.cloudLit] as [number, number, number],
      cloudShadow: [...initial.cloudShadow] as [number, number, number],
      sunColor: [...initial.sunColor] as [number, number, number],
      sunPos: [...initial.sunPos] as [number, number],
      starIntensity: initial.starIntensity,
      cloudDensity: initial.cloudDensity,
    };

    let mouseX = 0;
    let mouseY = 0;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let scrollNorm = 0;
    let targetScrollNorm = 0;
    let rafId = 0;
    let lastNow: number | null = null;
    let disposed = false;
    let visible = document.visibilityState === "visible";
    const start = performance.now();

    const drawFrame = (now: number) => {
      const dt = lastNow === null ? 0.016 : Math.min((now - lastNow) / 1000, 0.1);
      lastNow = now;
      const smooth = reducedMotion ? 1 : 1 - Math.exp(-3.4 * dt);
      const pointerSmooth = reducedMotion ? 1 : 1 - Math.exp(-5.0 * dt);

      const target = TIME_OF_DAY_CONFIG[targetTodRef.current].shader;
      lerpVec3(current.skyTop, target.skyTop, smooth);
      lerpVec3(current.skyMid, target.skyMid, smooth);
      lerpVec3(current.skyHorizon, target.skyHorizon, smooth);
      lerpVec3(current.cloudLit, target.cloudLit, smooth);
      lerpVec3(current.cloudShadow, target.cloudShadow, smooth);
      lerpVec3(current.sunColor, target.sunColor, smooth);
      current.sunPos[0] = lerpNum(current.sunPos[0], target.sunPos[0], smooth);
      current.sunPos[1] = lerpNum(current.sunPos[1], target.sunPos[1], smooth);
      current.starIntensity = lerpNum(
        current.starIntensity,
        target.starIntensity,
        smooth
      );
      current.cloudDensity = lerpNum(
        current.cloudDensity,
        target.cloudDensity,
        smooth
      );

      mouseX = lerpNum(mouseX, targetMouseX, pointerSmooth);
      mouseY = lerpNum(mouseY, targetMouseY, pointerSmooth);
      scrollNorm = lerpNum(scrollNorm, targetScrollNorm, pointerSmooth);

      const elapsed = reducedMotion ? 12.0 : (now - start) / 1000;
      gl.uniform1f(loc.time, elapsed);
      gl.uniform2f(loc.res, canvas.width, canvas.height);
      gl.uniform2f(loc.mouse, mouseX, mouseY);
      gl.uniform1f(loc.scroll, scrollNorm);
      gl.uniform3fv(loc.skyTop, current.skyTop);
      gl.uniform3fv(loc.skyMid, current.skyMid);
      gl.uniform3fv(loc.skyHorizon, current.skyHorizon);
      gl.uniform3fv(loc.cloudLit, current.cloudLit);
      gl.uniform3fv(loc.cloudShadow, current.cloudShadow);
      gl.uniform3fv(loc.sunColor, current.sunColor);
      gl.uniform2fv(loc.sunPos, current.sunPos);
      gl.uniform1f(loc.starIntensity, current.starIntensity);
      gl.uniform1f(loc.cloudDensity, current.cloudDensity);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rawW = Math.max(1, Math.round(window.innerWidth * dpr));
      const rawH = Math.max(1, Math.round(window.innerHeight * dpr));
      const budget = Math.min(1, Math.sqrt(1_600_000 / Math.max(1, rawW * rawH)));
      const width = Math.max(320, Math.round(rawW * budget));
      const height = Math.max(320, Math.round(rawH * budget));

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        // Redibujar síncronamente tras redimensionar evita cualquier parpadeo negro en WebGL.
        drawFrame(performance.now());
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || !visible || reducedMotion) return;
      drawFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (disposed || !visible) return;
      if (reducedMotion) {
        drawFrame(performance.now());
        return;
      }
      if (rafId === 0) {
        lastNow = null;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    kickRenderRef.current = () => {
      if (reducedMotion) {
        drawFrame(performance.now());
      } else {
        startLoop();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion) return;
      targetMouseX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      targetMouseY = -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
    };

    const onScroll = () => {
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );
      targetScrollNorm = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      if (reducedMotion) drawFrame(performance.now());
    };

    const onVisibility = () => {
      visible = document.visibilityState === "visible";
      if (visible) {
        startLoop();
      } else if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    resize();
    onScroll();
    drawFrame(performance.now());
    startLoop();

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  const fallback = TIME_OF_DAY_CONFIG[timeOfDay].fallbackGradient;

  return (
    <div
      aria-hidden="true"
      suppressHydrationWarning
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-[background] duration-700"
      style={{ background: fallback }}
    >
      <canvas ref={canvasRef} className="block size-full" />
    </div>
  );
}
