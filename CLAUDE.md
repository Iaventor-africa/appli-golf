# Consignes pour Claude Code

@AGENTS.md

## Projet

GOLF237 (dépôt `appli-golf`) : gestion de deux clubs de golf au Cameroun (membres, départs, compétitions, index club, encaissements).
Gratuite pour les clubs et les joueurs. Règles métier : `docs/regles-metier.md`. Ordre des lots : `docs/plan.md`.

## Règles

- Langue : interface, noms de tables, noms de fonctions métier et commentaires en français.
- Cloisonnement : toute nouvelle table porte un `club_id` (ou dépend d'une table qui en porte un), a la RLS activée
  et des politiques écrites dans la même migration. Jamais de clé `service_role` côté navigateur.
- Migrations : un fichier numéroté par changement dans `supabase/migrations/`, jamais de modification d'une migration déjà appliquée.
- Index : il n'est jamais saisi, il est recalculé par `src/lib/index-club.ts` à partir des cartes validées.
  Toute modification de la formule s'accompagne d'un test.
- Encaissements : jamais de suppression ; une annulation est une écriture inverse avec motif.
- Actions sensibles (correction d'index, annulation, suppression de réservation par le personnel) : une ligne dans `journal_audit`.
- Paramètres chiffrés (intervalle des départs, délai de réservation, tarifs) : en base, par club, jamais en dur.
- Aide et guide : toute fonctionnalité ou règle qui change met à jour, dans la même modification, `src/lib/aide.ts` (FAQ par rôle)
  et `src/lib/guide-admin.ts` (procédures, droits, règles) ; chaque mise en ligne ajoute sa version en tête de `VERSIONS`. Rien n'y est effacé.
- Avant de terminer une tâche : `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
- Paiement en ligne Orange Money : décidé le 29 déc. 2026, voir `docs/paiement-orange-money.md`. Aucune clé du prestataire dans le dépôt (public).
- Hors périmètre V1 : paiement en ligne MTN MoMo, caisse proshop/restauration, WHS fédéral, multi-devises.
