-- Index de jeu d'un inscrit, fixé pour une compétition (Ol, 2 janv. 2027 : équipes du cross Dagobert).
-- L'index du club n'est pas touché : il reste calculé à partir des cartes. Chaque changement est au journal.
create function public.fixer_index_jeu(inscription uuid, p_index int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  c public.competitions;
begin
  select * into i from public.inscriptions_competition where id = inscription for update;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  if not public.a_role(i.club_id, '{sportif,admin}') then
    raise exception 'Seuls le secrétariat sportif et l''administrateur fixent l''index de jeu.' using errcode = '42501';
  end if;
  select * into c from public.competitions where id = i.competition_id;
  if c.statut = 'terminee' then raise exception 'Cette compétition est terminée.' using errcode = '22023'; end if;
  if p_index is null or p_index < 0 or p_index > 54 then
    raise exception 'L''index de jeu est un nombre entier entre 0 et 54.' using errcode = '22023';
  end if;
  if p_index = i.index_jeu then return; end if;
  update public.inscriptions_competition set index_jeu = p_index where id = i.id;
  insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
  values (i.club_id, public.mon_joueur_id(), 'inscriptions_competition', i.id::text,
          jsonb_build_object('index_jeu', i.index_jeu), jsonb_build_object('index_jeu', p_index), 'Index de jeu fixé pour la compétition');
end;
$$;
revoke execute on function public.fixer_index_jeu from public, anon;
grant execute on function public.fixer_index_jeu to authenticated;

-- Une équipe ou un joueur sans fiche part de 0 (et non de 54) : l'organisateur fixe ensuite son index de jeu.
create or replace function public.inscrire_nom_competition(competition uuid, p_nom text) returns uuid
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
  values (c.id, c.club_id, trim(p_nom), 0)
  returning id into nouvelle;
  return nouvelle;
exception when unique_violation then
  raise exception 'Ce nom est déjà inscrit.' using errcode = '23505';
end;
$$;
