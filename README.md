# Prof IA

Un professeur particulier virtuel qui explique un exercice **à l'oral et au tableau en même temps**, en direct, et qu'on peut couper à tout moment.

- La voix (Gemini Live) porte toute l'explication.
- Le tableau (Excalidraw) n'affiche que l'essentiel : étapes, formules, schémas, mots-clés.
- Chaque dessin attend que la voix arrive au bon moment avant d'apparaître.
- Parle (ou écris) pendant l'explication : le prof s'arrête net, entoure la zone concernée et répond.

## Prérequis

- Node 26 ou plus récent
- Une clé Gemini dans la variable d'environnement `GEMINI_API_KEY` (ou `GOOGLE_API_KEY`). Elle reste sur le serveur : le navigateur ne reçoit qu'un jeton temporaire.
- Un navigateur récent (Chrome ou Edge). **Un casque est conseillé** pour éviter que le micro capte la voix du prof.

## Lancer

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:5173.

| Adresse | Usage |
|---|---|
| `http://localhost:5173` | Session avec le prof |
| `http://localhost:5173/?demo` | Tableau seul : rejoue un exercice sans Gemini |
| `http://localhost:5173/?sync=150` | Retarde les dessins de 150 ms (négatif pour les avancer) si le tableau semble en avance ou en retard sur la voix |

## Séances et tableau

- Le tableau ne s'efface jamais : chaque nouvel exercice commence une nouvelle colonne, les précédents restent visibles.
- Chaque séance de révision s'enregistre toute seule dans `data/seances/` (un fichier JSON par séance, ignoré par Git : rien ne part sur GitHub).
- Bouton **Séances** en haut à droite : « Nouvelle séance » ouvre un tableau vierge, et un clic sur une séance passée la rouvre avec son tableau et sa conversation. Le prof reçoit alors l'historique et reprend là où vous en étiez.

## Tests

```bash
npm test             # tests unitaires (Vitest)
npm run typecheck    # TypeScript
```

Tests réels dans Edge (serveur de dev lancé, utilisent la vraie API Gemini) :

```bash
node scripts/shot-demo.mjs <dossier>       # captures de la démo du tableau
node scripts/e2e-text.mjs <dossier>        # question écrite → voix + tableau
node scripts/e2e-interrupt.mjs <dossier>   # interruption pendant l'explication
node scripts/e2e-errors.mjs                # micro refusé, jeton indisponible
```

Le test à la voix se fait à la main : voir [docs/test-oral.md](docs/test-oral.md).

Test de l'historique des séances, sans appel à Gemini : `node scripts/e2e-seances.mjs <dossier>` (serveur lancé).

## Organisation

| Dossier | Rôle |
|---|---|
| `server/` | Serveur Hono : délivre les jetons Gemini temporaires (`GET /api/token`) |
| `shared/` | Configuration Gemini commune : prompt du prof, outils de dessin |
| `src/live/` | Session Gemini Live |
| `src/audio/` | Micro (16 kHz) et lecture de la voix (24 kHz) |
| `src/sync/` | File qui cale chaque dessin sur la lecture audio |
| `src/board/` | Moteur du tableau : mise en page, rendu Excalidraw, MathJax, animations |
| `src/tutor/` | Hook qui relie le tout |
| `src/ui/` | Interface |
| `docs/` | Cahier des charges, design, plan, guide de test oral |
