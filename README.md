# GOLF237

Application web de gestion de clubs de golf : membres, départs, compétitions, index club, encaissements.
Clubs de lancement : Nkoabe Golf Club et Yaoundé Golf & Country Club.

## État

Lot 0 (socle) : schéma avec cloisonnement par club, calcul d'index testé, comptes et pages protégées par rôle.
Aucun écran métier pour l'instant. Le plan de lots est dans `docs/plan.md`.

## Démarrer

```bash
npm install
cp .env.example .env.local   # puis renseigner l'URL et la clé anon du projet Supabase
npm run dev
```

## Base de données

1. Créer un projet sur supabase.com.
2. Exécuter les migrations de `supabase/migrations/` dans l'ordre, puis `supabase/seed.sql` (éditeur SQL, ou `supabase db push` avec la CLI).
3. Créer votre compte dans l'application, puis vous déclarer administrateur plateforme :
   `insert into public.admins_plateforme values ('<votre id auth.users>');`

Base de développement : projet Supabase `hyljivsbjfimtvqguvtl` (organisation Appli Golf), migrations 0001 et 0002 appliquées.

## Comptes et données de test

- `supabase/tests/membres-fictifs.sql` : 10 membres fictifs (5 par club), sans compte.
- Comptes à identifiant : créés dans Supabase (Authentication, Add user) avec l'adresse `identifiant@appligolf.test` ;
  on se connecte ensuite en tapant seulement l'identifiant. Mots de passe hors du dépôt. À supprimer avant les vraies données.

## E-mails de connexion

Sans serveur d'envoi à soi, Supabase n'écrit qu'aux membres de l'organisation Supabase. Fait le 29 déc. 2026 ; à refaire sur un nouveau projet Supabase :

1. Authentication, Emails, SMTP Settings : brancher un service d'envoi.
2. Authentication, Emails, Templates : remplacer le lien, pour qu'il marche aussi depuis l'appli installée sur le téléphone.
   - « Confirm signup » : `{{ .SiteURL }}/auth/confirmer?token_hash={{ .TokenHash }}&type=email`
   - « Reset password » : `{{ .SiteURL }}/auth/confirmer?token_hash={{ .TokenHash }}&type=recovery`

## Test de cloisonnement

Coller `supabase/tests/cloisonnement.sql` dans l'éditeur SQL et l'exécuter. Il crée deux comptes fictifs, un par club,
vérifie 10 contrôles pour chacun, puis annule tout. Le résultat attendu s'affiche comme une erreur :
`CLOISONNEMENT OK : 2 comptes x 10 contrôles, aucune fuite entre les clubs`. À relancer après chaque migration.

`supabase/tests/parcours-comptes.sql` vérifie de la même façon la liaison des comptes aux fiches (résultat attendu : `COMPTES OK`).

## Pages

| Page | Accès |
| --- | --- |
| `/connexion` | Connexion et création de compte |
| `/mot-de-passe-oublie` | Tout le monde : demande d'un lien par e-mail |
| `/jeu` | Tout le monde : le jeu Green Legacy (mise à jour : `docs/green-legacy.md`) |
| `/compte/mot-de-passe` | Compte connecté : changer son mot de passe |
| `/compte` | Compte connecté : clubs, adhésions, rôles |
| `/club/[clubId]` | Tout rôle du personnel dans ce club |
| `/club/[clubId]/membres` | Tout rôle du personnel : liste et recherche des membres |
| `/club/[clubId]/admin` | Administrateur du club |

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur local |
| `npm test` | Tests du calcul d'index |
| `npm run typecheck` | Vérification TypeScript |
| `npm run lint` | ESLint |
| `npm run build` | Compilation de production |

## Structure

- `src/lib/index-club.ts` : formule d'index club (fonctions pures) et ses tests.
- `src/lib/supabase/` : clients Supabase navigateur et serveur.
- `supabase/migrations/` : schéma et politiques de sécurité par ligne (RLS).
- `docs/` : règles métier et plan de lots.
