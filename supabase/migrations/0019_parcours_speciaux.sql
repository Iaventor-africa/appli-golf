-- Parcours spéciaux (ex. cross de 5 trous) et inscription par le nom (équipe, ou joueur sans fiche au club).
-- Demande d'Ol du 2 janv. 2027 pour la compétition Dagobert.

-- Un parcours compte de 1 à 18 trous (avant : 9 ou 18 seulement).
alter table public.parcours drop constraint parcours_nb_trous_check;
alter table public.parcours add constraint parcours_nb_trous_check check (nb_trous between 1 and 18);

-- Une inscription porte soit un joueur du club, soit un nom libre.
alter table public.inscriptions_competition alter column joueur_id drop not null;
alter table public.inscriptions_competition add column nom_libre text;
alter table public.inscriptions_competition add constraint inscriptions_joueur_ou_nom
  check ((joueur_id is null) <> (nom_libre is null) and (nom_libre is null or trim(nom_libre) <> ''));
create unique index inscriptions_nom_libre_unique on public.inscriptions_competition (competition_id, lower(nom_libre));

create function public.inscrire_nom_competition(competition uuid, p_nom text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.competitions;
  nouvelle uuid;
begin
  select * into c from public.competitions where id = competition;
  if c.id is null then raise exception 'Compétition introuvable.' using errcode = 'P0002'; end if;
  if not public.a_role(c.club_id, '{sportif,admin,accueil}') then
    raise exception 'Seul le personnel inscrit une équipe ou un joueur sans fiche.' using errcode = '42501';
  end if;
  if c.statut = 'terminee' then raise exception 'Cette compétition est terminée.' using errcode = '22023'; end if;
  if coalesce(trim(p_nom), '') = '' or length(trim(p_nom)) > 60 then
    raise exception 'Indiquez un nom de 60 caractères au plus.' using errcode = '22023';
  end if;
  insert into public.inscriptions_competition (competition_id, club_id, nom_libre, index_jeu)
  values (c.id, c.club_id, trim(p_nom), public.calculer_index_jeu(null, c.pourcentage_index))
  returning id into nouvelle;
  return nouvelle;
exception when unique_violation then
  raise exception 'Ce nom est déjà inscrit.' using errcode = '23505';
end;
$$;
revoke execute on function public.inscrire_nom_competition from public, anon;
grant execute on function public.inscrire_nom_competition to authenticated;

-- Liste des inscrits : affiche aussi les noms libres.
create or replace function public.inscrits_competition(competition uuid)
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
  select i.id, i.joueur_id, coalesce(i.nom_libre, j.prenom || ' ' || j.nom), i.index_jeu, i.droit_paye, i.heure_depart, i.ordre, i.statut_carte,
         coalesce(i.joueur_id = moi, false),
         ma_partie is not null and coalesce(i.heure_depart = ma_partie, false) and i.joueur_id is distinct from moi
  from public.inscriptions_competition i
  left join public.joueurs j on j.id = i.joueur_id
  where i.competition_id = c.id
  order by i.heure_depart nulls last, i.ordre, coalesce(i.nom_libre, j.nom);
end;
$$;

-- Validation : un inscrit par son nom n'a pas de compte ; le secrétariat valide sa carte complète, recopiée
-- de la carte papier signée, sans contresignature dans l'appli. Rien ne change pour les joueurs du club.
create or replace function public.valider_carte(inscription uuid, valider boolean, p_motif text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  nb int;
  saisis int;
begin
  select * into i from public.inscriptions_competition where id = inscription;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  if not public.a_role(i.club_id, '{sportif,admin}') then
    raise exception 'Seuls le secrétariat sportif et l''administrateur valident les cartes.' using errcode = '42501';
  end if;
  if valider then
    if i.nom_libre is null then
      if i.statut_carte <> 'signee' then raise exception 'La carte doit d''abord être contresignée.' using errcode = '22023'; end if;
    else
      select p.nb_trous into nb from public.competitions c join public.parcours p on p.id = c.parcours_id where c.id = i.competition_id;
      select count(*) into saisis from public.scores_competition where inscription_id = i.id;
      if saisis < nb then raise exception 'La carte est incomplète (% trous sur %).', saisis, nb using errcode = '22023'; end if;
    end if;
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
