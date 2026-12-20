import { mkdir, readdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { SEANCE_ID, type Seance, type SeanceInfo } from "../shared/seance.ts";

function checkId(id: string): void {
  if (!SEANCE_ID.test(id)) throw new Error(`id de séance invalide : ${id}`);
}

/** Séances enregistrées en fichiers JSON dans `dir` (un fichier par séance). */
export function seanceStore(dir: string) {
  const file = (id: string) => join(dir, `${id}.json`);
  return {
    async list(): Promise<SeanceInfo[]> {
      let names: string[];
      try {
        names = await readdir(dir);
      } catch {
        return [];
      }
      const infos: SeanceInfo[] = [];
      for (const name of names.filter((n) => n.endsWith(".json"))) {
        try {
          const s = JSON.parse(await readFile(join(dir, name), "utf8")) as Seance;
          infos.push({ id: s.id, title: s.title, updatedAt: s.updatedAt });
        } catch {
          /* fichier illisible : ignoré */
        }
      }
      return infos.sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async get(id: string): Promise<Seance | null> {
      checkId(id);
      try {
        return JSON.parse(await readFile(file(id), "utf8")) as Seance;
      } catch {
        return null;
      }
    },

    /** Écriture atomique (fichier temporaire puis renommage) : une coupure ne corrompt pas la séance. */
    async save(seance: Seance): Promise<void> {
      checkId(seance.id);
      await mkdir(dir, { recursive: true });
      const tmp = `${file(seance.id)}.tmp`;
      await writeFile(tmp, JSON.stringify(seance), "utf8");
      await rename(tmp, file(seance.id));
    },

    /** Supprime la séance ; sans effet si elle n'existe pas (ou plus). */
    async remove(id: string): Promise<void> {
      checkId(id);
      await rm(file(id), { force: true });
    },
  };
}
