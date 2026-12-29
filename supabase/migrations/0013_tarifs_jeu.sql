-- Tarifs de jeu affichés aux joueurs : green fees, practice, caddies. Affichage seulement, aucun encaissement.
-- (0012 est prise par l'attribution des rôles.)
-- Ce sont des prix publics : tout compte connecté les lit, même sans adhésion, car le green fee
-- s'adresse d'abord aux non-membres. Seul l'administrateur du club les modifie.

create type public.rubrique_tarif as enum ('green_fee', 'practice', 'caddie');

create table public.tarifs_jeu (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  saison int not null check (saison between 2020 and 2100),
  rubrique public.rubrique_tarif not null,
  libelle text not null check (trim(libelle) <> ''),
  montant int not null check (montant >= 0),
  ordre int not null default 0,
  unique (club_id, saison, rubrique, libelle)
);
alter table public.tarifs_jeu enable row level security;
create policy tarifs_jeu_lecture on public.tarifs_jeu for select to authenticated using (true);
create policy tarifs_jeu_ecriture on public.tarifs_jeu for all to authenticated
  using (public.a_role(club_id, '{admin}')) with check (public.a_role(club_id, '{admin}'));
