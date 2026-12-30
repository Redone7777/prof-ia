import type { PlaybackClock } from "../sync/drawQueue.ts";
import { base64ToFloat32 } from "./pcm.ts";

const OUTPUT_RATE = 24000;
const START_LEAD_SEC = 0.03;
/**
 * Souffle permanent, inaudible (environ −80 dB) : sans lui, des écouteurs Bluetooth (ou le navigateur)
 * mettent la sortie en veille pendant les silences, et le début de chaque phrase se perd au réveil.
 */
const KEEP_ALIVE_LEVEL = 0.0002;

/** Joue l'audio du modèle bout à bout et sert d'horloge à la file de dessins. */
export class AudioPlayer implements PlaybackClock {
  private ctx = new AudioContext({ sampleRate: OUTPUT_RATE });
  private analyser = this.ctx.createAnalyser();
  private sources = new Set<AudioBufferSourceNode>();
  private end = 0;
  private scratch = new Float32Array(512);
  private awake = false;

  constructor() {
    this.analyser.fftSize = 512;
    this.analyser.connect(this.ctx.destination);
  }

  resume(): Promise<void> {
    this.keepAwake();
    return this.ctx.resume();
  }

  /** Branché sur la sortie, pas sur l'analyseur : le souffle ne compte ni comme voix ni dans le niveau affiché. */
  private keepAwake(): void {
    if (this.awake) return;
    this.awake = true;
    const buffer = this.ctx.createBuffer(1, OUTPUT_RATE, OUTPUT_RATE);
    const noise = buffer.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = (Math.random() * 2 - 1) * KEEP_ALIVE_LEVEL;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(this.ctx.destination);
    source.start();
  }

  enqueue(b64: string): void {
    const samples = base64ToFloat32(b64);
    if (samples.length === 0) return;
    const buffer = this.ctx.createBuffer(1, samples.length, OUTPUT_RATE);
    buffer.copyToChannel(samples, 0);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.analyser);
    const startAt = Math.max(this.ctx.currentTime + START_LEAD_SEC, this.end);
    source.start(startAt);
    this.end = startAt + buffer.duration;
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
  }

  flush(): void {
    for (const s of this.sources) {
      s.onended = null;
      try { s.stop(); } catch { /* déjà arrêtée */ }
    }
    this.sources.clear();
    this.end = this.ctx.currentTime;
  }

  now(): number {
    return this.ctx.currentTime;
  }

  enqueuedEnd(): number {
    return this.end;
  }

  isPlaying(): boolean {
    return this.end > this.ctx.currentTime;
  }

  level(): number {
    if (!this.isPlaying()) return 0;
    this.analyser.getFloatTimeDomainData(this.scratch);
    let sum = 0;
    for (const s of this.scratch) sum += s * s;
    return Math.min(1, Math.sqrt(sum / this.scratch.length) * 4);
  }
}
