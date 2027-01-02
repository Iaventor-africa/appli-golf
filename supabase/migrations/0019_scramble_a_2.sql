-- Scramble à 2 en stroke play (règles données par Ol le 2 janv. 2027, docs/regles-metier.md § Compétitions).
-- Une équipe = une inscription avec un partenaire, donc une seule carte. Deux équipes par partie.
-- À appliquer avant de mettre l'appli en ligne. (0014 et 0016 sont prises par le paiement en ligne.)

alter type public.formule_competition add value if not exists 'scramble_2';

-- Handicap d'équipe : part du plus petit index + part du plus grand.
alter table public.competitions
  add column part_petit_index int not null default 35 check (part_petit_index between 0 and 100),
  add column part_grand_index int not null default 15 check (part_grand_index between 0 and 100);

alter table public.inscriptions_competition
  add column partenaire_id uuid references public.joueurs,
  add column index_partenaire numeric(3,1),
  add column droit_paye_partenaire boolean not null default false,
  add check (partenaire_id <> joueur_id),
  add unique (competition_id, partenaire_id);

-- Arrondi une seule fois, à la fin. Sans index : 54, comme pour les autres formules.
create function public.calculer_handicap_equipe(a numeric, b numeric, part_petit int, part_grand int) returns int
language sql immutable set search_path = '' as $$
  select least(54, greatest(0, round(
    (least(coalesce(a, 54), coalesce(b, 54)) * part_petit + greatest(coalesce(a, 54), coalesce(b, 54)) * part_grand) / 100.0)))::int
$$;

-- Former une équipe avec un joueur inscrit sans partenaire : soi-même, ou un membre placé par le personnel.
create function public.rejoindre_equipe(inscription uuid, p_joueur uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  seul public.inscriptions_competition;
  c public.competitions;
  a public.adhesions;
  moi uuid := public.mon_joueur_id();
  cible uuid := coalesce(p_joueur, moi);
  par_personnel boolean;
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  -- Une seule composition d'équipe à la fois par compétition.
  select * into c from public.competitions where id = i.competition_id for update;
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Ce joueur n''est plus inscrit.' using errcode = 'P0002'; end if;
  par_personnel := public.a_role(c.club_id, '{sportif,admin,accueil}');
  if cible is null or (cible is distinct from moi and not par_personnel) then
    raise exception 'Vous ne pouvez inscrire que vous-même.' using errcode = '42501';
  end if;
  select * into a from public.adhesions where club_id = c.club_id and joueur_id = cible;
  if a.id is null then raise exception 'Seuls les membres du club peuvent s''inscrire.' using errcode = '42501'; end if;
  if c.formule::text <> 'scramble_2' then raise exception 'Cette compétition se joue sans équipe.' using errcode = '22023'; end if;
  if not par_personnel then
    if a.statut <> 'actif' then raise exception 'Votre adhésion est suspendue.' using errcode = '42501'; end if;
    if c.statut <> 'inscriptions' or public.aujourdhui_club() > c.date_limite_inscription then
      raise exception 'Les inscriptions sont fermées.' using errcode = '22023';
    end if;
  elsif c.statut = 'terminee' then
    raise exception 'Cette compétition est terminée.' using errcode = '22023';
  end if;
  if i.joueur_id = cible then raise exception 'Il faut deux joueurs différents.' using errcode = '22023'; end if;
  if i.partenaire_id is not null then raise exception 'Cette équipe est déjà complète.' using errcode = '23505'; end if;
  if exists (select 1 from public.inscriptions_competition x where x.competition_id = c.id
             and (x.partenaire_id = cible or (x.joueur_id = cible and x.partenaire_id is not null))) then
    raise exception 'Ce joueur est déjà dans une équipe.' using errcode = '23505';
  end if;
  -- Inscrit seul de son côté : son inscription rejoint celle de l'équipe, droit de jeu payé compris.
  delete from public.inscriptions_competition where competition_id = c.id and joueur_id = cible returning * into seul;
  update public.inscriptions_competition
  set partenaire_id = cible, index_partenaire = a.index_courant, droit_paye_partenaire = coalesce(seul.droit_paye, false),
      index_jeu = public.calculer_handicap_equipe(i.index_retenu, a.index_courant, c.part_petit_index, c.part_grand_index)
  where id = i.id;
end;
$$;
revoke execute on function public.rejoindre_equipe from public, anon;
grant execute on function public.rejoindre_equipe to authenticated;

-- Quitter son équipe avant la date limite : l'autre joueur reste inscrit, en attente d'un partenaire.
create function public.quitter_equipe(inscription uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  c public.competitions;
  moi uuid := public.mon_joueur_id();
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  select * into c from public.competitions where id = i.competition_id for update;
  select * into i from public.inscriptions_competition where id = inscription;
  if i.partenaire_id is null or moi is null or moi not in (i.joueur_id, i.partenaire_id) then
    raise exception 'Vous n''êtes pas dans cette équipe.' using errcode = '42501';
  end if;
  if c.statut <> 'inscriptions' or public.aujourdhui_club() > c.date_limite_inscription then
    raise exception 'La date limite est passée : adressez-vous au secrétariat.' using errcode = '22023';
  end if;
  if moi = i.joueur_id then
    i.joueur_id := i.partenaire_id; i.index_retenu := i.index_partenaire; i.droit_paye := i.droit_paye_partenaire;
  end if;
  update public.inscriptions_competition
  set joueur_id = i.joueur_id, index_retenu = i.index_retenu, droit_paye = i.droit_paye,
      index_jeu = public.calculer_index_jeu(i.index_retenu, c.pourcentage_index),
      partenaire_id = null, index_partenaire = null, droit_paye_partenaire = false, heure_depart = null, ordre = null
  where id = i.id;
end;
$$;
revoke execute on function public.quitter_equipe from public, anon;
grant execute on function public.quitter_equipe to authenticated;

-- Inscription : comme en 0008, plus un partenaire facultatif pour le personnel (les deux sont inscrits, ou aucun).
drop function public.inscrire_competition(uuid, uuid);
create function public.inscrire_competition(competition uuid, p_joueur uuid default null, p_partenaire uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.competitions;
  moi uuid := public.mon_joueur_id();
  cible uuid := coalesce(p_joueur, moi);
  par_personnel boolean;
  a public.adhesions;
  nouvelle uuid;
begin
  select * into c from public.competitions where id = competition for update;
  if c.id is null then raise exception 'Compétition introuvable.' using errcode = 'P0002'; end if;
  par_personnel := public.a_role(c.club_id, '{sportif,admin,accueil}');
  if cible is distinct from moi and not par_personnel then
    raise exception 'Vous ne pouvez inscrire que vous-même.' using errcode = '42501';
  end if;
  select * into a from public.adhesions where club_id = c.club_id and joueur_id = cible;
  if a.id is null then raise exception 'Seuls les membres du club peuvent s''inscrire.' using errcode = '42501'; end if;
  if not par_personnel then
    if a.statut <> 'actif' then raise exception 'Votre adhésion est suspendue.' using errcode = '42501'; end if;
    if c.statut <> 'inscriptions' or public.aujourdhui_club() > c.date_limite_inscription then
      raise exception 'Les inscriptions sont fermées.' using errcode = '22023';
    end if;
  elsif c.statut = 'terminee' then
    raise exception 'Cette compétition est terminée.' using errcode = '22023';
  end if;
  if exists (select 1 from public.inscriptions_competition x
             where x.competition_id = c.id and (x.joueur_id = cible or x.partenaire_id = cible)) then
    raise exception 'Déjà inscrit.' using errcode = '23505';
  end if;
  insert into public.inscriptions_competition (competition_id, club_id, joueur_id, index_retenu, index_jeu)
  values (c.id, c.club_id, cible, a.index_courant, public.calculer_index_jeu(a.index_courant, c.pourcentage_index))
  returning id into nouvelle;
  if p_partenaire is not null then perform public.rejoindre_equipe(nouvelle, p_partenaire); end if;
  return nouvelle;
end;
$$;
revoke execute on function public.inscrire_competition from public, anon;
grant execute on function public.inscrire_competition to authenticated;

-- Désinscription : comme en 0008 ; un joueur en équipe passe par quitter_equipe, le personnel retire l'équipe entière.
create or replace function public.desinscrire_competition(inscription uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  c public.competitions;
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  select * into c from public.competitions where id = i.competition_id for update;
  select * into i from public.inscriptions_competition where id = inscription;
  if public.a_role(c.club_id, '{sportif,admin,accueil}') then
    if c.statut = 'terminee' then raise exception 'Cette compétition est terminée.' using errcode = '22023'; end if;
  elsif i.partenaire_id is not null then
    perform public.quitter_equipe(i.id);
    return;
  elsif i.joueur_id = public.mon_joueur_id() then
    if c.statut <> 'inscriptions' or public.aujourdhui_club() > c.date_limite_inscription then
      raise exception 'La date limite est passée : adressez-vous au secrétariat.' using errcode = '22023';
    end if;
  else
    raise exception 'Vous ne pouvez désinscrire que vous-même.' using errcode = '42501';
  end if;
  delete from public.inscriptions_competition where id = i.id;
end;
$$;

-- Tirage : en scramble, deux équipes par partie, et toutes les équipes doivent être complètes.
create or replace function public.tirer_departs(competition uuid, methode text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  c public.competitions;
  intervalle int;
  taille int;
  n int := 0;
  r record;
begin
  select * into c from public.competitions where id = competition for update;
  if c.id is null then raise exception 'Compétition introuvable.' using errcode = 'P0002'; end if;
  if not public.a_role(c.club_id, '{sportif,admin}') then
    raise exception 'Seuls le secrétariat sportif et l''administrateur font le tirage.' using errcode = '42501';
  end if;
  if exists (select 1 from public.scores_competition s join public.inscriptions_competition i on i.id = s.inscription_id
             where i.competition_id = c.id) then
    raise exception 'Des scores sont déjà saisis : le tirage ne peut plus être refait.' using errcode = '22023';
  end if;
  taille := c.taille_parties;
  if c.formule::text = 'scramble_2' then
    taille := 2;
    if exists (select 1 from public.inscriptions_competition where competition_id = c.id and partenaire_id is null) then
      raise exception 'Des joueurs n''ont pas de partenaire : complétez leur équipe ou retirez-les.' using errcode = '22023';
    end if;
  end if;
  select intervalle_departs_min into intervalle from public.clubs where id = c.club_id;
  for r in
    select id, row_number() over (order by
      case when methode = 'index' then index_jeu end, case when methode <> 'index' then random() end, inscrit_le) - 1 as rang
    from public.inscriptions_competition where competition_id = c.id
  loop
    update public.inscriptions_competition
    set heure_depart = c.heure_premier_depart + make_interval(mins => (r.rang / taille)::int * intervalle),
        ordre = (r.rang % taille)::int + 1
    where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Le marqueur est un joueur d'une autre inscription de la partie : en scramble, un joueur de l'autre équipe.
create or replace function public.est_marqueur(inscription uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.inscriptions_competition i
    join public.inscriptions_competition m on m.competition_id = i.competition_id and m.heure_depart = i.heure_depart
    where i.id = inscription and m.id <> i.id and public.mon_joueur_id() in (m.joueur_id, m.partenaire_id)
  );
$$;

-- Saisie : comme en 0008, le partenaire saisit aussi la carte de son équipe.
create or replace function public.saisir_score(inscription uuid, p_trou int, p_coups int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  c public.competitions;
  nb int;
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  select * into c from public.competitions where id = i.competition_id;
  if (public.mon_joueur_id() in (i.joueur_id, i.partenaire_id) or public.est_marqueur(i.id)
      or public.a_role(c.club_id, '{sportif,admin}')) is not true then
    raise exception 'Seuls le joueur, son marqueur et le secrétariat saisissent cette carte.' using errcode = '42501';
  end if;
  if c.statut <> 'tirage_publie' then raise exception 'La saisie des scores n''est pas ouverte.' using errcode = '22023'; end if;
  if i.statut_carte = 'validee' then raise exception 'Cette carte est validée.' using errcode = '22023'; end if;
  if c.formule::text = 'scramble_2' and i.partenaire_id is null then
    raise exception 'Cette équipe n''a qu''un joueur : le secrétariat doit la compléter.' using errcode = '22023';
  end if;
  select nb_trous into nb from public.parcours where id = c.parcours_id;
  if p_trou < 1 or p_trou > nb then raise exception 'Trou inexistant.' using errcode = '22023'; end if;
  if p_coups is null then
    delete from public.scores_competition where inscription_id = i.id and trou = p_trou;
  else
    insert into public.scores_competition (inscription_id, club_id, trou, coups, saisi_par)
    values (i.id, i.club_id, p_trou, p_coups, public.mon_joueur_id())
    on conflict (inscription_id, trou) do update set coups = excluded.coups, saisi_par = excluded.saisi_par, saisi_le = now();
  end if;
  -- Toute modification annule une signature déjà donnée.
  update public.inscriptions_competition set statut_carte = 'en_saisie', signee_par = null
  where id = i.id and statut_carte = 'signee';
end;
$$;

-- Contresignature : un joueur de l'autre équipe. Nombre d'équipes impair : l'équipe partie seule est
-- contresignée par le secrétariat sportif, sauf s'il en fait partie.
create or replace function public.signer_carte(inscription uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  moi uuid := public.mon_joueur_id();
  nb int;
  saisis int;
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  if not public.est_marqueur(i.id) and not (
    i.partenaire_id is not null and moi is not null and moi not in (i.joueur_id, i.partenaire_id)
    and public.a_role(i.club_id, '{sportif,admin}')
    and not exists (select 1 from public.inscriptions_competition m
                    where m.competition_id = i.competition_id and m.id <> i.id and m.heure_depart = i.heure_depart)
  ) then
    raise exception 'Seul un autre joueur de la même partie peut contresigner cette carte.' using errcode = '42501';
  end if;
  select p.nb_trous into nb from public.competitions c join public.parcours p on p.id = c.parcours_id where c.id = i.competition_id;
  select count(*) into saisis from public.scores_competition where inscription_id = i.id;
  if saisis < nb then raise exception 'La carte est incomplète (% trous sur %).', saisis, nb using errcode = '22023'; end if;
  if i.statut_carte = 'validee' then raise exception 'Cette carte est déjà validée.' using errcode = '22023'; end if;
  update public.inscriptions_competition set statut_carte = 'signee', signee_par = moi where id = i.id;
end;
$$;

-- Liste des inscrits : comme en 0008, avec le partenaire. « nom » réunit les deux joueurs d'une équipe.
drop function public.inscrits_competition(uuid);
create function public.inscrits_competition(competition uuid)
returns table (inscription_id uuid, joueur_id uuid, nom text, index_jeu int, droit_paye boolean, heure_depart time,
               ordre int, statut_carte public.statut_carte, est_moi boolean, je_marque boolean,
               nom_joueur text, partenaire_id uuid, nom_partenaire text, droit_paye_partenaire boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.competitions;
  moi uuid := public.mon_joueur_id();
  ma_partie time;
  mon_inscription uuid;
begin
  select * into c from public.competitions where id = competition;
  if c.id is null or not public.est_du_club(c.club_id) or (c.statut = 'brouillon' and not public.est_personnel(c.club_id)) then
    raise exception 'Compétition introuvable.' using errcode = 'P0002';
  end if;
  select i.id, i.heure_depart into mon_inscription, ma_partie from public.inscriptions_competition i
  where i.competition_id = c.id and moi in (i.joueur_id, i.partenaire_id);
  return query
  select i.id, i.joueur_id, j.prenom || ' ' || j.nom || coalesce(' / ' || p.prenom || ' ' || p.nom, ''),
         i.index_jeu, i.droit_paye, i.heure_depart, i.ordre, i.statut_carte,
         coalesce(i.id = mon_inscription, false), coalesce(i.heure_depart = ma_partie and i.id <> mon_inscription, false),
         j.prenom || ' ' || j.nom, i.partenaire_id, p.prenom || ' ' || p.nom, i.droit_paye_partenaire
  from public.inscriptions_competition i
  join public.joueurs j on j.id = i.joueur_id
  left join public.joueurs p on p.id = i.partenaire_id
  where i.competition_id = c.id
  order by i.heure_depart nulls last, i.ordre, j.nom;
end;
$$;
revoke execute on function public.inscrits_competition from public, anon;
grant execute on function public.inscrits_competition to authenticated;
