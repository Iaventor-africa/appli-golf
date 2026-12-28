-- Lot 3 — Compétitions : création, inscriptions, tirage, cartes de score, validation.
-- Formules V1 : Stableford individuel et stroke play net (le scramble à 2 viendra ensuite).
-- Le classement est calculé par l'application à partir des cartes (src/lib/competitions.ts).

create type public.formule_competition as enum ('stableford', 'stroke_net');
create type public.statut_competition as enum ('brouillon', 'inscriptions', 'tirage_publie', 'terminee');
create type public.statut_carte as enum ('en_saisie', 'signee', 'validee');

-- Membre du club (adhésion, quel que soit son statut) ou personnel.
create function public.est_du_club(club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.est_personnel(club)
    or exists (select 1 from public.adhesions a where a.club_id = club and a.joueur_id = public.mon_joueur_id());
$$;

create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs on delete cascade,
  parcours_id uuid not null references public.parcours,
  nom text not null check (trim(nom) <> ''),
  jour date not null,
  formule public.formule_competition not null default 'stableford',
  pourcentage_index int not null default 100 check (pourcentage_index between 0 and 100),
  date_limite_inscription date not null,
  droit_jeu int not null default 0 check (droit_jeu >= 0),
  heure_premier_depart time not null default '08:00',
  taille_parties int not null default 4 check (taille_parties in (2, 3, 4)),
  statut public.statut_competition not null default 'brouillon',
  cree_par uuid not null references public.joueurs,
  cree_le timestamptz not null default now(),
  check (date_limite_inscription <= jour)
);
alter table public.competitions enable row level security;
create policy competitions_lecture on public.competitions for select to authenticated
  using (public.est_personnel(club_id) or (statut <> 'brouillon' and public.est_du_club(club_id)));
create policy competitions_ecriture on public.competitions for all to authenticated
  using (public.a_role(club_id, '{sportif,admin}')) with check (public.a_role(club_id, '{sportif,admin}'));

create table public.inscriptions_competition (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions on delete cascade,
  club_id uuid not null references public.clubs on delete cascade,
  joueur_id uuid not null references public.joueurs on delete cascade,
  index_retenu numeric(3,1),
  index_jeu int not null default 54 check (index_jeu between 0 and 54),
  droit_paye boolean not null default false,
  heure_depart time,
  ordre int,
  statut_carte public.statut_carte not null default 'en_saisie',
  signee_par uuid references public.joueurs,
  validee_par uuid references public.joueurs,
  inscrit_le timestamptz not null default now(),
  unique (competition_id, joueur_id)
);
alter table public.inscriptions_competition enable row level security;
-- La liste des inscrits et des départs est visible de tout le club.
create policy inscriptions_lecture on public.inscriptions_competition for select to authenticated
  using (public.est_du_club(club_id));
-- Tirage, droit payé, index de jeu : le secrétariat sportif et l'administrateur (l'accueil pour le droit payé).
create policy inscriptions_modification on public.inscriptions_competition for update to authenticated
  using (public.a_role(club_id, '{sportif,admin,accueil}')) with check (public.a_role(club_id, '{sportif,admin,accueil}'));

create table public.scores_competition (
  inscription_id uuid not null references public.inscriptions_competition on delete cascade,
  club_id uuid not null references public.clubs on delete cascade,
  trou int not null check (trou between 1 and 18),
  coups int not null check (coups between 1 and 20),
  saisi_par uuid not null references public.joueurs,
  saisi_le timestamptz not null default now(),
  primary key (inscription_id, trou)
);
alter table public.scores_competition enable row level security;
create policy scores_lecture on public.scores_competition for select to authenticated
  using (public.est_du_club(club_id));

-- Index de jeu : index arrondi à l'entier × pourcentage de la formule, arrondi ; 54 sans index.
create function public.calculer_index_jeu(idx numeric, pourcentage int) returns int
language sql immutable set search_path = '' as $$
  select least(54, greatest(0, round(round(coalesce(idx, 54)) * pourcentage / 100.0)))::int
$$;

-- Inscription : le joueur lui-même (membre actif, avant la date limite) ou le personnel pour un membre.
create function public.inscrire_competition(competition uuid, p_joueur uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.competitions;
  moi uuid := public.mon_joueur_id();
  cible uuid := coalesce(p_joueur, moi);
  par_personnel boolean;
  a public.adhesions;
  nouvelle uuid;
begin
  select * into c from public.competitions where id = competition;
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
  insert into public.inscriptions_competition (competition_id, club_id, joueur_id, index_retenu, index_jeu)
  values (c.id, c.club_id, cible, a.index_courant, public.calculer_index_jeu(a.index_courant, c.pourcentage_index))
  returning id into nouvelle;
  return nouvelle;
exception when unique_violation then
  raise exception 'Déjà inscrit.' using errcode = '23505';
end;
$$;
revoke execute on function public.inscrire_competition from public, anon;
grant execute on function public.inscrire_competition to authenticated;

-- Désinscription : le joueur avant la date limite (et avant le tirage), le personnel tant que ce n'est pas terminé.
create function public.desinscrire_competition(inscription uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  c public.competitions;
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  select * into c from public.competitions where id = i.competition_id;
  if public.a_role(c.club_id, '{sportif,admin,accueil}') then
    if c.statut = 'terminee' then raise exception 'Cette compétition est terminée.' using errcode = '22023'; end if;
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
revoke execute on function public.desinscrire_competition from public, anon;
grant execute on function public.desinscrire_competition to authenticated;

-- Tirage : parties de N joueurs, par index croissant ou au hasard, à partir de l'heure du premier départ,
-- au pas de l'intervalle du club. Remplace un tirage précédent tant qu'aucun score n'est saisi.
create function public.tirer_departs(competition uuid, methode text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  c public.competitions;
  intervalle int;
  n int := 0;
  r record;
begin
  select * into c from public.competitions where id = competition;
  if c.id is null then raise exception 'Compétition introuvable.' using errcode = 'P0002'; end if;
  if not public.a_role(c.club_id, '{sportif,admin}') then
    raise exception 'Seuls le secrétariat sportif et l''administrateur font le tirage.' using errcode = '42501';
  end if;
  if exists (select 1 from public.scores_competition s join public.inscriptions_competition i on i.id = s.inscription_id
             where i.competition_id = c.id) then
    raise exception 'Des scores sont déjà saisis : le tirage ne peut plus être refait.' using errcode = '22023';
  end if;
  select intervalle_departs_min into intervalle from public.clubs where id = c.club_id;
  for r in
    select id, row_number() over (order by
      case when methode = 'index' then index_jeu end, case when methode <> 'index' then random() end, inscrit_le) - 1 as rang
    from public.inscriptions_competition where competition_id = c.id
  loop
    update public.inscriptions_competition
    set heure_depart = c.heure_premier_depart + make_interval(mins => (r.rang / c.taille_parties)::int * intervalle),
        ordre = (r.rang % c.taille_parties)::int + 1
    where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.tirer_departs from public, anon;
grant execute on function public.tirer_departs to authenticated;

-- Publication du tirage : bloque les créneaux de la compétition sur la feuille de départs.
create function public.publier_tirage(competition uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.competitions;
  fin time;
begin
  select * into c from public.competitions where id = competition;
  if c.id is null then raise exception 'Compétition introuvable.' using errcode = 'P0002'; end if;
  if not public.a_role(c.club_id, '{sportif,admin}') then
    raise exception 'Seuls le secrétariat sportif et l''administrateur publient le tirage.' using errcode = '42501';
  end if;
  select max(heure_depart) into fin from public.inscriptions_competition where competition_id = c.id;
  if fin is null then raise exception 'Faites d''abord le tirage.' using errcode = '22023'; end if;
  delete from public.blocages_departs where club_id = c.club_id and jour = c.jour and motif = 'Compétition : ' || c.nom;
  insert into public.blocages_departs (club_id, jour, heure_debut, heure_fin, motif, cree_par)
  values (c.club_id, c.jour, least(c.heure_premier_depart, (select min(heure_depart) from public.inscriptions_competition where competition_id = c.id)),
          fin, 'Compétition : ' || c.nom, public.mon_joueur_id());
  update public.competitions set statut = 'tirage_publie' where id = c.id;
end;
$$;
revoke execute on function public.publier_tirage from public, anon;
grant execute on function public.publier_tirage to authenticated;

-- Le joueur de la même partie qui tient la carte de l'autre (son marqueur).
create function public.est_marqueur(inscription uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.inscriptions_competition i
    join public.inscriptions_competition m on m.competition_id = i.competition_id and m.heure_depart = i.heure_depart
    where i.id = inscription and m.id <> i.id and m.joueur_id = public.mon_joueur_id()
  );
$$;

-- Saisie d'un score : le joueur, son marqueur ou le secrétariat, tant que la carte n'est pas validée.
create function public.saisir_score(inscription uuid, p_trou int, p_coups int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  c public.competitions;
  nb int;
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  select * into c from public.competitions where id = i.competition_id;
  if not (i.joueur_id = public.mon_joueur_id() or public.est_marqueur(i.id) or public.a_role(c.club_id, '{sportif,admin}')) then
    raise exception 'Seuls le joueur, son marqueur et le secrétariat saisissent cette carte.' using errcode = '42501';
  end if;
  if c.statut <> 'tirage_publie' then raise exception 'La saisie des scores n''est pas ouverte.' using errcode = '22023'; end if;
  if i.statut_carte = 'validee' then raise exception 'Cette carte est validée.' using errcode = '22023'; end if;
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
revoke execute on function public.saisir_score from public, anon;
grant execute on function public.saisir_score to authenticated;

-- Contresignature par le marqueur, carte complète.
create function public.signer_carte(inscription uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  nb int;
  saisis int;
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  if not public.est_marqueur(i.id) then
    raise exception 'Seul un joueur de la même partie peut contresigner cette carte.' using errcode = '42501';
  end if;
  select p.nb_trous into nb from public.competitions c join public.parcours p on p.id = c.parcours_id where c.id = i.competition_id;
  select count(*) into saisis from public.scores_competition where inscription_id = i.id;
  if saisis < nb then raise exception 'La carte est incomplète (% trous sur %).', saisis, nb using errcode = '22023'; end if;
  if i.statut_carte = 'validee' then raise exception 'Cette carte est déjà validée.' using errcode = '22023'; end if;
  update public.inscriptions_competition set statut_carte = 'signee', signee_par = public.mon_joueur_id() where id = i.id;
end;
$$;
revoke execute on function public.signer_carte from public, anon;
grant execute on function public.signer_carte to authenticated;

-- Validation par le secrétariat sportif (carte signée), ou retour en saisie avec motif tracé.
create function public.valider_carte(inscription uuid, valider boolean, p_motif text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  if not public.a_role(i.club_id, '{sportif,admin}') then
    raise exception 'Seuls le secrétariat sportif et l''administrateur valident les cartes.' using errcode = '42501';
  end if;
  if valider then
    if i.statut_carte <> 'signee' then raise exception 'La carte doit d''abord être contresignée.' using errcode = '22023'; end if;
    update public.inscriptions_competition set statut_carte = 'validee', validee_par = public.mon_joueur_id() where id = i.id;
  else
    if coalesce(trim(p_motif), '') = '' then raise exception 'Indiquez le motif.' using errcode = '22023'; end if;
    update public.inscriptions_competition set statut_carte = 'en_saisie', signee_par = null, validee_par = null where id = i.id;
    insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
    values (i.club_id, public.mon_joueur_id(), 'inscriptions_competition', i.id::text,
            jsonb_build_object('statut_carte', i.statut_carte), jsonb_build_object('statut_carte', 'en_saisie'), trim(p_motif));
  end if;
end;
$$;
revoke execute on function public.valider_carte from public, anon;
grant execute on function public.valider_carte to authenticated;

-- Liste des inscrits avec les noms, pour tout le club (les noms des joueurs ne sont pas lisibles directement).
create function public.inscrits_competition(competition uuid)
returns table (inscription_id uuid, joueur_id uuid, nom text, index_jeu int, droit_paye boolean, heure_depart time,
               ordre int, statut_carte public.statut_carte, est_moi boolean, je_marque boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.competitions;
  moi uuid := public.mon_joueur_id();
  ma_partie time;
begin
  select * into c from public.competitions where id = competition;
  if c.id is null or not public.est_du_club(c.club_id) or (c.statut = 'brouillon' and not public.est_personnel(c.club_id)) then
    raise exception 'Compétition introuvable.' using errcode = 'P0002';
  end if;
  select i.heure_depart into ma_partie from public.inscriptions_competition i where i.competition_id = c.id and i.joueur_id = moi;
  return query
  select i.id, i.joueur_id, j.prenom || ' ' || j.nom, i.index_jeu, i.droit_paye, i.heure_depart, i.ordre, i.statut_carte,
         i.joueur_id = moi, ma_partie is not null and i.heure_depart = ma_partie and i.joueur_id <> moi
  from public.inscriptions_competition i
  join public.joueurs j on j.id = i.joueur_id
  where i.competition_id = c.id
  order by i.heure_depart nulls last, i.ordre, j.nom;
end;
$$;
revoke execute on function public.inscrits_competition from public, anon;
grant execute on function public.inscrits_competition to authenticated;
