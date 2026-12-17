# Appli Golf

Application web de gestion de clubs de golf : membres, départs, compétitions, index club, encaissements.
Clubs de lancement : Nkoabe Golf Club et Yaoundé Golf & Country Club.

## État

Lot 0 (socle) : projet Next.js, schéma de base avec cloisonnement par club, calcul d'index testé.
Aucun écran métier pour l'instant. Le plan de lots est dans `docs/plan.md`.

## Démarrer

```bash
npm install
cp .env.example .env.local   # puis renseigner l'URL et la clé anon du projet Supabase
npm run dev
```

## Base de données

1. Créer un projet sur supabase.com.
2. Exécuter `supabase/migrations/0001_socle.sql` puis `supabase/seed.sql` (éditeur SQL, ou `supabase db push` avec la CLI).
3. Créer votre compte dans l'application, puis vous déclarer administrateur plateforme :
   `insert into public.admins_plateforme values ('<votre id auth.users>');`

La migration n'a pas encore été exécutée sur une vraie base : la relire au premier passage.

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
