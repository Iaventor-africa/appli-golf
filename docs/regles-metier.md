# Règles métier V1

Les valeurs chiffrées sont des paramètres par club. « À confirmer » = hypothèse de départ.

## Départs
- Un départ toutes les 10 minutes, du trou 1, 4 joueurs au maximum (à confirmer).
- Réservation ouverte 7 jours à l'avance pour les membres ; invités ajoutés par un membre ou par l'accueil (à confirmer).
- Annulation libre jusqu'à la veille ; ensuite seul l'accueil peut annuler (à confirmer).
- Un joueur ne peut pas avoir deux départs le même jour dans le même club.
- L'accueil enregistre les arrivées ; un joueur non arrivé est marqué absent en fin de journée.
- Les jours de compétition, les créneaux de la compétition sont bloqués à la réservation.

## Membres et cotisations
- Une adhésion par joueur et par club : catégorie (membre, junior, corporate, invité), statut (actif, suspendu).
- Une cotisation par membre et par saison. Un membre en retard peut réserver ; le blocage est une option du club.
- Saison = année civile. Tarif par club, saison et catégorie, saisi par l'administrateur du club (montants réels à fournir).
- L'accueil crée les cotisations de la saison pour les membres actifs, au tarif de leur catégorie, puis enregistre les paiements reçus (espèces, carte, Mobile Money reçu à l'accueil, virement). Paiement en plusieurs fois possible.
- Un paiement ne se modifie ni ne se supprime : une annulation crée une écriture inverse avec motif, et une ligne dans `journal_audit`.
- Une suspension ou réactivation de membre exige un motif, tracé dans `journal_audit`.
- Green-fee invité : 20 000 FCFA. Droits de jeu : à fournir.

## Compétitions
- Formules : Stableford individuel, stroke play net, scramble à 2.
- Inscription en ligne jusqu'à une date limite ; droit de jeu réglé à l'accueil, sans remboursement.
- Tirage : parties de 3 ou 4, par ordre d'index ou aléatoire ; ajustement manuel possible avant publication.
- Score saisi trou par trou par le joueur, contresigné par son marqueur, validé par le secrétariat.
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
