"use client";

import type { StudyAmbientSound } from "@/lib/validators/study-zone";

/**
 * Motor sintético de paisajes sonoros 100 % offline con Web Audio API.
 * - 0 KB de MP3 y 0 consumo de red.
 * - Cero consumo de CPU en reposo: cierra y libera nodos al pausar o salir.
 */
class StudyAmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private lfoNode: OscillatorNode | null = null;
  private activeKind: StudyAmbientSound = "none";
  private volume = 0.35;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public start(kind: StudyAmbientSound, volume = this.volume): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (kind === "none") {
      this.stop();
      return;
    }

    if (this.activeKind === kind && this.sourceNode && this.gainNode && this.ctx) {
      this.setVolume(this.volume);
      return;
    }

    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const bufferSeconds = 4;
    const bufferSize = ctx.sampleRate * bufferSeconds;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const channel = buffer.getChannelData(0);

    // Generar ruido coloreado en memoria (sin red ni archivos externos)
    if (kind === "brown") {
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        channel[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = channel[i];
        channel[i] *= 2.8;
      }
    } else if (kind === "rain") {
      // Ruido rosa (Paul Kellet) para textura cálida de lluvia
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        channel[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.07;
        b6 = white * 0.115926;
      }
    } else {
      // Biblioteca / aula serena: ruido suave muy atenuado
      for (let i = 0; i < bufferSize; i++) {
        channel[i] = (Math.random() * 2 - 1) * 0.14;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    if (kind === "rain") {
      filter.type = "bandpass";
      filter.frequency.value = 950;
      filter.Q.value = 0.45;
    } else if (kind === "brown") {
      filter.type = "lowpass";
      filter.frequency.value = 340;
    } else {
      filter.type = "lowpass";
      filter.frequency.value = 620;
    }

    const masterGain = ctx.createGain();
    const targetGain = this.volume * (kind === "library" ? 0.24 : 0.36);
    masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, targetGain),
      ctx.currentTime + 0.35
    );

    // Modulación lenta sutil para simular brisa en lluvia
    if (kind === "rain") {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.lfoNode = lfo;
    }

    src.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);
    src.start();

    this.sourceNode = src;
    this.gainNode = masterGain;
    this.activeKind = kind;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.gainNode && this.ctx) {
      const scaled =
        this.volume * (this.activeKind === "library" ? 0.24 : 0.36);
      this.gainNode.gain.setTargetAtTime(
        Math.max(0.0001, scaled),
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public stop(): void {
    try {
      this.sourceNode?.stop();
      this.sourceNode?.disconnect();
    } catch {
      // ignorar si ya se detuvo
    }
    try {
      this.lfoNode?.stop();
      this.lfoNode?.disconnect();
    } catch {
      // ignorar
    }
    try {
      this.gainNode?.disconnect();
    } catch {
      // ignorar
    }
    this.sourceNode = null;
    this.lfoNode = null;
    this.gainNode = null;
    this.activeKind = "none";
  }

  public playCompletionBell(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const freqs = [528, 792];
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.5);
    }
  }
}

export const studyAmbientAudio = new StudyAmbientAudioEngine();
