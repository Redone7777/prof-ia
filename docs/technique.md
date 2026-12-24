# Détails techniques

## Fonctionnement

- Un **cerveau** (modèle texte Gemini) prépare l'explication, phrase par phrase, avec ce qui s'écrit au tableau.
- La **voix** (Gemini Live) écoute l'élève, puis dit ces phrases.
- Chaque dessin attend que la voix arrive au bon moment avant d'apparaître.

## Clés Gemini

Elles s'ajoutent dans l'appli (bouton **Clés API**) ou dans les variables d'environnement `GEMINI_API_KEY`, `GOOGLE_API_KEY` ou `GEMINI_API_KEYS` (plusieurs clés séparées par des virgules). Elles restent sur le serveur local (`data/keys.json`, ignoré par Git) : le navigateur ne reçoit qu'un jeton temporaire et n'affiche que la fin des clés. Une clé épuisée est réessayée au bout d'une heure.

## Adresses

| Adresse | Usage |
|---|---|
| `http://localhost:5173` | Session avec le prof |
| `http://localhost:5173/?demo` | Tableau seul : rejoue un exercice sans Gemini |
| `http://localhost:5173/?sync=150` | Retarde les dessins de 150 ms (négatif pour les avancer) |

Le serveur écoute sur `127.0.0.1:8788`. Pour un autre port : `PROF_IA_API_PORT=9000 npm run dev`.

## Modèles et quotas

| Rôle | Modèle | Où le changer |
|---|---|---|
| Voix | `gemini-4-live` | `LIVE_MODEL` dans `shared/liveConfig.ts` |
| Cerveau | `gemini-helium`, puis 3.8 Flash, 3.6 Flash et 3.5 Flash Lite si le précédent est épuisé ou muet | `BRAIN_MODELS` dans `server/lesson.ts` |

Chaque question utilise une requête du cerveau. En gratuit (relevé le 20/12/2026) : 20 par jour et par modèle, 500 pour Flash Lite, voix illimitée.

## Séances

Chaque séance s'enregistre dans `data/seances/` (un fichier JSON par séance, ignoré par Git). Quand on la rouvre, le prof reçoit l'historique et reprend là où on en était.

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

Sans serveur lancé, et sans toucher à tes séances :

```bash
node scripts/e2e-lecon.mjs                 # leçon, interruptions, bascule de clé (fausse voix, faux cerveau)
node scripts/shot-board.mjs <dossier>      # captures de tableaux d'exemple, sans Gemini
node scripts/e2e-reel.mjs <dossier> "question"   # vraie leçon : consomme du quota Gemini
```

Le test à la voix se fait à la main : voir [test-oral.md](test-oral.md).

Test de l'historique des séances, sans appel à Gemini : `node scripts/e2e-seances.mjs [dossier de captures]` (sans serveur lancé, séances temporaires).

## Organisation

| Dossier | Rôle |
|---|---|
| `server/` | Serveur Hono : délivre les jetons Gemini temporaires (`GET /api/token`) et les leçons du cerveau (`POST /api/lesson`) |
| `shared/` | Configuration Gemini commune : prompts du cerveau et de la voix, outils de dessin, format des leçons |
| `src/live/` | Session Gemini Live |
| `src/audio/` | Micro (16 kHz) et lecture de la voix (24 kHz) |
| `src/sync/` | File qui cale chaque dessin sur la lecture audio |
| `src/board/` | Moteur du tableau : mise en page, rendu Excalidraw, MathJax, animations |
| `src/tutor/` | Hook qui relie le tout |
| `src/ui/` | Interface |
| `docs/` | Spécification, plan d'origine, guide de test oral |
