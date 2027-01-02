# Règles métier V1

Les valeurs chiffrées sont des paramètres par club. « À confirmer » = hypothèse de départ.

## Départs
- Un départ toutes les 10 minutes, 4 joueurs au maximum, de 7 h à 17 h (Ol, 28 déc. 2026 ; à confirmer pour Nkoabe). Départ du trou 1 ou du trou 10 (Ol, 23 déc. 2026) : chaque trou a ses propres places au même horaire ; les départs du 10 s'ouvrent club par club. Tous ces réglages sont modifiables par l'administrateur du club.
- Chaque départ se joue en 9 ou en 18 trous, au choix du joueur (Ol, 28 déc. 2026). Même green fee pour 9 et 18 trous. Une heure limite à part pour les 18 trous est réglable par club (vide = jusqu'au dernier départ).
- Réservation ouverte 7 jours à l'avance pour les membres et les visiteurs ; invités ajoutés par le joueur ou par l'accueil (à confirmer).
- Annulation libre par le joueur jusqu'à 1 h avant le départ (Ol, 23 déc. 2026, délai réglable par club) ; ensuite seul le personnel (accueil, starter, administrateur) peut retirer un joueur, avec un motif tracé. Un membre qui annule annule aussi ses invités.
- Le membre voit les autres joueurs sous la forme « Prénom N. » ; le personnel voit les noms complets ; le visiteur voit les places prises, sans les noms (à confirmer).
- Le starter gère uniquement la feuille de départs (ajouts, arrivées, retraits).
- Un joueur ne peut pas avoir deux départs le même jour dans le même club.
- L'accueil enregistre les arrivées ; un joueur non arrivé est marqué absent en fin de journée.
- Les jours de compétition, les créneaux de la compétition sont bloqués à la réservation.

## Visiteurs
- Un non-membre crée son compte et réserve lui-même, sans validation : c'est lui qui paie son green fee, pas le membre qui l'accompagne (Ol, 29 déc. 2026).
- Visiteur = compte sans adhésion à ce club (un membre de l'autre club y est donc visiteur). Ce n'est pas un rôle à donner. Un membre suspendu ne réserve pas en visiteur.
- Mêmes délais, invités et annulation que les membres (à confirmer).
- Le visiteur et chaque invité doivent un green fee, figé à la réservation : prix du week-end les samedis, dimanches et jours fériés, prix de la semaine sinon ; même prix pour 9 et 18 trous.
- L'accueil ou l'administrateur note le green fee reçu, le remet à régler (motif) ou en dispense (motif) ; tout est au journal. Réglé à l'accueil tant que le paiement en ligne n'est pas en service.
- Un visiteur devenu membre ne doit plus rien sur ses départs à venir non réglés. Si son compte est relié à une fiche existante, ses départs suivent.
- L'administrateur peut fermer la réservation aux visiteurs. Elle reste fermée tant que le club n'a pas publié ses green fees (cas de Nkoabe).
- Jours fériés : liste par club, tenue par l'administrateur. Fêtes civiles et chrétiennes de 2027 préremplies ; les fêtes musulmanes sont à ajouter quand leur date est connue.

## Membres et cotisations
- Un joueur crée son compte seul, puis demande son adhésion à un club depuis « Mon golf ». L'accueil (ou l'administrateur) accepte ou refuse, sans passer par le comité (Ol, 29 déc. 2026). D'ici là, il réserve en visiteur.
- Accepter demande une catégorie et une formule ; si le club a déjà une fiche pour cette personne, l'accueil relie le compte à cette fiche au lieu de créer un doublon (tracé au journal). Un refus exige un motif, montré au joueur et tracé au journal ; le joueur peut refaire une demande.
- Une adhésion par joueur et par club : catégorie (membre, junior, corporate, invité), statut (actif, suspendu).
- Première saison de l'appli : 2027 (Ol, 29 déc. 2026). Aucune saison antérieure n'est proposée ni affichée ; les données éventuelles restent en base.
- Période de grâce, une date par club (`clubs.fin_grace_cotisation`), valable pour la saison de son année. Yaoundé : 28 février 2027 inclus (Ol, 29 déc. 2026) ; Nkoabe : non fixée. D'ici là, un membre qui n'a pas réglé garde ses droits et n'est pas en retard ; ensuite il est signalé « En retard » et peut toujours réserver, l'accueil suspendant au cas par cas (Ol, 29 déc. 2026).
- Une cotisation par membre et par saison. Un membre en retard peut réserver ; le blocage est une option du club.
- Saison = année civile. Tarifs par club et par saison, sous forme de formules saisies par l'administrateur du club
  (ex. Yaoundé : national et autre nationalité, chacun seul / couple / famille ; juniors ; débutants).
  Chaque membre a une formule sur sa fiche.
- Couple ou famille : une seule cotisation, au nom du titulaire ; les autres membres lui sont rattachés.
- Droit d'entrée, payé une fois à l'adhésion (Yaoundé 2027 : 150 000 F individuel, 200 000 F couple ou famille, gratuit pour les 16 ans et moins).
- Tarifs 2026 de Yaoundé : document « Tarifications 2026 » signé pour le comité, transmis par Ol le 29 déc. 2026
  (`supabase/tests/tarifs-yaounde.sql`). La formule famille est réservée aux familles avec enfant de moins de 21 ans.
  Le document range 16 ans dans les deux tranches juniors : l'appli applique « 16 ans et moins », puis « 17 à 21 ans ».
  Ces prix valent pour 2027, et le tarif senior 65 ans et plus est supprimé (Ol, 29 déc. 2026).
- L'accueil crée les cotisations de la saison pour les membres actifs titulaires, au tarif de leur formule, puis enregistre les paiements reçus (espèces, carte, Mobile Money reçu à l'accueil, virement). Paiement en plusieurs fois possible.
- Un paiement ne se modifie ni ne se supprime : une annulation crée une écriture inverse avec motif, et une ligne dans `journal_audit`.
- Une suspension ou réactivation de membre exige un motif, tracé dans `journal_audit`.
- Green fee sans adhésion (Yaoundé, 18 trous) : 25 000 F en semaine, 30 000 F le week-end et les jours fériés, carte de 10 green fees 200 000 F. Droits de jeu : à fournir.
- La page « Tarifs » montre à tout compte connecté les green fees, le practice et les caddies, et eux seuls (Ol, 29 déc. 2026). Affichage sans encaissement ; montants modifiables par l'administrateur dans les réglages, par saison. Tant que la saison en cours n'est pas saisie, la page montre la dernière connue et le signale.
- Yaoundé 2027 : practice 2 000 F le ticket (40 balles), 15 000 F le carnet de 10 ; caddie 5 000 F pour 9 trous, 10 000 F pour 18 trous.

### Tarifs 2026 de Yaoundé sans place dans l'appli
Même document. Ol a choisi le 29 déc. 2026 de ne pas les afficher.

| Rubrique | Montant (FCFA) |
|---|---|
| Participation individuelle à la rénovation du club house | 54 000 |
| Initiation : 10 cours avec coach, carnet de practice, casquette ou gant | 150 000 |
| École de golf : inscription / scolarité | 5 000 / 150 000 |
| Panneau publicitaire, redevance annuelle | 1 000 000 |
| Location du terrain de golf : membres / non-membres | 3 000 000 / 4 000 000 |
| Sponsoring : privilège (un trou, à l'année) / Platinium | 5 000 000 / 30 000 000 |

## Compétitions
- Formules : Stableford individuel, stroke play net, scramble à 2.
- Inscription en ligne jusqu'à une date limite ; droit de jeu réglé à l'accueil, sans remboursement.
- Tirage : parties de 3 ou 4, par ordre d'index ou aléatoire ; ajustement manuel possible avant publication.
- Carte de score numérique (Ol, 28 déc. 2026) : saisie sur téléphone trou par trou, par le joueur ou un joueur de sa partie ; contresignée par un autre joueur de la partie, validée par le secrétariat sportif. Toute correction après signature fait tomber la signature ; un renvoi en saisie par le secrétariat exige un motif, tracé au journal.
- Formules en service : Stableford individuel et stroke play net ; le scramble à 2 viendra ensuite.
- Parcours spécial : de 1 à 18 trous, à côté du parcours habituel (Ol, 2 janv. 2027, cross Dagobert : 5 trous, par 26, pars non homologués). Seules les cartes de 9 et 18 trous peuvent compter pour l'index.
- Index de jeu d'un inscrit modifiable par le secrétariat ou l'administrateur, pour la compétition seulement, tracé au journal (Ol, 2 janv. 2027) ; 0 au départ pour une équipe. Parcours spécial en stroke play : net = brut − index de jeu, sans répartition par trou.
- Heures de départ facultatives (Ol, 2 janv. 2027) : la saisie peut s'ouvrir sans tirage ; le secrétariat saisit alors les cartes.
- Sans index (pourcentage 0) : stroke play brut, un seul classement.
- Une équipe ou un joueur sans fiche est inscrit par son nom, par le personnel ; le secrétariat saisit et valide sa carte d'après la carte papier signée, sans contresignature dans l'appli. Ce nom reste modifiable par le personnel tant que la compétition n'est pas terminée.
- Carte en ligne des équipes : adresse spéciale par compétition, identifiant d'équipe et mot de passe commun, sans compte (Ol, 2 janv. 2027). Accès limité à la carte de l'équipe ; fermé à la main ou à la clôture.
- Épreuve par équipes (scramble) : liste des joueurs avec handicap, équipe choisie pour chacun par le secrétariat (Ol, 2 janv. 2027). Aucune formule de handicap d'équipe n'est décidée : l'index de jeu de l'équipe se saisit.
- Classements brut et net ; départage sur les 9, 6, 3 derniers trous puis le dernier.

## Index club
1. Score par trou plafonné au double bogey net : par + 2 + coups reçus.
2. Différentiel 18 trous = brut ajusté − par. Carte 9 trous : différentiel × 2.
3. Index = moyenne des 8 meilleurs différentiels des 20 dernières cartes, arrondie à 0,1, plafonnée à 54.
4. Moins de 20 cartes : 1–2 → comité ; 3–5 → 1 ; 6–8 → 2 ; 9–11 → 3 ; 12–14 → 4 ; 15–16 → 5 ; 17–18 → 6 ; 19 → 7.
5. L'index ne remonte pas de plus de 5,0 au-dessus de son plus bas niveau des 12 derniers mois.
6. Index de jeu = index arrondi à l'entier × pourcentage de la formule (100 % par défaut).
7. Cartes comptées : compétitions du club, et parties amicales déclarées avant le départ et contresignées.
8. Un index par club ; en compétition dans l'autre club, index de jeu fixé par le comité d'accueil.

## Encaissements
- V1 : saisie manuelle à l'accueil (objet, montant, mode : espèces, carte, Mobile Money reçu hors application).
- Pas de suppression : annulation par écriture inverse avec motif. Reçu numéroté par club.

## Rôles
Joueur, accueil, secrétariat sportif, comité, administrateur de club, administrateur plateforme. Rôles attribués club par club.
- L'administrateur du club donne et retire les rôles dans Réglages, à partir de l'e-mail du compte ; chaque changement est au journal (Ol, 29 déc. 2026).
- Il ne peut pas retirer son propre rôle d'administrateur, et un club garde toujours au moins un administrateur.

## Comptes
- Un compte n'est relié à une fiche existante qu'après confirmation de l'e-mail, si une seule fiche sans compte porte cet e-mail et n'a aucun rôle. Sinon (couple, famille), une fiche neuve est créée et l'accueil relie le compte depuis la demande d'adhésion.
- La table `joueurs` ne s'écrit que par les fonctions de la base, jamais directement.

## Mots de passe
- Oublié : lien envoyé par e-mail. Changement depuis « Mon golf » : l'ancien mot de passe est demandé. Les autres appareils sont déconnectés.
- Un compte à simple identifiant n'a pas d'e-mail : seul l'administrateur de l'appli peut changer son mot de passe, dans Supabase.

## Identité visuelle
- Couleurs relevées sur le logo de Yaoundé (Ol, 28 déc. 2026) : vert `#00501c` pour les actions, violet `#632c80` pour le choix et le départ du joueur, or `#f5a00f` pour l'appel principal sur fond vert.
- Chaque club a son identité (`src/lib/identite-club.ts`, couleurs dans `src/app/globals.css`). Nkoabe garde une version neutre tant que son logo n'est pas fourni.
