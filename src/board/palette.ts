import type { PenColor } from "./types.ts";

/** Valeurs de FONT_FAMILY d'Excalidraw 0.18 (recopiées pour ne pas charger le paquet hors navigateur). */
export const FONT = { Excalifont: 5, ComicShanns: 8 } as const;
export const INK = "#1e1e1e";
export const ACCENT = "#e8590c";
/** Couleurs de stylo : lisibles sur fond blanc. */
export const PEN: Record<PenColor, string> = {
  black: INK, blue: "#1971c2", red: "#e03131", green: "#2f9e44", orange: "#e8590c", purple: "#7048e8", yellow: "#f08c00",
};
/** Couleurs de surligneur (fluo pâle, posé derrière le texte). */
export const MARKER: Record<PenColor, string> = {
  black: "#ffec99", yellow: "#ffec99", blue: "#a5d8ff", red: "#ffc9c9", green: "#b2f2bb", orange: "#ffd8a8", purple: "#d0bfff",
};
