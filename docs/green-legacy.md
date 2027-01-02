# Green Legacy : mettre le jeu à jour

Une seule source : `public/jeux/green-legacy/`. L'appli et la page `broadband.energy/green-legacy` lisent ces mêmes fichiers.

| Pour changer | Modifier |
| --- | --- |
| Le message qui défile et sa date de fin | `reglages.json`, champ `annonce` (texte vide : pas d'annonce) |
| Le message affiché à chaque vidage du sac | `reglages.json`, champ `poubelles.merci` (texte vide : pas de message) |
| Le jeu (trous, dessins, règles) | `jeu.html` |
| L'image avant de jouer | `couverture.png` (1280 × 800) |

À chaque mise à jour, changer `version` et `date` dans `reglages.json`, puis fusionner dans `main`. Vercel met en ligne,
et le site affiche la nouvelle version au chargement suivant : rien à refaire de son côté.

Connecteur du site : la page lit `/jeux/green-legacy/reglages.json` (ouvert aux autres sites par `next.config.ts`).
Si l'appli répond, elle affiche ce jeu-ci ; sinon, elle affiche sa copie de secours, plus ancienne.
Si l'adresse de l'appli change, la modifier dans la page du site.

L'ordre des trous 10 à 18 est provisoire : le carnet du club ne dit pas quel green porte quel numéro.
