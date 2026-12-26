/** Réécrire un bloc (un schéma qui grandit, une étape corrigée) sans redessiner ce qui y était déjà. */
type El = Record<string, any> & { id: string };

const r = (n: unknown) => Math.round(Number(n) || 0);

/** Ce qui fait l'apparence d'un élément, sans sa place. */
function look(e: El): string {
  const points = Array.isArray(e.points) ? e.points.map(([x, y]: number[]) => `${r(x)},${r(y)}`).join(" ") : "";
  return [e.type, e.text ?? e.originalText ?? "", e.label?.text ?? "", e.strokeColor ?? "", e.backgroundColor ?? "", e.strokeStyle ?? "", r(e.width), r(e.height), points].join("|");
}
const place = (e: El) => `${look(e)}@${r(e.x)},${r(e.y)}`;

/**
 * Pour chaque nouvel élément, l'ancien élément identique, s'il y en avait un : d'abord à la même place,
 * puis ailleurs (le schéma s'est recentré). Chaque ancien élément ne sert qu'une fois.
 */
export function matchPrevious(before: El[], after: El[]): Map<string, El> {
  const found = new Map<string, El>();
  for (const key of [place, look]) {
    const free = new Map<string, El[]>();
    for (const e of before) if (![...found.values()].includes(e)) free.set(key(e), [...(free.get(key(e)) ?? []), e]);
    for (const e of after) {
      if (found.has(e.id)) continue;
      const old = free.get(key(e))?.shift();
      if (old) found.set(e.id, old);
    }
  }
  return found;
}
