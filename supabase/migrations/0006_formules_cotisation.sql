-- Formules de cotisation : le tarif ne dépend pas que de la catégorie, mais de la formule choisie
-- (nationalité, âge, seul / couple / famille). S'y ajoute un droit d'entrée, payé une fois.
-- Un couple ou une famille paie une seule cotisation : les autres membres sont rattachés au titulaire.

create type public.nature_somme_due as enum ('cotisation', 'droit_entree');

-- Remplace tarifs_cotisation (un montant par catégorie), vide à cette date : on s'arrête si ce n'est plus le cas.
do $$ begin
  if exists (select 1 from public.tarifs_cotisation) then
    raise exception 'tarifs_cotisation contient des lignes : à reprendre à la main avant cette migration.';
  end if;
end $$;
drop table public.tarifs_cotisation;

create table public.formules_cotisation (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  saison int not null check (saison between 2020 and 2100),
  nature public.nature_somme_due not null default 'cotisation',
  libelle text not null check (trim(libelle) <> ''),
  montant int not null check (montant >= 0),
  ordre int not null default 0,
  unique (club_id, saison, nature, libelle)
);
alter table public.formules_cotisation enable row level security;
create policy formules_lecture on public.formules_cotisation for select to authenticated
  using (public.est_personnel(club_id));
create policy formules_ecriture on public.formules_cotisation for all to authenticated
  using (public.a_role(club_id, '{admin}')) with check (public.a_role(club_id, '{admin}'));

-- Formule habituelle du membre (libellé, stable d'une saison à l'autre) et titulaire éventuel.
alter table public.adhesions
  add column formule text,
  add column titulaire_id uuid references public.joueurs on delete set null,
  add constraint adhesions_titulaire_distinct check (titulaire_id is null or titulaire_id <> joueur_id);

-- Une cotisation ou un droit d'entrée, avec le libellé de la formule appliquée.
alter table public.cotisations
  add column nature public.nature_somme_due not null default 'cotisation',
  add column libelle text,
  drop constraint cotisations_club_id_joueur_id_saison_key,
  add constraint cotisations_unicite unique (club_id, joueur_id, saison, nature);

-- creer_membre et modifier_membre prennent maintenant la formule et le titulaire.
drop function public.creer_membre(uuid, text, text, text, text, date, public.categorie_membre);
drop function public.modifier_membre(uuid, uuid, text, text, text, text, date, public.categorie_membre, public.statut_adhesion, text);

-- Le titulaire doit être membre du même club, et ne pas être lui-même rattaché.
create function public.verifier_titulaire(club uuid, joueur uuid, titulaire uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if titulaire is null then return; end if;
  if titulaire = joueur then
    raise exception 'Un membre ne peut pas être rattaché à lui-même.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.adhesions where club_id = club and joueur_id = titulaire and titulaire_id is null) then
    raise exception 'Le titulaire doit être un membre du club qui n''est pas lui-même rattaché.' using errcode = '22023';
  end if;
  if exists (select 1 from public.adhesions where club_id = club and titulaire_id = joueur) then
    raise exception 'Ce membre est titulaire d''autres membres : il ne peut pas être rattaché.' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.verifier_titulaire from public, anon;

create function public.creer_membre(
  club uuid, p_prenom text, p_nom text, p_telephone text, p_email text,
  p_date_naissance date, p_categorie public.categorie_membre, p_formule text, p_titulaire uuid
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
  perform public.verifier_titulaire(club, fiche, p_titulaire);
  insert into public.adhesions (joueur_id, club_id, categorie, formule, titulaire_id)
  values (fiche, club, p_categorie, nullif(trim(p_formule), ''), p_titulaire);
  return fiche;
end;
$$;
revoke execute on function public.creer_membre from public, anon;
grant execute on function public.creer_membre to authenticated;

create function public.modifier_membre(
  club uuid, joueur uuid, p_prenom text, p_nom text, p_telephone text, p_email text,
  p_date_naissance date, p_categorie public.categorie_membre, p_statut public.statut_adhesion, p_motif text,
  p_formule text, p_titulaire uuid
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
  perform public.verifier_titulaire(club, joueur, p_titulaire);

  update public.joueurs set prenom = trim(p_prenom), nom = trim(p_nom),
    telephone = nullif(trim(p_telephone), ''), email = nullif(lower(trim(p_email)), ''),
    date_naissance = p_date_naissance
  where id = joueur;
  update public.adhesions set categorie = p_categorie, statut = p_statut,
    formule = nullif(trim(p_formule), ''), titulaire_id = p_titulaire
  where id = avant.id;

  if avant.statut <> p_statut then
    insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
    values (club, public.mon_joueur_id(), 'adhesions', avant.id::text,
      jsonb_build_object('statut', avant.statut), jsonb_build_object('statut', p_statut), trim(p_motif));
  end if;
end;
$$;
revoke execute on function public.modifier_membre from public, anon;
grant execute on function public.modifier_membre to authenticated;
