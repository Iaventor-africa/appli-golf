# Plan de lots

| Lot | Contenu | Terminé quand |
| --- | --- | --- |
| 0. Socle | Projet, base, comptes, rôles, cloisonnement par club, deux clubs créés | Le test de cloisonnement passe ; un administrateur par club se connecte |
| 1. Membres | Fichier membres, catégories, import Excel, cotisations, tarifs | Les membres réels des deux clubs sont importés |
| 2. Départs | Feuille de départs, réservation joueur, arrivées, règles de réservation | Une journée réelle est tenue dans l'application à Nkoabe |
| 3. Compétitions | Création, inscription, tirage, carte de score, classement | Une compétition réelle est jouée de l'inscription au classement |
| 4. Index | Calcul, historique, écran du comité, reprise des index actuels | Les index recalculés sont validés par le comité de chaque club |
| 5. Encaissements | Saisie, reçus, totaux, annulations | La caisse d'une semaine est rapprochée sans écart |
| Plus tard | Paiement MTN MoMo et Orange Money | — |

## Reste à faire dans le lot 0

- [x] Créer le projet Supabase et appliquer `0001_socle.sql`, `seed.sql` et `0002_creation_joueur.sql`
- [x] Connexion et création de compte par e-mail (téléphone : plus tard, demande un fournisseur SMS)
- [x] Protection des pages du personnel selon le rôle
- [x] Mot de passe oublié ou à changer, attribution des rôles par l'administrateur du club (`0012_attribution_roles.sql`)
- [x] Service d'envoi d'e-mails branché dans Supabase et modèles en français (voir README), envoi vérifié le 29 déc. 2026
- [x] Test de cloisonnement : un compte de Nkoabe ne lit aucune ligne de Yaoundé, et inversement (`supabase/tests/cloisonnement.sql`, passé le 21 déc. 2026)
- [ ] Déploiement Vercel avec un environnement de test séparé

## Avancement du lot 1

- [x] Membres sans compte, connexion par identifiant, rôle starter, liste des membres (10 membres fictifs)
- [x] Ajout et modification d'un membre par l'accueil ou l'administrateur ; suspension avec motif
- [x] Tarifs par saison et catégorie, cotisations, paiements et annulations (`0005_membres_cotisations.sql`, cloisonnement revérifié le 23 déc. 2026)
- [ ] Import Excel des membres réels
- [x] Formules (nationalité, seul / couple / famille), droit d'entrée, rattachement au titulaire (`0006_formules_cotisation.sql`)
- [x] Tarifs 2026 de Yaoundé selon le document du comité (saisis le 29 déc. 2026)
- [x] Page Tarifs : green fees, practice, caddies, modifiables dans les réglages (`0013_tarifs_jeu.sql`)
- [x] Tarifs 2027 de Yaoundé : identiques à 2026, tarif senior supprimé (Ol, 29 déc. 2026)
- [x] Démarrage sur la saison 2027 et période de grâce des cotisations par club (`0018_periode_de_grace.sql`)
- [ ] Tarifs de Nkoabe
- [x] Le membre voit sa cotisation et ses paiements dans « Mon golf »
- [x] Demandes d'adhésion : le joueur demande, l'accueil accepte, relie à une fiche existante ou refuse (`0011_demandes_adhesion.sql`)

## Avancement du lot 2

- [x] Feuille de départs du jour (personnel), réglages par club, réservation en ligne par les membres avec invités, annulation, arrivées et absents (`0007_departs.sql`, parcours et cloisonnement vérifiés le 23 déc. 2026)
- [x] Départ du trou 1 ou du trou 10, annulation par le joueur jusqu'à 1 h avant (`0009_departs_trou_10_annulation.sql`)
- [x] Choix 9 ou 18 trous, départs jusqu'à 17 h à Yaoundé (`0010_departs_9_18_trous.sql`)
- [x] Réservation ouverte aux visiteurs, green fee dû et noté reçu par l'accueil, jours fériés (`0015_visiteurs.sql`)
- [ ] Règles de réservation confirmées par les clubs (10 min, 4 joueurs, 7 jours : hypothèses gardées par Ol)
- [ ] Une journée réelle tenue dans l'application

## Avancement du lot 3 (compétitions, relancé par Ol le 28 déc. 2026)

- [x] Parcours saisi par l'administrateur (par et difficulté de chaque trou)
- [x] Création, inscriptions en ligne, tirage par index ou au hasard, publication (créneaux bloqués sur la feuille de départs) (`0008_competitions.sql`)
- [x] Carte de score numérique sur téléphone : un trou à la fois pour toute la partie, contresignature par un joueur de la partie, validation ou renvoi motivé par le secrétariat
- [x] Classements brut et net en direct, départage sur les derniers trous
- [ ] Carte du parcours de Yaoundé (pars et difficultés) à saisir
- [x] Scramble à 2 en stroke play : équipes, handicap d'équipe, parties de deux équipes (`0019_scramble_a_2.sql`, **à appliquer avant la mise en ligne**)
