-- Parcours de 5 trous et inscription par le nom (migration 0019), avec les comptes de test de Yaoundé.
-- Tout est annulé à la fin (résultat affiché comme une « erreur » qui commence par PARCOURS SPÉCIAUX).
do $$
declare
  ya uuid; sportif uuid; membre uuid; f_sportif uuid; f_membre uuid;
  parc uuid; comp uuid; i_equipe uuid; i_membre uuid; n int; t int;
  jour_c date := (now() at time zone 'Africa/Douala')::date;
begin
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  select id into sportif from auth.users where email = 'sportifyde@appligolf.test';
  select id into membre from auth.users where email = 'membreyde@appligolf.test';
  if sportif is null or membre is null then raise exception 'PARCOURS SPÉCIAUX : comptes de test introuvables'; end if;
  select id into f_sportif from public.joueurs where compte_id = sportif;
  select id into f_membre from public.joueurs where compte_id = membre;
  insert into public.adhesions (joueur_id, club_id) values (f_membre, ya) on conflict do nothing;
  insert into public.parcours (club_id, nom, nb_trous) values (ya, 'Test cinq trous', 5) returning id into parc;
  insert into public.trous (parcours_id, numero, par, ordre_difficulte) select parc, g, 5, g from generate_series(1, 5) g;
  begin insert into public.parcours (club_id, nom, nb_trous) values (ya, 'Test 19', 19); raise exception 'PARCOURS SPÉCIAUX : 19 trous acceptés';
  exception when check_violation then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', sportif, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.competitions (club_id, parcours_id, nom, jour, formule, pourcentage_index, date_limite_inscription, heure_premier_depart, statut, cree_par)
  values (ya, parc, 'Test cross', jour_c, 'stroke_net', 0, jour_c, '15:00', 'inscriptions', f_sportif) returning id into comp;
  i_equipe := public.inscrire_nom_competition(comp, '  Équipe Test ');
  begin perform public.inscrire_nom_competition(comp, 'équipe test'); raise exception 'PARCOURS SPÉCIAUX : doublon accepté';
  exception when unique_violation then null; end;
  begin perform public.inscrire_nom_competition(comp, ' '); raise exception 'PARCOURS SPÉCIAUX : nom vide accepté';
  exception when invalid_parameter_value then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  i_membre := public.inscrire_competition(comp, null);
  begin perform public.inscrire_nom_competition(comp, 'Intrus'); raise exception 'PARCOURS SPÉCIAUX : un membre inscrit un nom';
  exception when insufficient_privilege then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', sportif, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.tirer_departs(comp, 'hasard');
  perform public.publier_tirage(comp);
  begin perform public.valider_carte(i_equipe, true, null); raise exception 'PARCOURS SPÉCIAUX : carte incomplète validée';
  exception when invalid_parameter_value then null; end;
  for t in 1..5 loop
    perform public.saisir_score(i_equipe, t, 5);
    perform public.saisir_score(i_membre, t, 6);
  end loop;
  begin perform public.saisir_score(i_equipe, 6, 5); raise exception 'PARCOURS SPÉCIAUX : trou 6 accepté';
  exception when invalid_parameter_value then null; end;
  perform public.valider_carte(i_equipe, true, null);
  begin perform public.valider_carte(i_membre, true, null); raise exception 'PARCOURS SPÉCIAUX : carte de membre validée sans contresignature';
  exception when invalid_parameter_value then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.inscrits_competition(comp) where nom = 'Équipe Test' and je_marque and not est_moi and index_jeu = 0;
  if n <> 1 then raise exception 'PARCOURS SPÉCIAUX : l''équipe n''apparaît pas correctement au membre'; end if;
  reset role;
  raise exception 'PARCOURS SPÉCIAUX OK : 5 trous, inscription par le nom, droits, saisie, validation. Base inchangée.';
end;
$$;
