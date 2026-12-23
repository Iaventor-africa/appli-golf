-- Lot 2, retours d'Ol (23 déc.) : départ du trou 1 ou du trou 10, annulation libre jusqu'à 1 h avant le départ.
-- Réglages par club : départs du 10 ouverts ou non, délai d'annulation en minutes (remplace le délai en jours).

alter table public.clubs
  add column departs_trou_10 boolean not null default false,
  add column annulation_minutes_avant int not null default 60 check (annulation_minutes_avant between 0 and 2880);
alter table public.clubs drop column annulation_jours_avant;
update public.clubs set departs_trou_10 = true where nom = 'Yaoundé Golf & Country Club';

alter table public.reservations_depart
  add column trou_depart int not null default 1 check (trou_depart in (1, 10));
drop index public.reservations_depart_jour;
create index reservations_depart_jour on public.reservations_depart (club_id, jour, heure, trou_depart);

-- Les signatures changent (trou de départ) : on remplace les anciennes fonctions.
drop function public.reserver_depart(uuid, date, time, text[]);
drop function public.ajouter_au_depart(uuid, date, time, uuid, text);
drop function public.controler_creneau(uuid, date, time, int);
drop function public.feuille_departs(uuid, date);

-- Contrôles communs à toute inscription sur un départ ; renvoie le nombre de places restantes.
-- Un blocage (compétition, entretien) vaut pour les deux trous de départ.
create function public.controler_creneau(club uuid, p_jour date, p_heure time, p_trou int, ajout int) returns int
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
  if p_trou is null or p_trou not in (1, 10) or (p_trou = 10 and not c.departs_trou_10) then
    raise exception 'Ce trou de départ n''est pas ouvert.' using errcode = '22023';
  end if;
  if exists (select 1 from public.blocages_departs b
             where b.club_id = club and b.jour = p_jour and p_heure between b.heure_debut and b.heure_fin) then
    raise exception 'Ce créneau est bloqué.' using errcode = '22023';
  end if;
  select count(*) into pris from public.reservations_depart
  where club_id = club and jour = p_jour and heure = p_heure and trou_depart = p_trou and statut <> 'annulee';
  if pris + ajout > c.joueurs_max_par_depart then
    raise exception 'Il ne reste que % place(s) sur ce départ.', greatest(c.joueurs_max_par_depart - pris, 0) using errcode = '23514';
  end if;
  return c.joueurs_max_par_depart - pris - ajout;
end;
$$;
revoke execute on function public.controler_creneau from public, anon;

-- Réservation par un membre actif du club, pour lui et ses invités éventuels.
create function public.reserver_depart(club uuid, p_jour date, p_heure time, invites text[] default '{}', p_trou int default 1)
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
  perform public.controler_creneau(club, p_jour, p_heure, p_trou, 1 + coalesce(array_length(invites, 1), 0));
  begin
    insert into public.reservations_depart (club_id, jour, heure, trou_depart, joueur_id, reserve_par)
    values (club, p_jour, p_heure, p_trou, moi, moi);
  exception when unique_violation then
    raise exception 'Vous avez déjà un départ ce jour-là.' using errcode = '23505';
  end;
  foreach nom in array invites loop
    insert into public.reservations_depart (club_id, jour, heure, trou_depart, nom_invite, reserve_par)
    values (club, p_jour, p_heure, p_trou, nom, moi);
  end loop;
end;
$$;
revoke execute on function public.reserver_depart from public, anon;
grant execute on function public.reserver_depart to authenticated;

-- Ajout par l'accueil, le starter ou l'administrateur : un membre du club ou un invité, sans délai de réservation.
create function public.ajouter_au_depart(club uuid, p_jour date, p_heure time, p_joueur uuid, p_nom_invite text, p_trou int default 1)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.peut_gerer_departs(club) then
    raise exception 'Seuls l''accueil, le starter et l''administrateur gèrent la feuille de départs.' using errcode = '42501';
  end if;
  if p_joueur is not null and not exists (select 1 from public.adhesions where club_id = club and joueur_id = p_joueur) then
    raise exception 'Ce joueur n''est pas membre du club : ajoutez-le comme invité.' using errcode = '22023';
  end if;
  perform public.controler_creneau(club, p_jour, p_heure, p_trou, 1);
  begin
    insert into public.reservations_depart (club_id, jour, heure, trou_depart, joueur_id, nom_invite, reserve_par)
    values (club, p_jour, p_heure, p_trou, p_joueur, case when p_joueur is null then trim(p_nom_invite) end, public.mon_joueur_id());
  exception when unique_violation then
    raise exception 'Ce joueur a déjà un départ ce jour-là.' using errcode = '23505';
  when check_violation then
    raise exception 'Choisissez un membre ou saisissez le nom de l''invité.' using errcode = '22023';
  end;
end;
$$;
revoke execute on function public.ajouter_au_depart from public, anon;
grant execute on function public.ajouter_au_depart to authenticated;

-- Annulation. Le joueur (ou celui qui a réservé) annule librement jusqu'à N minutes avant le départ (réglage du club) ;
-- le personnel annule à tout moment, avec un motif tracé dans journal_audit.
create or replace function public.annuler_reservation_depart(reservation uuid, p_motif text) returns void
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
    if r.jour + r.heure < (now() at time zone 'Africa/Douala') + make_interval(mins => c.annulation_minutes_avant) then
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
    where club_id = r.club_id and jour = r.jour and heure = r.heure and trou_depart = r.trou_depart and reserve_par = moi
      and joueur_id is null and statut <> 'annulee';
  end if;
  if par_personnel then
    insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
    values (r.club_id, moi, 'reservations_depart', r.id::text, to_jsonb(r), jsonb_build_object('statut', 'annulee'), trim(p_motif));
  end if;
end;
$$;

-- Feuille d'un jour, avec les noms et le trou de départ, pour le personnel et les membres du club.
-- Un membre voit « Prénom N. » des autres joueurs ; le personnel voit les noms complets et le statut.
create function public.feuille_departs(club uuid, p_jour date)
returns table (reservation_id uuid, heure time, trou_depart int, joueur_id uuid, nom text, statut public.statut_reservation,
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
  select r.id, r.heure, r.trou_depart, r.joueur_id,
    case
      when r.joueur_id is null then r.nom_invite || ' (invité)'
      when personnel or r.joueur_id = moi then j.prenom || ' ' || j.nom
      else j.prenom || ' ' || left(j.nom, 1) || '.'
    end,
    r.statut, r.joueur_id is null, r.reserve_par = moi, r.joueur_id = moi
  from public.reservations_depart r
  left join public.joueurs j on j.id = r.joueur_id
  where r.club_id = club and r.jour = p_jour and r.statut <> 'annulee'
  order by r.heure, r.trou_depart, r.cree_le;
end;
$$;
revoke execute on function public.feuille_departs from public, anon;
grant execute on function public.feuille_departs to authenticated;
