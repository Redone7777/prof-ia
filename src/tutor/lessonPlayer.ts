import type { Beat, DrawCall } from "../../shared/lesson.ts";

/** Interruption sans parole reconnue (bruit) : la leçon reprend après ce silence. */
export const RESUME_AFTER_MS = 6000;
/** Phrase envoyée mais voix restée muette : on passe à la suite. */
export const SILENCE_LIMIT_MS = 12_000;

interface Deps {
  speak(text: string): void;
  draw(calls: DrawCall[]): void;
  now(): number;
  voicePlaying(): boolean;
}

/** Joue la leçon temps par temps : dessine, fait dire la phrase, et attend la fin de la voix avant la suite. */
export class LessonPlayer {
  private deps: Deps;
  private beats: { beat: Beat; drawn: boolean }[] = [];
  private next = 0;
  /** Un temps est en train d'être dit (c'est `next - 1`). */
  private speaking = false;
  /** La voix a un tour en cours (phrase de la leçon ou accusé de réception). */
  private busy = false;
  private lastSign = 0;
  private heldUntil = 0;
  private complete = true;
  private running = false;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  /** Nouvelle question : l'ancienne leçon est oubliée, les temps vont arriver. */
  start(): void {
    this.beats = [];
    this.next = 0;
    this.speaking = false;
    this.heldUntil = 0;
    this.complete = false;
    this.running = true;
  }

  add(beat: Beat): void {
    if (this.running) this.beats.push({ beat, drawn: false });
  }

  /** Tous les temps sont arrivés. */
  finish(): void {
    this.complete = true;
    this.settle();
  }

  /** L'élève arrête le prof : plus rien n'est dit, mais ce qui restait à dire est gardé (`remaining`). */
  stop(): void {
    this.cut();
    this.running = false;
    this.complete = true;
  }

  /**
   * Coupe la phrase qu'on entend ; elle est à redire. À appeler avant de vider le lecteur audio : la voix a
   * souvent fini de l'envoyer. Si elle l'envoie encore (`busy`), la phrase suivante attendra la fin de son tour.
   */
  cut(): void {
    if (this.speaking || (this.next > 0 && this.deps.voicePlaying())) this.next--;
    this.speaking = false;
  }

  cancel(): void {
    this.start();
    this.complete = true;
    this.running = false;
  }

  /** Il reste quelque chose à dire ou à recevoir. */
  get active(): boolean {
    return this.running;
  }

  /** Le cerveau prépare : rien n'a encore été dit. */
  get preparing(): boolean {
    return this.running && this.next === 0;
  }

  /** Une phrase de la leçon est en train d'être dite. */
  get saying(): boolean {
    return this.speaking;
  }

  /** Phrases prévues et pas (entièrement) dites. */
  remaining(): string[] {
    return this.beats.slice(this.speaking ? this.next - 1 : this.next).map((b) => b.beat.say);
  }

  /** La voix donne signe de vie (audio reçu). */
  voice(): void {
    this.busy = true;
    this.lastSign = this.deps.now();
  }

  /** La voix a fini son tour. Renvoie true si c'était une phrase de la leçon et que la leçon continue. */
  turnComplete(): boolean {
    const spoke = this.speaking;
    this.busy = false;
    this.speaking = false;
    this.settle();
    return spoke && this.running;
  }

  /** L'élève (ou un bruit) a coupé la voix : pause, et le temps en cours sera redit. */
  interrupted(): void {
    if (!this.speaking) return;
    this.rewind();
    this.hold();
  }

  /** L'élève parle : on attend qu'il ait fini. */
  hold(): void {
    this.heldUntil = this.deps.now() + RESUME_AFTER_MS;
  }

  /** Voix coupée ou connexion perdue : le temps en cours est à redire. */
  rewind(): void {
    if (this.speaking) this.next--;
    this.speaking = false;
    this.busy = false;
  }

  /** À appeler régulièrement : lance le temps suivant quand la voix est libre. */
  tick(): void {
    const now = this.deps.now();
    if (!this.running || now < this.heldUntil || this.deps.voicePlaying()) return;
    if (this.busy) {
      if (now - this.lastSign < SILENCE_LIMIT_MS) return;
      this.turnComplete();
    }
    const item = this.beats[this.next];
    if (!item) return;
    this.next++;
    this.speaking = true;
    this.busy = true;
    this.lastSign = now;
    if (!item.drawn && item.beat.draw.length > 0) this.deps.draw(item.beat.draw);
    item.drawn = true;
    this.deps.speak(item.beat.say);
  }

  private settle(): void {
    if (this.complete && !this.speaking && this.next >= this.beats.length) this.running = false;
  }
}
