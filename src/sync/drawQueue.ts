/** Horloge de lecture audio, en secondes. */
export interface PlaybackClock {
  now(): number;
  enqueuedEnd(): number;
  isPlaying(): boolean;
}

/** Délai maximal d'attente de la voix pour un dessin demandé en silence (s). */
export const VOICE_WAIT_SEC = 4;

/**
 * File de commandes de dessin calée sur la lecture audio : chaque élément part
 * quand la voix a fini de jouer tout l'audio reçu avant lui. Un dessin demandé
 * alors que rien ne joue (souvent en début de réponse) attend que la voix démarre,
 * au plus VOICE_WAIT_SEC.
 */
export class DrawQueue<T> {
  /** `at` null : en attente du démarrage de la voix, au plus tard à `deadline`. */
  private items: { at: number | null; deadline: number; item: T }[] = [];
  private lastStamp = 0;

  private clock: PlaybackClock;
  private execute: (item: T) => void;
  private offsetSec: number;

  constructor(clock: PlaybackClock, execute: (item: T) => void, offsetSec = 0) {
    this.clock = clock;
    this.execute = execute;
    this.offsetSec = offsetSec;
  }

  get pending(): number {
    return this.items.length;
  }

  push(item: T): void {
    if (!this.clock.isPlaying()) {
      this.items.push({ at: null, deadline: this.clock.now() + VOICE_WAIT_SEC, item });
      return;
    }
    this.lastStamp = Math.max(this.lastStamp, this.clock.enqueuedEnd() + this.offsetSec);
    this.items.push({ at: this.lastStamp, deadline: Infinity, item });
  }

  tick(): void {
    const now = this.clock.now();
    while (this.items.length > 0) {
      const head = this.items[0];
      if (head.at === null) {
        if (this.clock.isPlaying()) head.at = now + Math.max(0, this.offsetSec);
        else if (now >= head.deadline) head.at = now;
        else return;
      }
      if (head.at > now) return;
      this.items.shift();
      this.execute(head.item);
    }
  }

  clear(): T[] {
    const dropped = this.items.map((i) => i.item);
    this.items = [];
    this.lastStamp = 0;
    return dropped;
  }
}
