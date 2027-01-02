-- Joueurs d'une compétition par équipes (scramble) : une liste de noms avec leur handicap, puis l'équipe de chacun.
-- Demande d'Ol du 2 janv. 2027. Le handicap noté ici est une information pour former les équipes : il n'est lié ni à
-- l'index du club, ni à l'index de jeu de l'équipe (aucune formule d'équipe n'est décidée).
create table public.joueurs_equipes (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions on delete cascade,
  club_id uuid not null references public.clubs on delete cascade,
  nom text not null check (trim(nom) <> '' and length(nom) <= 60),
  handicap numeric(3,1) check (handicap between 0 and 54),
  equipe_id uuid references public.inscriptions_competition on delete set null
);
create unique index joueurs_equipes_nom on public.joueurs_equipes (competition_id, lower(nom));
create index joueurs_equipes_equipe on public.joueurs_equipes (equipe_id);
alter table public.joueurs_equipes enable row level security;
create policy joueurs_equipes_lecture on public.joueurs_equipes for select to authenticated
  using (public.est_du_club(club_id));
-- Écriture par les fonctions seulement.
revoke all on public.joueurs_equipes from anon, authenticated;
grant select on public.joueurs_equipes to authenticated;

-- Enregistre en une fois les lignes envoyées : [{id?, nom, handicap, equipe_id}]. Sans id : nouveau joueur.
create function public.enregistrer_joueurs_equipes(competition uuid, p_joueurs jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.competitions;
  l record;
  avant public.joueurs_equipes;
  apres public.joueurs_equipes;
begin
  select * into c from public.competitions where id = competition;
  if c.id is null then raise exception 'Compétition introuvable.' using errcode = 'P0002'; end if;
  if not public.a_role(c.club_id, '{sportif,admin}') then
    raise exception 'Seuls le secrétariat sportif et l''administrateur forment les équipes.' using errcode = '42501';
  end if;
  if c.statut = 'terminee' then raise exception 'Cette compétition est terminée.' using errcode = '22023'; end if;
  for l in select * from jsonb_to_recordset(p_joueurs) as x(id uuid, nom text, handicap numeric, equipe_id uuid) loop
    if coalesce(trim(l.nom), '') = '' or length(trim(l.nom)) > 60 then
      raise exception 'Indiquez un nom de 60 caractères au plus.' using errcode = '22023';
    end if;
    if l.handicap not between 0 and 54 then
      raise exception 'Handicap de % : un nombre entre 0 et 54.', trim(l.nom) using errcode = '22023';
    end if;
    if l.equipe_id is not null and not exists (select 1 from public.inscriptions_competition i
        where i.id = l.equipe_id and i.competition_id = c.id and i.nom_libre is not null) then
      raise exception 'Cette équipe n''est pas inscrite à la compétition.' using errcode = '22023';
    end if;
    avant := null;
    if l.id is null then
      insert into public.joueurs_equipes (competition_id, club_id, nom, handicap, equipe_id)
      values (c.id, c.club_id, trim(l.nom), l.handicap, l.equipe_id) returning * into apres;
    else
      select * into avant from public.joueurs_equipes where id = l.id and competition_id = c.id for update;
      if avant.id is null then raise exception 'Ce joueur n''est plus dans la liste.' using errcode = 'P0002'; end if;
      update public.joueurs_equipes set nom = trim(l.nom), handicap = l.handicap, equipe_id = l.equipe_id
      where id = l.id returning * into apres;
    end if;
    if avant is distinct from apres then
      insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
      values (c.club_id, public.mon_joueur_id(), 'joueurs_equipes', apres.id::text,
              case when avant.id is not null then to_jsonb(avant) end, to_jsonb(apres), 'Joueurs et équipes de la compétition');
    end if;
  end loop;
exception when unique_violation then
  raise exception 'Ce nom est déjà dans la liste.' using errcode = '23505';
end;
$$;
revoke execute on function public.enregistrer_joueurs_equipes from public, anon;
grant execute on function public.enregistrer_joueurs_equipes to authenticated;

create function public.retirer_joueur_equipe(joueur uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  j public.joueurs_equipes;
begin
  select * into j from public.joueurs_equipes where id = joueur for update;
  if j.id is null then raise exception 'Ce joueur n''est plus dans la liste.' using errcode = 'P0002'; end if;
  if not public.a_role(j.club_id, '{sportif,admin}') then
    raise exception 'Seuls le secrétariat sportif et l''administrateur forment les équipes.' using errcode = '42501';
  end if;
  if exists (select 1 from public.competitions where id = j.competition_id and statut = 'terminee') then
    raise exception 'Cette compétition est terminée.' using errcode = '22023';
  end if;
  delete from public.joueurs_equipes where id = j.id;
  insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, motif)
  values (j.club_id, public.mon_joueur_id(), 'joueurs_equipes', j.id::text, to_jsonb(j), 'Joueur retiré de la compétition');
end;
$$;
revoke execute on function public.retirer_joueur_equipe from public, anon;
grant execute on function public.retirer_joueur_equipe to authenticated;

-- La carte en ligne affiche les joueurs de l'équipe (les noms seulement).
create or replace function public.lire_carte_en_ligne(p_adresse text, p_identifiant text, p_mot_de_passe text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  i public.inscriptions_competition := public.verifier_acces_carte(p_adresse, p_identifiant, p_mot_de_passe);
begin
  return jsonb_build_object(
    'nom', coalesce(i.nom_libre, (select j.prenom || ' ' || j.nom from public.joueurs j where j.id = i.joueur_id)),
    'validee', i.statut_carte = 'validee',
    'joueurs', (select coalesce(jsonb_agg(e.nom order by e.nom), '[]') from public.joueurs_equipes e where e.equipe_id = i.id),
    'trous', (select coalesce(jsonb_agg(jsonb_build_object('numero', t.numero, 'par', t.par) order by t.numero), '[]')
              from public.trous t join public.competitions c on c.parcours_id = t.parcours_id where c.id = i.competition_id),
    'scores', (select coalesce(jsonb_object_agg(s.trou, s.coups), '{}') from public.scores_competition s where s.inscription_id = i.id));
end;
$$;
