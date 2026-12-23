-- Lot 1 — Gestion des membres depuis l'appli, tarifs et cotisations.
-- Règles : montants en FCFA entiers, paramètres par club et par saison (année civile) ;
-- un paiement ne se supprime jamais : une annulation est une écriture inverse avec motif,
-- tracée dans journal_audit.

create type public.mode_paiement as enum ('especes', 'carte', 'mobile_money', 'virement');

-- Création d'un membre par l'accueil ou l'administrateur : fiche joueur + adhésion au club.
-- Si une fiche existe déjà avec cet e-mail (membre d'un autre club, ou compte déjà créé), elle est réutilisée.
create function public.creer_membre(
  club uuid, p_prenom text, p_nom text, p_telephone text, p_email text,
  p_date_naissance date, p_categorie public.categorie_membre
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  fiche uuid;
begin
  if not public.a_role(club, '{accueil,admin}') then
    raise exception 'Seuls l''accueil et l''administrateur du club peuvent ajouter un membre.' using errcode = '42501';
  end if;
  if coalesce(trim(p_prenom), '') = '' or coalesce(trim(p_nom), '') = '' then
    raise exception 'Le prénom et le nom sont obligatoires.' using errcode = '22023';
  end if;

  if nullif(trim(p_email), '') is not null then
    select id into fiche from public.joueurs where lower(email) = lower(trim(p_email)) order by cree_le limit 1;
  end if;
  if fiche is null then
    insert into public.joueurs (prenom, nom, telephone, email, date_naissance)
    values (trim(p_prenom), trim(p_nom), nullif(trim(p_telephone), ''), nullif(lower(trim(p_email)), ''), p_date_naissance)
    returning id into fiche;
  end if;

  if exists (select 1 from public.adhesions where joueur_id = fiche and club_id = club) then
    raise exception 'Ce joueur est déjà membre du club.' using errcode = '23505';
  end if;
  insert into public.adhesions (joueur_id, club_id, categorie) values (fiche, club, p_categorie);
  return fiche;
end;
$$;
revoke execute on function public.creer_membre from public, anon;
grant execute on function public.creer_membre to authenticated;

-- Modification d'un membre par l'accueil ou l'administrateur : coordonnées, catégorie, statut.
-- L'index n'est jamais modifié ici (il est recalculé à partir des cartes).
-- Une suspension ou une réactivation est tracée dans journal_audit avec son motif.
create function public.modifier_membre(
  club uuid, joueur uuid, p_prenom text, p_nom text, p_telephone text, p_email text,
  p_date_naissance date, p_categorie public.categorie_membre, p_statut public.statut_adhesion, p_motif text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  avant public.adhesions;
begin
  if not public.a_role(club, '{accueil,admin}') then
    raise exception 'Seuls l''accueil et l''administrateur du club peuvent modifier un membre.' using errcode = '42501';
  end if;
  select * into avant from public.adhesions where joueur_id = joueur and club_id = club;
  if avant.id is null then
    raise exception 'Ce joueur n''est pas membre du club.' using errcode = 'P0002';
  end if;
  if coalesce(trim(p_prenom), '') = '' or coalesce(trim(p_nom), '') = '' then
    raise exception 'Le prénom et le nom sont obligatoires.' using errcode = '22023';
  end if;
  if avant.statut <> p_statut and coalesce(trim(p_motif), '') = '' then
    raise exception 'Indiquez le motif de la suspension ou de la réactivation.' using errcode = '22023';
  end if;

  update public.joueurs set prenom = trim(p_prenom), nom = trim(p_nom),
    telephone = nullif(trim(p_telephone), ''), email = nullif(lower(trim(p_email)), ''),
    date_naissance = p_date_naissance
  where id = joueur;
  update public.adhesions set categorie = p_categorie, statut = p_statut where id = avant.id;

  if avant.statut <> p_statut then
    insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
    values (club, public.mon_joueur_id(), 'adhesions', avant.id::text,
      jsonb_build_object('statut', avant.statut), jsonb_build_object('statut', p_statut), trim(p_motif));
  end if;
end;
$$;
revoke execute on function public.modifier_membre from public, anon;
grant execute on function public.modifier_membre to authenticated;

-- Tarifs de cotisation : un montant par club, saison et catégorie.
create table public.tarifs_cotisation (
  club_id uuid not null references public.clubs on delete cascade,
  saison int not null check (saison between 2020 and 2100),
  categorie public.categorie_membre not null,
  montant int not null check (montant >= 0),
  primary key (club_id, saison, categorie)
);
alter table public.tarifs_cotisation enable row level security;
create policy tarifs_lecture on public.tarifs_cotisation for select to authenticated
  using (public.est_personnel(club_id));
create policy tarifs_ecriture on public.tarifs_cotisation for all to authenticated
  using (public.a_role(club_id, '{admin}')) with check (public.a_role(club_id, '{admin}'));

-- Cotisation due par un membre pour une saison.
create table public.cotisations (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null,
  joueur_id uuid not null,
  saison int not null check (saison between 2020 and 2100),
  montant_du int not null check (montant_du >= 0),
  cree_le timestamptz not null default now(),
  unique (club_id, joueur_id, saison),
  foreign key (joueur_id, club_id) references public.adhesions (joueur_id, club_id) on delete cascade
);
alter table public.cotisations enable row level security;
create policy cotisations_lecture on public.cotisations for select to authenticated
  using (joueur_id = public.mon_joueur_id() or public.est_personnel(club_id));
create policy cotisations_creation on public.cotisations for insert to authenticated
  with check (public.a_role(club_id, '{accueil,admin}'));
create policy cotisations_modification on public.cotisations for update to authenticated
  using (public.a_role(club_id, '{admin}')) with check (public.a_role(club_id, '{admin}'));

-- Paiements reçus. Jamais modifiés ni supprimés ; une annulation est une ligne négative.
create table public.paiements_cotisation (
  id bigint generated always as identity primary key,
  cotisation_id uuid not null references public.cotisations on delete restrict,
  club_id uuid not null references public.clubs,
  montant int not null check (montant <> 0),
  mode public.mode_paiement not null,
  recu_le date not null default current_date,
  saisi_par uuid not null references public.joueurs,
  saisi_le timestamptz not null default now(),
  annule_paiement_id bigint unique references public.paiements_cotisation,
  motif text,
  check ((montant > 0 and annule_paiement_id is null) or (montant < 0 and annule_paiement_id is not null and coalesce(trim(motif), '') <> ''))
);
alter table public.paiements_cotisation enable row level security;
create policy paiements_lecture on public.paiements_cotisation for select to authenticated
  using (
    public.est_personnel(club_id)
    or exists (select 1 from public.cotisations c where c.id = cotisation_id and c.joueur_id = public.mon_joueur_id())
  );
create policy paiements_creation on public.paiements_cotisation for insert to authenticated
  with check (
    montant > 0
    and saisi_par = public.mon_joueur_id()
    and public.a_role(club_id, '{accueil,admin}')
    and exists (select 1 from public.cotisations c where c.id = cotisation_id and c.club_id = paiements_cotisation.club_id)
  );

-- Annulation d'un paiement : écriture inverse + ligne au journal d'audit, en une seule opération.
create function public.annuler_paiement_cotisation(paiement bigint, p_motif text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  p public.paiements_cotisation;
  moi uuid := public.mon_joueur_id();
  inverse bigint;
begin
  select * into p from public.paiements_cotisation where id = paiement;
  if p.id is null or p.montant < 0 then
    raise exception 'Paiement introuvable.' using errcode = 'P0002';
  end if;
  if not public.a_role(p.club_id, '{accueil,admin}') then
    raise exception 'Seuls l''accueil et l''administrateur du club peuvent annuler un paiement.' using errcode = '42501';
  end if;
  if coalesce(trim(p_motif), '') = '' then
    raise exception 'Le motif de l''annulation est obligatoire.' using errcode = '22023';
  end if;
  if exists (select 1 from public.paiements_cotisation where annule_paiement_id = paiement) then
    raise exception 'Ce paiement est déjà annulé.' using errcode = '23505';
  end if;

  insert into public.paiements_cotisation (cotisation_id, club_id, montant, mode, saisi_par, annule_paiement_id, motif)
  values (p.cotisation_id, p.club_id, -p.montant, p.mode, moi, p.id, trim(p_motif))
  returning id into inverse;

  insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
  values (p.club_id, moi, 'paiements_cotisation', p.id::text, to_jsonb(p), jsonb_build_object('annule_par', inverse), trim(p_motif));
  return inverse;
end;
$$;
revoke execute on function public.annuler_paiement_cotisation from public, anon;
grant execute on function public.annuler_paiement_cotisation to authenticated;
