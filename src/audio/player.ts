import type { PlaybackClock } from "../sync/drawQueue.ts";
import { base64ToFloat32 } from "./pcm.ts";

const OUTPUT_RATE = 24000;
const START_LEAD_SEC = 0.03;

/** Joue l'audio du modèle bout à bout et sert d'horloge à la file de dessins. */
export class AudioPlayer implements PlaybackClock {
  private ctx = new AudioContext({ sampleRate: OUTPUT_RATE });
  private analyser = this.ctx.createAnalyser();
  private sources = new Set<AudioBufferSourceNode>();
  private end = 0;
  private scratch = new Float32Array(512);

  constructor() {
    this.analyser.fftSize = 512;
    this.analyser.connect(this.ctx.destination);
  }

  resume(): Promise<void> {
    return this.ctx.resume();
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
