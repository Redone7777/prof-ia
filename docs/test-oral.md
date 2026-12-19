# Test oral du MVP

À faire avec un casque, `npm run dev` lancé, sur http://localhost:5173.
Coche chaque critère du cahier des charges (§6) et note ce que tu observes.

## 1. Question à la voix → réponse vocale en streaming

1. Clique sur le micro et autorise l'accès.
2. Dis : « Comment je résous 2x² − 8x + 6 = 0 ? »
3. Attendu : le prof commence à parler en moins d'une seconde environ (voir « Latence » en haut à droite), ta question apparaît dans la conversation.

- [ ] OK — latence affichée : ____ ms

## 2. Question écrite

1. Écris « Résous x² − 5x + 6 = 0 » et appuie sur Entrée.
2. Attendu : même comportement qu'à la voix.

- [ ] OK

## 3. Le tableau ne recopie pas le discours

Pendant l'explication, compare la conversation (à droite) et le tableau.
Attendu : le tableau ne montre que le titre, des étapes courtes, des formules, éventuellement un schéma ; jamais des phrases entières.

- [ ] OK

## 4. Synchronisation voix / tableau

Écoute le moment où le prof évoque chaque étape et regarde quand elle apparaît.

| Élément | Le dessin arrive… (avant / pile / après) | Écart estimé |
|---|---|---|
| Titre |  |  |
| Étape 1 |  |  |
| Étape 2 |  |  |
| Formule |  |  |

Si les dessins arrivent régulièrement **avant** la voix, recharge avec `?sync=200` (ou plus) ; s'ils arrivent **après**, essaie `?sync=-150`. Note la valeur retenue : ____

- [ ] OK

## 5. Interruption

1. Pendant que le prof explique l'étape 2, dis : « Attends, pourquoi Δ fait 16 ? »
2. Attendu :
   - la voix s'arrête immédiatement, aucun nouveau dessin n'apparaît ;
   - ton message est marqué « Interruption » ;
   - le prof entoure l'élément concerné (souvent avec une courte note dessous) et explique ;
   - puis il reprend l'exercice.

- [ ] OK

## 6. Photo d'énoncé

1. Clique sur l'appareil photo et choisis la photo d'un exercice.
2. Attendu : le prof reformule l'énoncé, l'écrit en titre et commence la résolution.

- [ ] OK

## Remarques

_Ce qui t'a gêné, ce qui manque, ce qui t'a plu :_
