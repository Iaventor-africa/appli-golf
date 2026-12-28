-- Lot 2 — Feuille de départs et réservations.
-- Réglages par club (en base, jamais en dur) : intervalle, joueurs par départ, délai de réservation (déjà dans clubs),
-- heures du premier et du dernier départ, délai d'annulation libre pour le joueur.
-- Écritures uniquement par fonctions : elles contrôlent la capacité, les créneaux, les délais et tracent
-- dans journal_audit l'annulation d'une réservation par le personnel.

alter table public.clubs
  add column heure_premier_depart time not null default '07:00',
  add column heure_dernier_depart time not null default '15:00',
  add column annulation_jours_avant int not null default 1 check (annulation_jours_avant between 0 and 7),
  add constraint clubs_heures_departs check (heure_premier_depart < heure_dernier_depart);

create type public.statut_reservation as enum ('reservee', 'arrivee', 'absente', 'annulee');

-- Une ligne par joueur sur un départ. Un invité sans fiche n'a qu'un nom.
create table public.reservations_depart (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  jour date not null,
  heure time not null,
  joueur_id uuid references public.joueurs on delete cascade,
  nom_invite text,
  reserve_par uuid not null references public.joueurs,
  statut public.statut_reservation not null default 'reservee',
  cree_le timestamptz not null default now(),
  annule_par uuid references public.joueurs,
  annule_le timestamptz,
  motif_annulation text,
  check ((joueur_id is not null) <> (coalesce(trim(nom_invite), '') <> ''))
);
create index reservations_depart_jour on public.reservations_depart (club_id, jour, heure);
-- Un joueur n'a qu'un départ par jour dans un club.
create unique index reservations_depart_un_par_jour on public.reservations_depart (club_id, jour, joueur_id)
  where statut <> 'annulee' and joueur_id is not null;

alter table public.reservations_depart enable row level security;
-- Lecture directe : le personnel du club, et chacun pour ses propres réservations (ou celles qu'il a faites).
-- La feuille du jour, avec les noms, passe par feuille_departs().
create policy reservations_lecture on public.reservations_depart for select to authenticated
  using (public.est_personnel(club_id) or joueur_id = public.mon_joueur_id() or reserve_par = public.mon_joueur_id());

-- Créneaux bloqués (compétition, entretien…).
create table public.blocages_departs (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  jour date not null,
  heure_debut time not null,
  heure_fin time not null,
  motif text not null check (trim(motif) <> ''),
  cree_par uuid not null references public.joueurs,
  check (heure_debut <= heure_fin)
);
alter table public.blocages_departs enable row level security;
create policy blocages_lecture on public.blocages_departs for select to authenticated
  using (public.est_personnel(club_id)
    or exists (select 1 from public.adhesions a where a.club_id = blocages_departs.club_id and a.joueur_id = public.mon_joueur_id()));
create policy blocages_ecriture on public.blocages_departs for all to authenticated
  using (public.a_role(club_id, '{sportif,admin}')) with check (public.a_role(club_id, '{sportif,admin}'));

-- Date du jour à Douala.
create function public.aujourdhui_club() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Africa/Douala')::date $$;

create function public.peut_gerer_departs(club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.a_role(club, '{accueil,starter,admin}');
$$;

-- Contrôles communs à toute inscription sur un départ ; renvoie le nombre de places restantes.
create function public.controler_creneau(club uuid, p_jour date, p_heure time, ajout int) returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.clubs;
  pris int;
begin
  select * into c from public.clubs where id = club;
  if p_heure < c.heure_premier_depart or p_heure > c.heure_dernier_depart
     or (extract(epoch from p_heure - c.heure_premier_depart)::int / 60) % c.intervalle_departs_min <> 0 then
    raise exception 'Ce créneau n''existe pas.' using errcode = '22023';
  end if;
  if exists (select 1 from public.blocages_departs b
             where b.club_id = club and b.jour = p_jour and p_heure between b.heure_debut and b.heure_fin) then
    raise exception 'Ce créneau est bloqué.' using errcode = '22023';
  end if;
  select count(*) into pris from public.reservations_depart
  where club_id = club and jour = p_jour and heure = p_heure and statut <> 'annulee';
  if pris + ajout > c.joueurs_max_par_depart then
    raise exception 'Il ne reste que % place(s) sur ce départ.', greatest(c.joueurs_max_par_depart - pris, 0) using errcode = '23514';
  end if;
  return c.joueurs_max_par_depart - pris - ajout;
end;
$$;
revoke execute on function public.controler_creneau from public, anon;

-- Réservation par un membre actif du club, pour lui et ses invités éventuels.
create function public.reserver_depart(club uuid, p_jour date, p_heure time, invites text[] default '{}')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := public.mon_joueur_id();
  c public.clubs;
  nom text;
begin
  select * into c from public.clubs where id = club;
  if moi is null or not exists (select 1 from public.adhesions where club_id = club and joueur_id = moi and statut = 'actif') then
    raise exception 'Seuls les membres actifs du club peuvent réserver.' using errcode = '42501';
  end if;
  if p_jour < public.aujourdhui_club() or p_jour > public.aujourdhui_club() + c.reservation_jours_avance then
    raise exception 'La réservation est ouverte jusqu''à % jours à l''avance.', c.reservation_jours_avance using errcode = '22023';
  end if;
  if p_jour = public.aujourdhui_club() and p_heure <= (now() at time zone 'Africa/Douala')::time then
    raise exception 'Ce départ est déjà passé.' using errcode = '22023';
  end if;
  invites := array(select trim(x) from unnest(coalesce(invites, '{}')) x where trim(x) <> '');
  perform public.controler_creneau(club, p_jour, p_heure, 1 + coalesce(array_length(invites, 1), 0));
  begin
    insert into public.reservations_depart (club_id, jour, heure, joueur_id, reserve_par)
    values (club, p_jour, p_heure, moi, moi);
  exception when unique_violation then
    raise exception 'Vous avez déjà un départ ce jour-là.' using errcode = '23505';
  end;
  foreach nom in array invites loop
    insert into public.reservations_depart (club_id, jour, heure, nom_invite, reserve_par)
    values (club, p_jour, p_heure, nom, moi);
  end loop;
end;
$$;
revoke execute on function public.reserver_depart from public, anon;
grant execute on function public.reserver_depart to authenticated;

-- Ajout par l'accueil, le starter ou l'administrateur : un membre du club ou un invité, sans délai de réservation.
create function public.ajouter_au_depart(club uuid, p_jour date, p_heure time, p_joueur uuid, p_nom_invite text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.peut_gerer_departs(club) then
    raise exception 'Seuls l''accueil, le starter et l''administrateur gèrent la feuille de départs.' using errcode = '42501';
  end if;
  if p_joueur is not null and not exists (select 1 from public.adhesions where club_id = club and joueur_id = p_joueur) then
    raise exception 'Ce joueur n''est pas membre du club : ajoutez-le comme invité.' using errcode = '22023';
  end if;
  perform public.controler_creneau(club, p_jour, p_heure, 1);
  begin
    insert into public.reservations_depart (club_id, jour, heure, joueur_id, nom_invite, reserve_par)
    values (club, p_jour, p_heure, p_joueur, case when p_joueur is null then trim(p_nom_invite) end, public.mon_joueur_id());
  exception when unique_violation then
    raise exception 'Ce joueur a déjà un départ ce jour-là.' using errcode = '23505';
  when check_violation then
    raise exception 'Choisissez un membre ou saisissez le nom de l''invité.' using errcode = '22023';
  end;
end;
$$;
revoke execute on function public.ajouter_au_depart from public, anon;
grant execute on function public.ajouter_au_depart to authenticated;

-- Annulation. Le joueur (ou celui qui a réservé) annule librement jusqu'au délai du club ;
-- le personnel annule à tout moment, avec un motif tracé dans journal_audit.
create function public.annuler_reservation_depart(reservation uuid, p_motif text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.reservations_depart;
  c public.clubs;
  moi uuid := public.mon_joueur_id();
  par_personnel boolean;
begin
  select * into r from public.reservations_depart where id = reservation;
  if r.id is null or r.statut = 'annulee' then
    raise exception 'Réservation introuvable.' using errcode = 'P0002';
  end if;
  select * into c from public.clubs where id = r.club_id;
  par_personnel := public.peut_gerer_departs(r.club_id);
  if not par_personnel then
    if moi is null or (r.joueur_id is distinct from moi and r.reserve_par <> moi) then
      raise exception 'Vous ne pouvez annuler que vos propres réservations.' using errcode = '42501';
    end if;
    if r.jour < public.aujourdhui_club() + c.annulation_jours_avant then
      raise exception 'Le délai d''annulation est passé : adressez-vous à l''accueil.' using errcode = '42501';
    end if;
  elsif coalesce(trim(p_motif), '') = '' then
    raise exception 'Le motif de l''annulation est obligatoire.' using errcode = '22023';
  end if;

  update public.reservations_depart
  set statut = 'annulee', annule_par = moi, annule_le = now(), motif_annulation = nullif(trim(p_motif), '')
  where id = r.id;
  -- Un joueur qui annule sa place annule aussi celles de ses invités sur ce départ.
  if not par_personnel and r.joueur_id = moi then
    update public.reservations_depart
    set statut = 'annulee', annule_par = moi, annule_le = now(), motif_annulation = 'Annulé avec la réservation du membre'
    where club_id = r.club_id and jour = r.jour and heure = r.heure and reserve_par = moi
      and joueur_id is null and statut <> 'annulee';
  end if;
  if par_personnel then
    insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
    values (r.club_id, moi, 'reservations_depart', r.id::text, to_jsonb(r), jsonb_build_object('statut', 'annulee'), trim(p_motif));
  end if;
end;
$$;
revoke execute on function public.annuler_reservation_depart from public, anon;
grant execute on function public.annuler_reservation_depart to authenticated;

-- Arrivée ou absence, par l'accueil, le starter ou l'administrateur.
create function public.pointer_depart(reservation uuid, p_statut public.statut_reservation) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.reservations_depart;
begin
  select * into r from public.reservations_depart where id = reservation;
  if r.id is null or r.statut = 'annulee' or p_statut = 'annulee' then
    raise exception 'Réservation introuvable.' using errcode = 'P0002';
  end if;
  if not public.peut_gerer_departs(r.club_id) then
    raise exception 'Seuls l''accueil, le starter et l''administrateur pointent les arrivées.' using errcode = '42501';
  end if;
  update public.reservations_depart set statut = p_statut where id = r.id;
end;
$$;
revoke execute on function public.pointer_depart from public, anon;
grant execute on function public.pointer_depart to authenticated;

-- Fin de journée : les joueurs non arrivés d'un jour passé (ou du jour même) sont marqués absents.
create function public.marquer_absents(club uuid, p_jour date) returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  if not public.peut_gerer_departs(club) then
    raise exception 'Seuls l''accueil, le starter et l''administrateur pointent les arrivées.' using errcode = '42501';
  end if;
  if p_jour > public.aujourdhui_club() then
    raise exception 'Ce jour n''est pas encore passé.' using errcode = '22023';
  end if;
  update public.reservations_depart set statut = 'absente'
  where club_id = club and jour = p_jour and statut = 'reservee';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.marquer_absents from public, anon;
grant execute on function public.marquer_absents to authenticated;

-- Feuille d'un jour, avec les noms, pour le personnel et les membres du club.
-- Un membre voit « Prénom N. » des autres joueurs ; le personnel voit les noms complets et le statut.
create function public.feuille_departs(club uuid, p_jour date)
returns table (reservation_id uuid, heure time, joueur_id uuid, nom text, statut public.statut_reservation,
               invite boolean, reserve_par_moi boolean, est_moi boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  moi uuid := public.mon_joueur_id();
  personnel boolean := public.est_personnel(club);
begin
  if not personnel and not exists (select 1 from public.adhesions a where a.club_id = club and a.joueur_id = moi) then
    raise exception 'Réservé aux membres et au personnel du club.' using errcode = '42501';
  end if;
  return query
  select r.id, r.heure, r.joueur_id,
    case
      when r.joueur_id is null then r.nom_invite || ' (invité)'
      when personnel or r.joueur_id = moi then j.prenom || ' ' || j.nom
      else j.prenom || ' ' || left(j.nom, 1) || '.'
    end,
    r.statut, r.joueur_id is null, r.reserve_par = moi, r.joueur_id = moi
  from public.reservations_depart r
  left join public.joueurs j on j.id = r.joueur_id
  where r.club_id = club and r.jour = p_jour and r.statut <> 'annulee'
  order by r.heure, r.cree_le;
end;
$$;
revoke execute on function public.feuille_departs from public, anon;
grant execute on function public.feuille_departs to authenticated;
