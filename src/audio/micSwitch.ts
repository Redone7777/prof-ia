interface Capture {
  stop(): void;
}

/**
 * Interrupteur du micro sans état bancal : un clic pendant le démarrage annule,
 * et une capture qui arrive alors qu'on ne la veut plus est arrêtée aussitôt.
 */
export class MicSwitch<C extends Capture> {
  private capture: C | null = null;
  private starting = false;
  private wanted = false;
  private start: () => Promise<C>;

  constructor(start: () => Promise<C>) {
    this.start = start;
  }

  get on(): boolean {
    return this.capture !== null;
  }

  get active(): C | null {
    return this.capture;
  }

  /** Bascule le micro ; renvoie l'état final (allumé ou non). */
  async toggle(): Promise<boolean> {
    if (this.capture || this.starting) {
      this.stop();
      return false;
    }
    this.wanted = true;
    this.starting = true;
    try {
      const c = await this.start();
      if (!this.wanted) {
        c.stop();
        return false;
      }
      this.capture = c;
      return true;
    } catch (err) {
      this.wanted = false;
      throw err;
    } finally {
      this.starting = false;
    }
  }

  stop(): void {
    this.wanted = false;
    this.capture?.stop();
    this.capture = null;
  }
}
