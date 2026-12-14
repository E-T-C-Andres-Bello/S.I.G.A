"use client";

/**
 * Reproductor de "Escuchar Resumen" 100 % offline usando Web Speech API.
 * Divide el texto en bloques cortos para permitir avance por progreso,
 * pausa/reanudación fiable y ajuste de velocidad (0.85x - 1.5x).
 */
export interface SpeechOverviewCallbacks {
  onChunkChange: (index: number, total: number, text: string) => void;
  onStateChange: (state: "idle" | "playing" | "paused") => void;
}

class StudySpeechOverviewEngine {
  private chunks: string[] = [];
  private currentIndex = 0;
  private rate = 1;
  private state: "idle" | "playing" | "paused" = "idle";
  private callbacks: SpeechOverviewCallbacks | null = null;
  private runToken = 0;

  public isSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  private pickSpanishVoice(): SpeechSynthesisVoice | null {
    if (!this.isSupported()) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith("es-ve")) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("es-419")) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("es-mx")) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("es")) ??
      null
    );
  }

  private splitIntoChunks(rawText: string): string[] {
    const clean = rawText
      .replace(/\[Página \d+\]/g, " ")
      .replace(/[#*_`>•]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return [];

    const sentences = clean
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 1);

    const out: string[] = [];
    let buffer = "";
    for (const sentence of sentences) {
      if ((buffer + " " + sentence).length > 220 && buffer) {
        out.push(buffer.trim());
        buffer = sentence;
      } else {
        buffer = buffer ? `${buffer} ${sentence}` : sentence;
      }
    }
    if (buffer.trim()) out.push(buffer.trim());
    return out.slice(0, 60);
  }

  private speakFrom(index: number, token: number): void {
    if (!this.isSupported() || token !== this.runToken) return;
    if (index >= this.chunks.length) {
      this.state = "idle";
      this.currentIndex = 0;
      this.callbacks?.onStateChange("idle");
      return;
    }

    this.currentIndex = index;
    const text = this.chunks[index];
    this.callbacks?.onChunkChange(index, this.chunks.length, text);

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = this.pickSpanishVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || "es-ES";
    utterance.rate = this.rate;
    utterance.pitch = 1;

    utterance.onend = () => {
      if (token !== this.runToken || this.state !== "playing") return;
      this.speakFrom(index + 1, token);
    };
    utterance.onerror = () => {
      if (token !== this.runToken) return;
      this.state = "idle";
      this.callbacks?.onStateChange("idle");
    };

    window.speechSynthesis.speak(utterance);
  }

  public start(
    rawText: string,
    rate: number,
    callbacks: SpeechOverviewCallbacks
  ): boolean {
    if (!this.isSupported()) return false;
    const parts = this.splitIntoChunks(rawText);
    if (parts.length === 0) return false;

    this.stop();
    this.chunks = parts;
    this.currentIndex = 0;
    this.rate = Math.max(0.75, Math.min(1.75, rate));
    this.callbacks = callbacks;
    this.state = "playing";
    this.runToken += 1;
    callbacks.onStateChange("playing");
    this.speakFrom(0, this.runToken);
    return true;
  }

  public pause(): void {
    if (!this.isSupported() || this.state !== "playing") return;
    this.runToken += 1;
    window.speechSynthesis.cancel();
    this.state = "paused";
    this.callbacks?.onStateChange("paused");
  }

  public resume(): void {
    if (!this.isSupported() || this.state !== "paused") return;
    this.state = "playing";
    this.runToken += 1;
    this.callbacks?.onStateChange("playing");
    this.speakFrom(this.currentIndex, this.runToken);
  }

  public setRate(rate: number): void {
    this.rate = Math.max(0.75, Math.min(1.75, rate));
    if (this.state === "playing" && this.isSupported()) {
      this.runToken += 1;
      window.speechSynthesis.cancel();
      this.speakFrom(this.currentIndex, this.runToken);
    }
  }

  public skip(delta: number): void {
    if (!this.chunks.length) return;
    const nextIdx = Math.max(
      0,
      Math.min(this.chunks.length - 1, this.currentIndex + delta)
    );
    this.currentIndex = nextIdx;
    if (this.state === "playing" && this.isSupported()) {
      this.runToken += 1;
      window.speechSynthesis.cancel();
      this.speakFrom(nextIdx, this.runToken);
    } else {
      this.callbacks?.onChunkChange(
        nextIdx,
        this.chunks.length,
        this.chunks[nextIdx] ?? ""
      );
    }
  }

  public stop(): void {
    this.runToken += 1;
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    this.state = "idle";
    this.currentIndex = 0;
    this.callbacks?.onStateChange("idle");
  }
}

export const studySpeechOverview = new StudySpeechOverviewEngine();
