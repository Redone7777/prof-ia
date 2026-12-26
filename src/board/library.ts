import forms from "./libraries/forms.json";
import stickFigures from "./libraries/stick-figures.json";
import wireframing from "./libraries/basic-ux-wireframing-elements.json";

/** Élément tel qu'il est enregistré dans une bibliothèque Excalidraw. */
type LibElement = Record<string, any> & { type: string; x: number; y: number; width: number; height: number };
/** Élément prêt pour convertToExcalidrawElements (sans id ni graine : ils sont refaits à la conversion). */
type Skeleton = Record<string, any> & { type: string };

export interface LibraryItem {
  id: string;
  status: "published";
  created: number;
  name?: string;
  elements: LibElement[];
}

interface V2 { libraryItems: { id: string; name?: string; elements: LibElement[] }[] }
interface V1 { library: LibElement[][] }

/** Les éléments d'une bibliothèque, au format attendu par Excalidraw (les vieux fichiers n'ont ni id ni nom). */
function itemsOf(prefix: string, lib: V1 | V2): LibraryItem[] {
  const list: { id: string; name?: string; elements: LibElement[] }[] = "libraryItems" in lib ? lib.libraryItems : lib.library.map((elements, i) => ({ id: `${prefix}-${i}`, elements }));
  return list.map((it) => ({ id: `${prefix}:${it.id}`, status: "published", created: 0, ...(it.name ? { name: it.name } : {}), elements: it.elements }));
}

let all: LibraryItem[] | null = null;

/** Toutes les bibliothèques, pour le bouton « Bibliothèque » d'Excalidraw : l'élève peut s'en servir aussi. */
export function libraryItems(): LibraryItem[] {
  return (all ??= [
    ...itemsOf("interface", wireframing as unknown as V2),
    ...itemsOf("formulaires", forms as unknown as V1),
    ...itemsOf("personnages", stickFigures as unknown as V2),
  ]);
}

const PEOPLE = { person: "Stick man", woman: "Girl", man: "Guy" } as const;
export type Figure = keyof typeof PEOPLE;

/** Un élément de bibliothèque par son nom. */
export function libraryItem(name: string): LibElement[] {
  const item = libraryItems().find((i) => i.name === name);
  if (!item) throw new Error(`élément de bibliothèque introuvable : ${name}`);
  return item.elements.filter((e) => !e.isDeleted);
}

/** Bas réel d'un élément : un trait peut dépasser de sa boîte (points négatifs). */
const extent = (e: LibElement) => {
  if (!e.points) return { left: e.x, top: e.y, right: e.x + e.width, bottom: e.y + e.height };
  const xs = e.points.map((p: number[]) => e.x + p[0]);
  const ys = e.points.map((p: number[]) => e.y + p[1]);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
};

export function boundsOf(elements: LibElement[]) {
  const all = elements.map(extent);
  const left = Math.min(...all.map((b) => b.left));
  const top = Math.min(...all.map((b) => b.top));
  return { left, top, width: Math.max(...all.map((b) => b.right)) - left, height: Math.max(...all.map((b) => b.bottom)) - top };
}

/**
 * Copie des éléments à l'échelle `k`, le coin haut gauche en (x, y). Le noir devient `ink` ; le blanc
 * et les gris restent (remplissages, textes d'exemple).
 */
export function scaled(elements: LibElement[], k: number, x: number, y: number, ink?: string): Skeleton[] {
  const b = boundsOf(elements);
  return elements.map((e) => {
    const out: Skeleton = {
      type: e.type,
      x: x + (e.x - b.left) * k,
      y: y + (e.y - b.top) * k,
      width: e.width * k,
      height: e.height * k,
      strokeColor: ink && /^#0{3}(0{3})?$/.test(e.strokeColor) ? ink : e.strokeColor,
      backgroundColor: e.backgroundColor === "black" || e.backgroundColor === "#000000" ? (ink ?? e.backgroundColor) : e.backgroundColor,
      fillStyle: e.fillStyle ?? "solid",
      strokeWidth: e.strokeWidth ?? 1,
      roughness: e.roughness ?? 1,
      angle: e.angle ?? 0,
    };
    if (e.points) out.points = e.points.map(([px, py]: number[]) => [px * k, py * k]);
    if (e.type === "text") Object.assign(out, { text: e.text, fontSize: e.fontSize * k, textAlign: e.textAlign ?? "left" });
    return out;
  });
}

/** Personnage de la bibliothèque, de hauteur `height`, son coin haut gauche en (x, y). */
export function figure(kind: Figure, at: { x: number; y: number; height: number }, ink: string): Skeleton[] {
  const els = libraryItem(PEOPLE[kind]);
  // Les jambes partent de la taille : le personnage est mis à l'échelle sur sa hauteur réelle (traits compris).
  return scaled(els, at.height / boundsOf(els).height, at.x, at.y, ink).map((e) => ({ ...e, strokeWidth: 2 }));
}

/** Largeur d'un personnage de hauteur donnée. */
export function figureWidth(kind: Figure, height: number): number {
  const b = boundsOf(libraryItem(PEOPLE[kind]));
  return (b.width * height) / b.height;
}
