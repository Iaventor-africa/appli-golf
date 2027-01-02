-- Joueurs et équipes : droits, contrôles, journal. Ne laisse rien en base (fin par une exception).
-- Demande une compétition non terminée avec une équipe inscrite par son nom.
do $$
declare
  c public.competitions; eq uuid; admin uuid; accueil uuid; j uuid; n int;
begin
  select x.* into c from public.competitions x where x.statut <> 'terminee' and exists (select 1 from public.inscriptions_competition where competition_id = x.id and nom_libre is not null) limit 1;
  select id into eq from public.inscriptions_competition where competition_id = c.id and nom_libre is not null limit 1;
  select p.compte_id into admin from public.roles o join public.joueurs p on p.id = o.joueur_id where o.club_id = c.club_id and o.role = 'admin' and p.compte_id is not null limit 1;
  select p.compte_id into accueil from public.roles o join public.joueurs p on p.id = o.joueur_id where o.club_id = c.club_id and o.role = 'accueil' and p.compte_id is not null limit 1;
  if eq is null or admin is null or accueil is null then raise exception 'Il manque une équipe, un administrateur ou l''accueil'; end if;

  set local role anon;
  begin perform 1 from public.joueurs_equipes; raise exception 'ÉCHEC : liste lisible sans compte' using errcode = 'XX001';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.enregistrer_joueurs_equipes(c.id, '[{"nom":"Essai SQL"}]'); raise exception 'ÉCHEC : accueil accepté' using errcode = 'XX001';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.enregistrer_joueurs_equipes(c.id, '[{"nom":"Essai SQL","handicap":12.4}]');
  select id into j from public.joueurs_equipes where competition_id = c.id and nom = 'Essai SQL' and handicap = 12.4;
  perform public.enregistrer_joueurs_equipes(c.id, jsonb_build_array(jsonb_build_object('id', j, 'nom', 'Essai SQL', 'handicap', 10, 'equipe_id', eq)));
  begin perform public.enregistrer_joueurs_equipes(c.id, '[{"nom":"essai sql"}]'); raise exception 'ÉCHEC : doublon' using errcode = 'XX001';
  exception when unique_violation then null; end;
  begin perform public.enregistrer_joueurs_equipes(c.id, '[{"nom":"Essai 2","handicap":55}]'); raise exception 'ÉCHEC : handicap 55' using errcode = 'XX001';
  exception when invalid_parameter_value then null; end;
  begin perform public.enregistrer_joueurs_equipes(c.id, jsonb_build_array(jsonb_build_object('nom', 'Essai 2', 'equipe_id', gen_random_uuid()))); raise exception 'ÉCHEC : équipe étrangère' using errcode = 'XX001';
  exception when invalid_parameter_value then null; end;
  begin update public.joueurs_equipes set nom = 'X' where id = j; raise exception 'ÉCHEC : écriture directe' using errcode = 'XX001';
  exception when insufficient_privilege then null; end;
  perform public.retirer_joueur_equipe(j);
  reset role;
  select count(*) into n from public.journal_audit where table_cible = 'joueurs_equipes' and ligne_id = j::text;
  if n <> 3 then raise exception 'ÉCHEC : journal (% lignes)', n; end if;
  raise exception 'JOUEURS ET ÉQUIPES OK : droits, contrôles, journal. Base inchangée.';
end;
$$;
