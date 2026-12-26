// Lance Prof IA en un geste (lancer.bat sous Windows, lancer.sh sous Mac et Linux) : vérifie Node.js,
// installe les dépendances la première fois (ou après une mise à jour), démarre l'appli et ouvre le navigateur.
// Écrit en JavaScript simple : il doit pouvoir dire « Node.js trop ancien » même sur un vieux Node.
import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MIN_NODE = 26;
const URL_APP = "http://localhost:5173";

/** Message à afficher si ce Node.js ne convient pas, sinon null. */
export function nodeProblem(version) {
  const major = Number(String(version).replace(/^v/, "").split(".")[0]);
  if (major >= MIN_NODE) return null;
  return `Prof IA a besoin de Node.js ${MIN_NODE} ou plus (tu as ${version}). Installe la dernière version sur https://nodejs.org puis relance.`;
}

/** Faut-il installer les dépendances ? Oui la première fois, et quand package-lock.json a changé depuis. */
export function needsInstall(dir) {
  const installed = join(dir, "node_modules", ".package-lock.json");
  if (!existsSync(installed)) return true;
  const lock = join(dir, "package-lock.json");
  return existsSync(lock) && statSync(lock).mtimeMs > statSync(installed).mtimeMs;
}

/** Lance une commande fixe (jamais un texte venu de l'extérieur) : sous Windows, npm est un script .cmd, il faut le shell. */
function run(commandLine, cwd) {
  return spawn(commandLine, { cwd, stdio: "inherit", shell: true });
}

function openBrowser(url) {
  const [cmd, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => console.log(`Ouvre ${url} dans Chrome ou Edge.`)).unref();
}

/** Ouvre le navigateur dès que l'appli répond. */
async function openWhenReady(url) {
  for (let i = 0; i < 120; i++) {
    try {
      await fetch(url);
      openBrowser(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  console.log(`L'appli met du temps à démarrer : ouvre ${url} dans Chrome ou Edge.`);
}

async function main() {
  const problem = nodeProblem(process.version);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..");
  if (needsInstall(dir)) {
    console.log("Première fois : installation de Prof IA (une à deux minutes)…");
    const code = await new Promise((resolve) => run("npm install --no-audit --no-fund", dir).on("exit", resolve));
    if (code !== 0) {
      console.error("L'installation a échoué : vérifie ta connexion internet, puis relance.");
      process.exit(1);
    }
  }
  console.log("Prof IA démarre… Pour l'arrêter, ferme cette fenêtre.");
  const app = run("npm run dev", dir);
  app.on("exit", (code) => process.exit(code ?? 0));
  void openWhenReady(URL_APP);
}

// Lancé directement (pas importé par les tests). Sous Windows, la casse du chemin peut varier (d:\ ou D:\).
const same = (a, b) => (process.platform === "win32" ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b));
if (process.argv[1] && same(fileURLToPath(import.meta.url), process.argv[1])) void main();
