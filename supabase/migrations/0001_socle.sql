-- Lot 0 — Socle : clubs, parcours, joueurs, adhésions, rôles, journal d'audit.
-- Cloisonnement : chaque ligne est rattachée à un club et les politiques RLS
-- n'ouvrent une ligne qu'aux personnes ayant un rôle dans ce club.

create type public.role_personnel as enum ('accueil', 'sportif', 'comite', 'admin');
create type public.categorie_membre as enum ('membre', 'junior', 'corporate', 'invite');
create type public.statut_adhesion as enum ('actif', 'suspendu');

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique,
  ville text,
  intervalle_departs_min int not null default 10 check (intervalle_departs_min between 5 and 30),
  joueurs_max_par_depart int not null default 4 check (joueurs_max_par_depart between 1 and 4),
  reservation_jours_avance int not null default 7 check (reservation_jours_avance between 0 and 60),
  cree_le timestamptz not null default now()
);

create table public.parcours (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  nom text not null,
  nb_trous int not null check (nb_trous in (9, 18)),
  unique (club_id, nom)
);

create table public.trous (
  id uuid primary key default gen_random_uuid(),
  parcours_id uuid not null references public.parcours on delete cascade,
  numero int not null check (numero between 1 and 18),
  par int not null check (par between 3 and 6),
  ordre_difficulte int not null check (ordre_difficulte between 1 and 18),
  unique (parcours_id, numero),
  unique (parcours_id, ordre_difficulte)
);

-- Un compte joueur, commun à tous les clubs. id = identifiant du compte de connexion.
create table public.joueurs (
  id uuid primary key references auth.users on delete cascade,
  nom text not null,
  prenom text not null,
  telephone text,
  email text,
  date_naissance date,
  cree_le timestamptz not null default now()
);

create table public.adhesions (
  id uuid primary key default gen_random_uuid(),
  joueur_id uuid not null references public.joueurs on delete cascade,
  club_id uuid not null references public.clubs on delete cascade,
  categorie public.categorie_membre not null default 'membre',
  statut public.statut_adhesion not null default 'actif',
  date_adhesion date not null default current_date,
  index_courant numeric(3,1) check (index_courant <= 54),
  index_plancher_12_mois numeric(3,1),
  unique (joueur_id, club_id)
);

create table public.roles (
  joueur_id uuid not null references public.joueurs on delete cascade,
  club_id uuid not null references public.clubs on delete cascade,
  role public.role_personnel not null,
  primary key (joueur_id, club_id, role)
);

create table public.admins_plateforme (
  joueur_id uuid primary key references public.joueurs on delete cascade
);

create table public.journal_audit (
  id bigint generated always as identity primary key,
  club_id uuid not null references public.clubs on delete cascade,
  auteur_id uuid not null references public.joueurs,
  date_action timestamptz not null default now(),
  table_cible text not null,
  ligne_id text not null,
  ancienne_valeur jsonb,
  nouvelle_valeur jsonb,
  motif text not null
);

-- Fonctions d'appui des politiques. SECURITY DEFINER pour lire roles sans récursion RLS.
create function public.est_admin_plateforme() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins_plateforme where joueur_id = (select auth.uid()));
$$;

create function public.a_role(club uuid, roles_admis public.role_personnel[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.roles r
    where r.joueur_id = (select auth.uid()) and r.club_id = club and r.role = any (roles_admis)
  );
$$;

create function public.est_personnel(club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.roles r where r.joueur_id = (select auth.uid()) and r.club_id = club);
$$;

alter table public.clubs enable row level security;
alter table public.parcours enable row level security;
alter table public.trous enable row level security;
alter table public.joueurs enable row level security;
alter table public.adhesions enable row level security;
alter table public.roles enable row level security;
alter table public.admins_plateforme enable row level security;
alter table public.journal_audit enable row level security;

-- Clubs, parcours, trous : lisibles par tout compte connecté, modifiables par l'administrateur du club.
create policy clubs_lecture on public.clubs for select to authenticated using (true);
create policy clubs_creation on public.clubs for insert to authenticated with check (public.est_admin_plateforme());
create policy clubs_modification on public.clubs for update to authenticated
  using (public.a_role(id, '{admin}') or public.est_admin_plateforme())
  with check (public.a_role(id, '{admin}') or public.est_admin_plateforme());

create policy parcours_lecture on public.parcours for select to authenticated using (true);
create policy parcours_ecriture on public.parcours for all to authenticated
  using (public.a_role(club_id, '{admin}')) with check (public.a_role(club_id, '{admin}'));

create policy trous_lecture on public.trous for select to authenticated using (true);
create policy trous_ecriture on public.trous for all to authenticated
  using (exists (select 1 from public.parcours p where p.id = parcours_id and public.a_role(p.club_id, '{admin}')))
  with check (exists (select 1 from public.parcours p where p.id = parcours_id and public.a_role(p.club_id, '{admin}')));

-- Joueurs : chacun voit sa fiche ; le personnel voit les joueurs adhérents de son club.
create policy joueurs_lecture on public.joueurs for select to authenticated using (
  id = (select auth.uid())
  or exists (select 1 from public.adhesions a where a.joueur_id = joueurs.id and public.est_personnel(a.club_id))
);
create policy joueurs_creation on public.joueurs for insert to authenticated with check (id = (select auth.uid()));
create policy joueurs_modification on public.joueurs for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Adhésions : le joueur voit les siennes ; le personnel du club les voit toutes ; accueil et admin les gèrent.
create policy adhesions_lecture on public.adhesions for select to authenticated
  using (joueur_id = (select auth.uid()) or public.est_personnel(club_id));
create policy adhesions_ecriture on public.adhesions for all to authenticated
  using (public.a_role(club_id, '{accueil,admin}')) with check (public.a_role(club_id, '{accueil,admin}'));

-- Rôles : chacun voit les siens ; l'administrateur du club gère ceux de son club.
create policy roles_lecture on public.roles for select to authenticated
  using (joueur_id = (select auth.uid()) or public.a_role(club_id, '{admin}') or public.est_admin_plateforme());
create policy roles_ecriture on public.roles for all to authenticated
  using (public.a_role(club_id, '{admin}') or public.est_admin_plateforme())
  with check (public.a_role(club_id, '{admin}') or public.est_admin_plateforme());

create policy admins_plateforme_lecture on public.admins_plateforme for select to authenticated
  using (joueur_id = (select auth.uid()));

-- Journal d'audit : écrit par le personnel du club, lu par son administrateur, jamais modifié ni supprimé.
create policy audit_lecture on public.journal_audit for select to authenticated
  using (public.a_role(club_id, '{admin}') or public.est_admin_plateforme());
create policy audit_ecriture on public.journal_audit for insert to authenticated
  with check (auteur_id = (select auth.uid()) and public.est_personnel(club_id));
