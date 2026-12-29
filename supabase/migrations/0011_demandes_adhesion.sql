-- Demandes d'adhésion : un joueur qui a créé son compte demande à rejoindre un club ;
-- l'accueil (ou l'administrateur) accepte ou refuse (Ol, 29 déc. 2026).
-- Écritures uniquement par fonctions. Accepter crée l'adhésion, ou rattache le compte à la fiche
-- que le club avait déjà (membre enregistré sans e-mail, ou avec un autre e-mail).

create type public.statut_demande as enum ('en_attente', 'acceptee', 'refusee', 'retiree');

create table public.demandes_adhesion (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  joueur_id uuid not null references public.joueurs on delete cascade,
  message text check (length(message) <= 500),
  statut public.statut_demande not null default 'en_attente',
  cree_le timestamptz not null default now(),
  traitee_par uuid references public.joueurs on delete set null,
  traitee_le timestamptz,
  motif_refus text,
  check (statut <> 'refusee' or coalesce(trim(motif_refus), '') <> '')
);
create index demandes_adhesion_club on public.demandes_adhesion (club_id, statut, cree_le);
-- Une seule demande en attente par joueur et par club.
create unique index demandes_adhesion_une_en_attente on public.demandes_adhesion (joueur_id, club_id)
  where statut = 'en_attente';

alter table public.demandes_adhesion enable row level security;
-- Lecture : le joueur pour ses demandes, l'accueil et l'administrateur pour celles de leur club.
-- Pas de politique d'écriture : tout passe par les fonctions ci-dessous.
create policy demandes_lecture on public.demandes_adhesion for select to authenticated
  using (joueur_id = public.mon_joueur_id() or public.a_role(club_id, '{accueil,admin}'));

-- Le joueur connecté demande à rejoindre un club.
create function public.demander_adhesion(club uuid, p_message text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := public.mon_joueur_id();
  demande uuid;
begin
  if moi is null then
    raise exception 'Votre compte n''a pas de fiche joueur.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clubs where id = club) then
    raise exception 'Club introuvable.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.adhesions where joueur_id = moi and club_id = club) then
    raise exception 'Vous êtes déjà membre de ce club.' using errcode = '23505';
  end if;
  if length(trim(p_message)) > 500 then
    raise exception 'Le message est trop long (500 caractères au maximum).' using errcode = '22023';
  end if;
  insert into public.demandes_adhesion (club_id, joueur_id, message)
  values (club, moi, nullif(trim(p_message), ''))
  on conflict (joueur_id, club_id) where statut = 'en_attente' do nothing
  returning id into demande;
  if demande is null then
    raise exception 'Votre demande est déjà en attente.' using errcode = '23505';
  end if;
  return demande;
end;
$$;
revoke execute on function public.demander_adhesion from public, anon;
grant execute on function public.demander_adhesion to authenticated;

-- Le joueur retire sa demande tant qu'elle n'est pas traitée.
create function public.retirer_demande_adhesion(demande uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.demandes_adhesion set statut = 'retiree', traitee_le = now()
  where id = demande and joueur_id = public.mon_joueur_id() and statut = 'en_attente';
  if not found then
    raise exception 'Cette demande n''est plus en attente.' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.retirer_demande_adhesion from public, anon;
grant execute on function public.retirer_demande_adhesion to authenticated;

-- Les demandes d'un club avec les coordonnées du joueur. Le personnel ne lit pas la fiche d'un joueur
-- qui n'est pas encore membre : seule cette fonction la montre, le temps de la demande.
create function public.demandes_du_club(club uuid) returns table (
  id uuid, statut public.statut_demande, cree_le timestamptz, message text, motif_refus text, traitee_le timestamptz,
  prenom text, nom text, telephone text, email text, traitee_par_nom text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.a_role(club, '{accueil,admin}') then
    raise exception 'Seuls l''accueil et l''administrateur du club voient les demandes d''adhésion.' using errcode = '42501';
  end if;
  return query
    select d.id, d.statut, d.cree_le, d.message, d.motif_refus, d.traitee_le,
      j.prenom, j.nom,
      case when d.statut = 'en_attente' then j.telephone end,
      case when d.statut = 'en_attente' then j.email end,
      nullif(concat_ws(' ', t.prenom, t.nom), '')
    from public.demandes_adhesion d
    join public.joueurs j on j.id = d.joueur_id
    left join public.joueurs t on t.id = d.traitee_par
    where d.club_id = club and d.statut <> 'retiree'
      and (d.statut = 'en_attente' or d.traitee_le > now() - interval '90 days')
    order by d.cree_le;
end;
$$;
revoke execute on function public.demandes_du_club from public, anon;
grant execute on function public.demandes_du_club to authenticated;

-- Dès qu'un joueur devient membre, sa demande en attente est acceptée,
-- que l'accueil soit passé par la demande ou par « Ajouter un membre ».
create function public.clore_demande_adhesion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.demandes_adhesion
  set statut = 'acceptee', traitee_par = public.mon_joueur_id(), traitee_le = now()
  where joueur_id = new.joueur_id and club_id = new.club_id and statut = 'en_attente';
  return new;
end;
$$;
revoke execute on function public.clore_demande_adhesion() from public, anon, authenticated;
create trigger apres_creation_adhesion
  after insert on public.adhesions
  for each row execute function public.clore_demande_adhesion();

-- Lit et verrouille une demande en attente, après contrôle du rôle. Usage interne aux trois fonctions suivantes.
create function public.prendre_demande(demande uuid) returns public.demandes_adhesion
language plpgsql security definer set search_path = '' as $$
declare
  d public.demandes_adhesion;
begin
  select * into d from public.demandes_adhesion where id = demande for update;
  if d.id is null or not public.a_role(d.club_id, '{accueil,admin}') then
    raise exception 'Seuls l''accueil et l''administrateur du club peuvent traiter une demande.' using errcode = '42501';
  end if;
  if d.statut <> 'en_attente' then
    raise exception 'Cette demande a déjà été traitée ou retirée.' using errcode = 'P0002';
  end if;
  return d;
end;
$$;
revoke execute on function public.prendre_demande from public, anon, authenticated;

-- Accepter : le joueur devient membre du club. Renvoie sa fiche.
create function public.accepter_demande_adhesion(
  demande uuid, p_categorie public.categorie_membre, p_formule text, p_titulaire uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  d public.demandes_adhesion := public.prendre_demande(demande);
begin
  perform public.verifier_titulaire(d.club_id, d.joueur_id, p_titulaire);
  -- La demande est close par le déclencheur apres_creation_adhesion.
  insert into public.adhesions (joueur_id, club_id, categorie, formule, titulaire_id)
  values (d.joueur_id, d.club_id, p_categorie, nullif(trim(p_formule), ''), p_titulaire);
  return d.joueur_id;
end;
$$;
revoke execute on function public.accepter_demande_adhesion from public, anon;
grant execute on function public.accepter_demande_adhesion to authenticated;

-- Accepter en rattachant le compte à la fiche que le club a déjà pour cette personne :
-- son index, ses cotisations et sa catégorie sont conservés, sans doublon.
create function public.rattacher_demande_adhesion(demande uuid, fiche uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  d public.demandes_adhesion := public.prendre_demande(demande);
  ancienne public.joueurs;
  cible public.joueurs;
begin
  select * into ancienne from public.joueurs where id = d.joueur_id for update;
  select * into cible from public.joueurs where id = fiche for update;
  if not exists (select 1 from public.adhesions where joueur_id = fiche and club_id = d.club_id) then
    raise exception 'Cette fiche n''est pas celle d''un membre du club.' using errcode = '22023';
  end if;
  if cible.compte_id is not null then
    raise exception 'Cette fiche est déjà reliée à un autre compte.' using errcode = '23505';
  end if;
  -- Un compte ne doit jamais recevoir des droits du personnel par ce chemin.
  if exists (select 1 from public.roles where joueur_id = fiche)
    or exists (select 1 from public.admins_plateforme where joueur_id = fiche) then
    raise exception 'Cette fiche porte un rôle du personnel : l''administrateur doit d''abord le retirer.' using errcode = '42501';
  end if;
  -- La fiche créée à l'inscription doit être vide : elle va disparaître.
  if exists (select 1 from public.adhesions where joueur_id = ancienne.id)
    or exists (select 1 from public.roles where joueur_id = ancienne.id)
    or exists (select 1 from public.admins_plateforme where joueur_id = ancienne.id)
    or exists (select 1 from public.reservations_depart where joueur_id = ancienne.id)
    or exists (select 1 from public.inscriptions_competition where joueur_id = ancienne.id) then
    raise exception 'Ce compte est déjà utilisé dans un club : acceptez-le comme nouveau membre.' using errcode = '22023';
  end if;

  update public.joueurs set compte_id = null where id = ancienne.id;
  update public.joueurs set compte_id = ancienne.compte_id,
    email = coalesce(ancienne.email, email), telephone = coalesce(telephone, ancienne.telephone)
  where id = fiche;

  -- Les demandes du compte suivent la fiche conservée.
  update public.demandes_adhesion set statut = 'retiree', traitee_le = now() where joueur_id = fiche and statut = 'en_attente';
  update public.demandes_adhesion set joueur_id = fiche where joueur_id = ancienne.id;
  update public.demandes_adhesion set statut = 'acceptee', traitee_par = public.mon_joueur_id(), traitee_le = now()
  where joueur_id = fiche and statut = 'en_attente'
    and club_id in (select club_id from public.adhesions where joueur_id = fiche);
  delete from public.joueurs where id = ancienne.id;

  insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
  values (d.club_id, public.mon_joueur_id(), 'joueurs', fiche::text,
    jsonb_build_object('email', cible.email, 'compte_id', null),
    jsonb_build_object('email', coalesce(ancienne.email, cible.email), 'compte_id', ancienne.compte_id),
    'Compte rattaché à la fiche existante (demande d''adhésion)');
  return fiche;
end;
$$;
revoke execute on function public.rattacher_demande_adhesion from public, anon;
grant execute on function public.rattacher_demande_adhesion to authenticated;

-- Refuser, avec un motif que le joueur verra. Le refus est tracé au journal.
create function public.refuser_demande_adhesion(demande uuid, p_motif text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.demandes_adhesion := public.prendre_demande(demande);
begin
  if coalesce(trim(p_motif), '') = '' then
    raise exception 'Indiquez le motif du refus : le joueur le verra.' using errcode = '22023';
  end if;
  update public.demandes_adhesion
  set statut = 'refusee', motif_refus = trim(p_motif), traitee_par = public.mon_joueur_id(), traitee_le = now()
  where id = d.id;
  insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
  values (d.club_id, public.mon_joueur_id(), 'demandes_adhesion', d.id::text,
    jsonb_build_object('statut', d.statut), jsonb_build_object('statut', 'refusee'), trim(p_motif));
end;
$$;
revoke execute on function public.refuser_demande_adhesion from public, anon;
grant execute on function public.refuser_demande_adhesion to authenticated;
