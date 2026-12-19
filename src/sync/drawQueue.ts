/** Horloge de lecture audio, en secondes. */
export interface PlaybackClock {
  now(): number;
  enqueuedEnd(): number;
  isPlaying(): boolean;
}

/**
 * File de commandes de dessin calée sur la lecture audio : chaque élément part
 * quand la voix a fini de jouer tout l'audio reçu avant lui.
 */
export class DrawQueue<T> {
  private items: { at: number; item: T }[] = [];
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
    const target = this.clock.isPlaying() ? this.clock.enqueuedEnd() + this.offsetSec : this.clock.now();
    this.lastStamp = Math.max(this.lastStamp, target);
    this.items.push({ at: this.lastStamp, item });
  }

  tick(): void {
    const now = this.clock.now();
    while (this.items.length > 0 && this.items[0].at <= now) this.execute(this.items.shift()!.item);
  }

  clear(): T[] {
    const dropped = this.items.map((i) => i.item);
    this.items = [];
    this.lastStamp = 0;
    return dropped;
  }
}
