-- Visiteurs (Ol, 29 déc. 2026) : un non-membre crée son compte, réserve un départ et doit lui-même son green fee.
-- Un visiteur est un compte sans adhésion au club : aucune validation, aucun rôle à donner.
-- Le montant dû est figé à la réservation. Il se règle à l'accueil ; le paiement en ligne s'y branchera plus tard.
-- (0014 est prise par le paiement en ligne ; cette migration n'en dépend pas.)

-- Quel green fee pour quel jour : le libellé est libre, la règle ne peut pas s'appuyer dessus.
create type public.jours_green_fee as enum ('semaine', 'week_end');
alter table public.tarifs_jeu add column jours public.jours_green_fee,
  add constraint tarifs_jeu_jours check (jours is null or rubrique = 'green_fee');
create unique index tarifs_jeu_un_par_jours on public.tarifs_jeu (club_id, saison, jours);
update public.tarifs_jeu set jours = 'semaine' where rubrique = 'green_fee' and libelle = 'Semaine';
update public.tarifs_jeu set jours = 'week_end' where rubrique = 'green_fee' and libelle = 'Week-end et jour férié';

alter table public.clubs add column reservation_visiteurs boolean not null default true;

-- Jours fériés, au tarif du week-end. Tenus par l'administrateur : les fêtes musulmanes sont fixées tardivement.
create table public.jours_feries (
  club_id uuid not null references public.clubs on delete cascade,
  jour date not null,
  libelle text not null check (trim(libelle) <> ''),
  primary key (club_id, jour)
);
alter table public.jours_feries enable row level security;
create policy jours_feries_lecture on public.jours_feries for select to authenticated using (true);
create policy jours_feries_ecriture on public.jours_feries for all to authenticated
  using (public.a_role(club_id, '{admin}')) with check (public.a_role(club_id, '{admin}'));
insert into public.jours_feries (club_id, jour, libelle)
select c.id, f.jour::date, f.libelle from public.clubs c, (values
  ('2027-01-01', 'Jour de l''an'), ('2027-02-11', 'Fête de la jeunesse'), ('2027-03-26', 'Vendredi saint'),
  ('2027-05-01', 'Fête du travail'), ('2027-05-06', 'Ascension'), ('2027-05-20', 'Fête nationale'),
  ('2027-08-15', 'Assomption'), ('2027-12-25', 'Noël')
) f (jour, libelle);

-- Green fee d'un jour, ou null si le club n'en a pas publié. Même saison que la page Tarifs :
-- celle du jour, sinon la dernière connue.
create function public.green_fee_du_jour(club uuid, p_jour date) returns int
language sql stable set search_path = '' as $$
  select t.montant from public.tarifs_jeu t
  where t.club_id = club and t.rubrique = 'green_fee'
    and t.saison = (select max(s.saison) from public.tarifs_jeu s where s.club_id = club and s.saison <= extract(year from p_jour))
    and t.jours = case
      when extract(isodow from p_jour) >= 6 or exists (select 1 from public.jours_feries f where f.club_id = club and f.jour = p_jour)
        then 'week_end'::public.jours_green_fee
      else 'semaine'::public.jours_green_fee end;
$$;
revoke execute on function public.green_fee_du_jour from public, anon;
grant execute on function public.green_fee_du_jour to authenticated;

-- Sans green fee publié pour ce jour, un visiteur ne saurait pas ce qu'il doit : la réservation lui reste fermée.
create function public.ouvert_aux_visiteurs(club uuid, p_jour date) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select c.reservation_visiteurs from public.clubs c where c.id = club), false)
    and public.green_fee_du_jour(club, p_jour) is not null;
$$;
revoke execute on function public.ouvert_aux_visiteurs from public, anon;
grant execute on function public.ouvert_aux_visiteurs to authenticated;

-- Écrites seulement par les fonctions ci-dessous. Vide = rien à payer (membre).
alter table public.reservations_depart
  add column green_fee_du int check (green_fee_du > 0),
  add column green_fee_paye boolean not null default false,
  add constraint reservations_green_fee check (not green_fee_paye or green_fee_du is not null);

-- Les visiteurs voient aussi pourquoi une heure est bloquée.
drop policy blocages_lecture on public.blocages_departs;
create policy blocages_lecture on public.blocages_departs for select to authenticated using (true);

-- Un visiteur devenu membre ne doit plus rien pour ses départs à venir ; ce qui est payé le reste.
create function public.lever_green_fees(p_joueur uuid, club uuid) returns void
language sql security definer set search_path = '' as $$
  update public.reservations_depart set green_fee_du = null
  where joueur_id = p_joueur and club_id = club and jour >= public.aujourdhui_club()
    and statut = 'reservee' and not green_fee_paye;
$$;
revoke execute on function public.lever_green_fees from public, anon, authenticated;

create function public.lever_green_fees_nouveau_membre() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lever_green_fees(new.joueur_id, new.club_id);
  return new;
end;
$$;
revoke execute on function public.lever_green_fees_nouveau_membre() from public, anon, authenticated;
create trigger green_fees_nouveau_membre
  after insert on public.adhesions
  for each row execute function public.lever_green_fees_nouveau_membre();

-- Réservation par un membre actif ou un visiteur, avec ses invités. Le visiteur et chaque invité doivent leur green fee.
create or replace function public.reserver_depart(club uuid, p_jour date, p_heure time, invites text[] default '{}', p_trou int default 1, p_nb_trous int default 18)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := public.mon_joueur_id();
  c public.clubs;
  nom text;
  membre public.adhesions;
  du int := nullif(public.green_fee_du_jour(club, p_jour), 0);
begin
  select * into c from public.clubs where id = club;
  if moi is null then
    raise exception 'Votre compte n''a pas de fiche joueur.' using errcode = '42501';
  end if;
  select * into membre from public.adhesions where club_id = club and joueur_id = moi;
  if membre.statut <> 'actif' then
    raise exception 'Votre adhésion est suspendue : adressez-vous à l''accueil.' using errcode = '42501';
  end if;
  if membre.id is null and not public.ouvert_aux_visiteurs(club, p_jour) then
    raise exception 'Ce club n''ouvre pas la réservation en ligne aux visiteurs.' using errcode = '42501';
  end if;
  if p_jour < public.aujourdhui_club() or p_jour > public.aujourdhui_club() + c.reservation_jours_avance then
    raise exception 'La réservation est ouverte jusqu''à % jours à l''avance.', c.reservation_jours_avance using errcode = '22023';
  end if;
  if p_jour = public.aujourdhui_club() and p_heure <= (now() at time zone 'Africa/Douala')::time then
    raise exception 'Ce départ est déjà passé.' using errcode = '22023';
  end if;
  invites := array(select trim(x) from unnest(coalesce(invites, '{}')) x where trim(x) <> '');
  perform public.controler_creneau(club, p_jour, p_heure, p_trou, p_nb_trous, 1 + coalesce(array_length(invites, 1), 0));
  begin
    insert into public.reservations_depart (club_id, jour, heure, trou_depart, nb_trous, joueur_id, reserve_par, green_fee_du)
    values (club, p_jour, p_heure, p_trou, p_nb_trous, moi, moi, case when membre.id is null then du end);
  exception when unique_violation then
    raise exception 'Vous avez déjà un départ ce jour-là.' using errcode = '23505';
  end;
  foreach nom in array invites loop
    insert into public.reservations_depart (club_id, jour, heure, trou_depart, nb_trous, nom_invite, reserve_par, green_fee_du)
    values (club, p_jour, p_heure, p_trou, p_nb_trous, nom, moi, du);
  end loop;
end;
$$;

-- Ajout par l'accueil, le starter ou l'administrateur : un membre, ou un invité qui doit son green fee.
create or replace function public.ajouter_au_depart(club uuid, p_jour date, p_heure time, p_joueur uuid, p_nom_invite text, p_trou int default 1, p_nb_trous int default 18)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.peut_gerer_departs(club) then
    raise exception 'Seuls l''accueil, le starter et l''administrateur gèrent la feuille de départs.' using errcode = '42501';
  end if;
  if p_joueur is not null and not exists (select 1 from public.adhesions where club_id = club and joueur_id = p_joueur) then
    raise exception 'Ce joueur n''est pas membre du club : ajoutez-le comme invité.' using errcode = '22023';
  end if;
  perform public.controler_creneau(club, p_jour, p_heure, p_trou, p_nb_trous, 1);
  begin
    insert into public.reservations_depart (club_id, jour, heure, trou_depart, nb_trous, joueur_id, nom_invite, reserve_par, green_fee_du)
    values (club, p_jour, p_heure, p_trou, p_nb_trous, p_joueur, case when p_joueur is null then trim(p_nom_invite) end, public.mon_joueur_id(),
      case when p_joueur is null then nullif(public.green_fee_du_jour(club, p_jour), 0) end);
  exception when unique_violation then
    raise exception 'Ce joueur a déjà un départ ce jour-là.' using errcode = '23505';
  when check_violation then
    raise exception 'Choisissez un membre ou saisissez le nom de l''invité.' using errcode = '22023';
  end;
end;
$$;

-- Le green fee d'un joueur, tenu par l'accueil ou l'administrateur :
-- « paye » (reçu), « a_regler » (corrige un « paye » saisi par erreur), « non_du » (rien à payer, ex. un membre inscrit comme invité).
-- Chaque changement est au journal ; revenir en arrière ou dispenser exige un motif.
create function public.noter_green_fee(reservation uuid, p_etat text, p_motif text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.reservations_depart;
  motif text := nullif(trim(p_motif), '');
begin
  select * into r from public.reservations_depart where id = reservation for update;
  if r.id is null or not public.a_role(r.club_id, '{accueil,admin}') then
    raise exception 'Seuls l''accueil et l''administrateur du club notent les green fees.' using errcode = '42501';
  end if;
  if r.statut = 'annulee' or r.green_fee_du is null then
    raise exception 'Aucun green fee à régler pour ce joueur.' using errcode = 'P0002';
  end if;
  if p_etat is null or p_etat not in ('paye', 'a_regler', 'non_du') or r.green_fee_paye <> (p_etat = 'a_regler') then
    raise exception 'Ce green fee a déjà changé : rechargez la page.' using errcode = '22023';
  end if;
  if p_etat <> 'paye' and motif is null then
    raise exception 'Indiquez le motif.' using errcode = '22023';
  end if;
  update public.reservations_depart
  set green_fee_paye = (p_etat = 'paye'), green_fee_du = case when p_etat = 'non_du' then null else r.green_fee_du end
  where id = r.id;
  insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
  values (r.club_id, public.mon_joueur_id(), 'reservations_depart', r.id::text,
    jsonb_build_object('green_fee_du', r.green_fee_du, 'green_fee_paye', r.green_fee_paye),
    jsonb_build_object('green_fee', p_etat), coalesce(motif, 'Green fee reçu à l''accueil'));
end;
$$;
revoke execute on function public.noter_green_fee from public, anon;
grant execute on function public.noter_green_fee to authenticated;

-- Feuille d'un jour. L'équipe voit les noms complets ; un membre voit « Prénom N. » ;
-- un visiteur voit les places prises, sans les noms.
drop function public.feuille_departs(uuid, date);
create function public.feuille_departs(club uuid, p_jour date)
returns table (reservation_id uuid, heure time, trou_depart int, nb_trous int, joueur_id uuid, nom text, statut public.statut_reservation,
               invite boolean, reserve_par_moi boolean, est_moi boolean,
               visiteur boolean, green_fee_du int, green_fee_paye boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  moi uuid := public.mon_joueur_id();
  personnel boolean := public.est_personnel(club);
  membre boolean := exists (select 1 from public.adhesions a where a.club_id = club and a.joueur_id = moi);
begin
  if not personnel and not membre and (moi is null or not public.ouvert_aux_visiteurs(club, p_jour)) then
    raise exception 'Ce club n''ouvre pas la réservation en ligne aux visiteurs.' using errcode = '42501';
  end if;
  return query
  select r.id, r.heure, r.trou_depart, r.nb_trous, r.joueur_id,
    case
      when not personnel and not membre and r.joueur_id is distinct from moi and r.reserve_par <> moi then 'Joueur'
      when r.joueur_id is null then r.nom_invite || ' (invité)'
      when personnel or r.joueur_id = moi then j.prenom || ' ' || j.nom
      else j.prenom || ' ' || left(j.nom, 1) || '.'
    end,
    r.statut, r.joueur_id is null, r.reserve_par = moi, coalesce(r.joueur_id = moi, false),
    -- Qui est visiteur et qui doit un green fee : pour l'équipe, et pour chacun sur ses propres réservations.
    detail.visible and r.joueur_id is not null and not exists (select 1 from public.adhesions a where a.club_id = club and a.joueur_id = r.joueur_id),
    case when detail.visible then r.green_fee_du end,
    detail.visible and r.green_fee_paye
  from public.reservations_depart r
  left join public.joueurs j on j.id = r.joueur_id
  cross join lateral (select personnel or r.reserve_par = moi or coalesce(r.joueur_id = moi, false) as visible) detail
  where r.club_id = club and r.jour = p_jour and r.statut <> 'annulee'
  order by r.heure, r.trou_depart, r.cree_le;
end;
$$;
revoke execute on function public.feuille_departs from public, anon;
grant execute on function public.feuille_departs to authenticated;

-- Relier un compte à la fiche d'un membre : ses départs réservés en visiteur suivent.
create or replace function public.rattacher_demande_adhesion(demande uuid, fiche uuid) returns uuid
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
  -- La fiche créée à l'inscription va disparaître : seuls des départs réservés en visiteur peuvent en être repris.
  if exists (select 1 from public.adhesions where joueur_id = ancienne.id)
    or exists (select 1 from public.roles where joueur_id = ancienne.id)
    or exists (select 1 from public.admins_plateforme where joueur_id = ancienne.id)
    or exists (select 1 from public.inscriptions_competition where joueur_id = ancienne.id) then
    raise exception 'Ce compte est déjà utilisé dans un club : acceptez-le comme nouveau membre.' using errcode = '22023';
  end if;

  -- Un joueur n'a qu'un départ par jour dans un club : deux départs le même jour, l'accueil en retire un d'abord.
  if exists (select 1 from public.reservations_depart a join public.reservations_depart b
      on b.club_id = a.club_id and b.jour = a.jour and b.joueur_id = fiche and b.statut <> 'annulee'
      where a.joueur_id = ancienne.id and a.statut <> 'annulee') then
    raise exception 'Ce joueur a deux départs le même jour, un sur chaque fiche : retirez-en un sur la feuille de départs.' using errcode = '23505';
  end if;
  update public.reservations_depart set joueur_id = fiche where joueur_id = ancienne.id;
  update public.reservations_depart set reserve_par = fiche where reserve_par = ancienne.id;
  update public.reservations_depart set annule_par = fiche where annule_par = ancienne.id;
  perform public.lever_green_fees(fiche, d.club_id);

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
