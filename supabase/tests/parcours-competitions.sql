-- Parcours d'une compétition, joué avec les comptes de test de Yaoundé (sportifyde, membreyde, comiteyde, accueilyde).
-- À exécuter dans l'éditeur SQL de Supabase. Tout est annulé à la fin (résultat affiché comme une
-- « erreur » qui commence par COMPÉTITIONS), la base n'est pas modifiée.
do $$
declare
  ya uuid;
  sportif uuid; membre uuid; comite uuid; accueil uuid;
  f_sportif uuid; f_membre uuid; f_comite uuid; virtuel uuid;
  parc uuid;
  comp uuid;
  i_membre uuid; i_comite uuid; i_virtuel uuid;
  jour_c date := (now() at time zone 'Africa/Douala')::date + 10;
  n int;
  t int;
  etat public.statut_carte;
begin
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  select id into sportif from auth.users where email = 'sportifyde@appligolf.test';
  select id into membre from auth.users where email = 'membreyde@appligolf.test';
  select id into comite from auth.users where email = 'comiteyde@appligolf.test';
  select id into accueil from auth.users where email = 'accueilyde@appligolf.test';
  if sportif is null or membre is null or comite is null or accueil is null then
    raise exception 'COMPÉTITIONS : comptes de test introuvables';
  end if;
  select id into f_sportif from public.joueurs where compte_id = sportif;
  select id into f_membre from public.joueurs where compte_id = membre;
  select id into f_comite from public.joueurs where compte_id = comite;
  select a.joueur_id into virtuel from public.adhesions a join public.joueurs j on j.id = a.joueur_id
    where a.club_id = ya and j.compte_id is null limit 1;
  if virtuel is null then raise exception 'COMPÉTITIONS : aucun membre fictif sans compte'; end if;

  -- Préparation (annulée à la fin) : le membre du comité joue aussi, parcours de 9 trous par 4.
  insert into public.adhesions (joueur_id, club_id) values (f_comite, ya) on conflict do nothing;
  update public.adhesions set statut = 'actif' where club_id = ya and joueur_id in (f_membre, f_comite, virtuel);
  update public.clubs set intervalle_departs_min = 10, heure_premier_depart = '07:00', heure_dernier_depart = '15:00' where id = ya;
  insert into public.parcours (club_id, nom, nb_trous) values (ya, 'Test compétitions', 9) returning id into parc;
  insert into public.trous (parcours_id, numero, par, ordre_difficulte) select parc, g, 4, g from generate_series(1, 9) g;

  -- Le secrétariat sportif crée la compétition (brouillon : invisible des membres), puis ouvre les inscriptions.
  perform set_config('request.jwt.claims', json_build_object('sub', sportif, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.competitions (club_id, parcours_id, nom, jour, formule, date_limite_inscription, heure_premier_depart, taille_parties, cree_par)
  values (ya, parc, 'Test', jour_c, 'stableford', jour_c - 2, '08:00', 4, f_sportif) returning id into comp;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.competitions where id = comp;
  if n <> 0 then raise exception 'COMPÉTITIONS : un brouillon est visible du membre'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', sportif, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.competitions set statut = 'inscriptions' where id = comp;
  reset role;

  -- Inscriptions : le membre lui-même (une seule fois, et pas pour un autre), le comité, l'accueil pour un membre sans compte.
  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  i_membre := public.inscrire_competition(comp, null);
  begin perform public.inscrire_competition(comp, null); raise exception 'COMPÉTITIONS : double inscription acceptée';
  exception when unique_violation then null; end;
  begin perform public.inscrire_competition(comp, virtuel); raise exception 'COMPÉTITIONS : le membre inscrit quelqu''un d''autre';
  exception when insufficient_privilege then null; end;
  begin perform public.saisir_score(i_membre, 1, 4); raise exception 'COMPÉTITIONS : score accepté avant le tirage';
  exception when invalid_parameter_value then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', comite, 'role', 'authenticated')::text, true);
  set local role authenticated;
  i_comite := public.inscrire_competition(comp, null);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  set local role authenticated;
  i_virtuel := public.inscrire_competition(comp, virtuel);
  begin perform public.tirer_departs(comp, 'index'); raise exception 'COMPÉTITIONS : l''accueil fait le tirage';
  exception when insufficient_privilege then null; end;
  reset role;

  -- Tirage et publication : une partie de 3 à 08:00, créneau bloqué sur la feuille de départs.
  perform set_config('request.jwt.claims', json_build_object('sub', sportif, 'role', 'authenticated')::text, true);
  set local role authenticated;
  n := public.tirer_departs(comp, 'hasard');
  if n <> 3 then raise exception 'COMPÉTITIONS : 3 joueurs tirés attendus, %', n; end if;
  perform public.publier_tirage(comp);
  reset role;
  select count(distinct heure_depart) into n from public.inscriptions_competition where competition_id = comp and heure_depart = '08:00';
  if n <> 1 then raise exception 'COMPÉTITIONS : la partie n''est pas à 08:00'; end if;
  select count(*) into n from public.blocages_departs where club_id = ya and jour = jour_c and motif = 'Compétition : Test';
  if n <> 1 then raise exception 'COMPÉTITIONS : créneau non bloqué sur la feuille de départs'; end if;

  -- Le membre saisit sa carte et celle du comité (il est son marqueur), mais ne peut pas signer la sienne.
  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.inscrits_competition(comp) where je_marque;
  if n <> 2 then raise exception 'COMPÉTITIONS : le membre devrait marquer 2 joueurs, %', n; end if;
  for t in 1..9 loop
    perform public.saisir_score(i_membre, t, 4);
    perform public.saisir_score(i_comite, t, 5);
  end loop;
  begin perform public.signer_carte(i_membre); raise exception 'COMPÉTITIONS : un joueur signe sa propre carte';
  exception when insufficient_privilege then null; end;
  perform public.signer_carte(i_comite);
  begin perform public.saisir_score(i_membre, 10, 4); raise exception 'COMPÉTITIONS : trou 10 accepté sur 9 trous';
  exception when invalid_parameter_value then null; end;
  reset role;

  -- Le comité contresigne la carte du membre ; une correction fait tomber la signature, il resigne.
  perform set_config('request.jwt.claims', json_build_object('sub', comite, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.signer_carte(i_membre);
  perform public.saisir_score(i_membre, 9, 3);
  select statut_carte into etat from public.inscriptions_competition where id = i_membre;
  if etat <> 'en_saisie' then raise exception 'COMPÉTITIONS : la correction n''a pas annulé la signature'; end if;
  perform public.signer_carte(i_membre);
  begin perform public.valider_carte(i_membre, true, null); raise exception 'COMPÉTITIONS : un joueur valide une carte';
  exception when insufficient_privilege then null; end;
  reset role;

  -- Le secrétariat valide la carte du membre, renvoie celle du comité avec motif, refuse une carte incomplète.
  perform set_config('request.jwt.claims', json_build_object('sub', sportif, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.valider_carte(i_membre, true, null);
  begin perform public.valider_carte(i_virtuel, true, null); raise exception 'COMPÉTITIONS : carte non signée validée';
  exception when invalid_parameter_value then null; end;
  begin perform public.valider_carte(i_comite, false, ''); raise exception 'COMPÉTITIONS : renvoi sans motif accepté';
  exception when invalid_parameter_value then null; end;
  perform public.valider_carte(i_comite, false, 'Erreur au trou 3');
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.saisir_score(i_membre, 1, 5); raise exception 'COMPÉTITIONS : carte validée modifiée';
  exception when invalid_parameter_value then null; end;
  reset role;

  select count(*) into n from public.journal_audit where table_cible = 'inscriptions_competition' and ligne_id = i_comite::text;
  if n <> 1 then raise exception 'COMPÉTITIONS : renvoi en saisie absent du journal'; end if;
  select statut_carte into etat from public.inscriptions_competition where id = i_comite;
  if etat <> 'en_saisie' then raise exception 'COMPÉTITIONS : carte du comité pas revenue en saisie'; end if;

  raise exception 'COMPÉTITIONS OK : création, inscriptions, tirage, publication, cartes, contresignature, validation. Base inchangée.';
end;
$$;
