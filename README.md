# Prof IA

Un prof particulier virtuel qui explique **à l'oral et au tableau en même temps**. Pose ta question au micro, par écrit ou avec une photo de ton exercice.

## Installer : une seule commande

**Windows :** ouvre **PowerShell** (menu Démarrer, tape « PowerShell ») et colle :

```powershell
irm https://raw.githubusercontent.com/Redone7777/prof-ia/main/install.ps1 | iex
```

**Mac et Linux :** ouvre un terminal et colle :

```bash
curl -fsSL https://raw.githubusercontent.com/Redone7777/prof-ia/main/install.sh | sh
```

La commande installe Node.js s'il manque, télécharge Prof IA dans le dossier `prof-ia` de ton compte, puis l'ouvre dans ton navigateur (la première fois prend une ou deux minutes). Il ne reste qu'à créer une clé gratuite sur [Google AI Studio](https://aistudio.google.com/apikey) et à la coller dans **Clés API**, en haut à droite.

- **Les fois suivantes :** raccourci **Prof IA** sur le Bureau (Windows), ou `sh ~/prof-ia/lancer.sh` (Mac, Linux). Pour l'arrêter, ferme sa fenêtre.
- **Mettre à jour :** relance la même commande. Tes clés et tes séances sont gardées.
- **Linux :** si tu n'as pas Homebrew, installe d'abord [Node.js](https://nodejs.org) 26 ou plus.

<details>
<summary>Sans la commande : ZIP ou Git</summary>

Installe [Node.js](https://nodejs.org) 26 ou plus, télécharge le ZIP (bouton vert **Code**, puis **Download ZIP**) et décompresse-le, puis double-clique sur `lancer.bat` (Windows) ou tape `sh lancer.sh` (Mac, Linux).

Avec Git : `git clone https://github.com/Redone7777/prof-ia.git`, puis `npm install` et `npm run dev` dans le dossier, et ouvre http://localhost:5173.
</details>

## Plusieurs clés API

Tu peux ajouter plusieurs clés, même de comptes Google différents. Quand une clé est épuisée ou refusée, **l'appli passe toute seule à la suivante**.

Les clés restent sur ton ordinateur. Ne partage jamais tes clés ni le dossier `data/`.

## Avec un abonnement Claude (facultatif)

Si [Claude Code](https://claude.com/claude-code) est installé et connecté sur ton ordinateur (`claude` dans un terminal), c'est lui qui prépare les explications : il est plus rapide et réfléchit mieux. Gemini reste la voix du prof, et prend le relais si Claude est indisponible ou si la limite de ton abonnement est atteinte. L'en-tête affiche quel cerveau a répondu.

Dans le menu **Clés API**, tu choisis le modèle de Claude : **Sonnet** (le plus efficace, par défaut) ou **Haiku** (le plus rapide). Chaque séance garde sa propre conversation avec Claude : il se souvient de tout ce qui s'y est dit, même quand tu rouvres la séance plus tard. Pour ne pas utiliser Claude : `PROF_IA_CLAUDE=off npm run dev`.

## Utiliser

- **Parler :** clique sur le micro. Un casque évite que le prof s'entende lui-même.
- **L'arrêter :** bouton **Arrêter**, touche **Échap**, ou dis « arrête ». Dis « continue » pour qu'il reprenne.
- **Envoyer une photo :** colle l'image ou clique sur l'appareil photo.
- **Retrouver une séance :** tout s'enregistre tout seul, dans le menu **Séances**.

## Un problème ?

- **Le micro ne marche pas sur Mac :** autorise ton navigateur dans Réglages Système > Confidentialité et sécurité > Microphone.
- **La réponse est longue à venir :** Gemini est parfois saturé, l'appli essaie alors un autre modèle.
- **`npm install` affiche « vulnerabilities » :** ne lance pas `npm audit fix --force`, ça casserait le tableau.

## Contribuer

Les améliorations sont les bienvenues : forke le dépôt et propose une pull request. Si tu codes avec une IA (Claude Code, Codex, Cursor…), elle trouvera tout ce qu'il faut savoir dans [CLAUDE.md](CLAUDE.md). Détails techniques : [docs/technique.md](docs/technique.md).
