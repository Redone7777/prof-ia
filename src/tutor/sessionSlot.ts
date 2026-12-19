/**
 * Garde une seule session ouverte. Chaque ouverture reçoit une génération :
 * les événements d'une génération périmée sont ignorés, une session périmée est fermée.
 */
export class SessionSlot<T extends { close(): void }> {
  current: T | null = null;
  private gen = 0;

  /** Ferme la session courante et ouvre une nouvelle génération. */
  begin(): number {
    this.drop();
    return this.gen;
  }

  isCurrent(gen: number): boolean {
    return gen === this.gen;
  }

  /** Installe la session ouverte ; si sa génération est périmée, la ferme et renvoie false. */
  attach(gen: number, value: T): boolean {
    if (!this.isCurrent(gen)) {
      safeClose(value);
      return false;
    }
    this.current = value;
    return true;
  }

  /** Ferme la session courante ; ses événements à venir seront ignorés. */
  drop(): void {
    this.gen++;
    const c = this.current;
    this.current = null;
    if (c) safeClose(c);
  }
}

function safeClose(v: { close(): void }) {
  try {
    v.close();
  } catch {
    /* déjà fermée */
  }
}
