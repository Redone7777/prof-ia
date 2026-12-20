/** Une séance de révision enregistrée : conversation + état complet du tableau. */
export interface SeanceMessage {
  role: "user" | "prof";
  text: string;
  interrupted?: boolean;
}

export interface Seance {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: SeanceMessage[];
  /** Instantané du tableau (BoardSnapshot côté navigateur) ; le serveur le stocke tel quel. */
  board: unknown;
}

export type SeanceInfo = Pick<Seance, "id" | "title" | "updatedAt">;

/** Un id de séance sert de nom de fichier : lettres minuscules, chiffres et tirets seulement. */
export const SEANCE_ID = /^[a-z0-9-]{1,64}$/;
