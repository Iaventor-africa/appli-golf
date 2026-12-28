-- Parcours des départs, joué avec les comptes de test de Yaoundé (membreyde, starteryde, accueilyde).
-- À exécuter dans l'éditeur SQL de Supabase. Tout est annulé à la fin (résultat affiché comme une
-- « erreur » qui commence par DÉPARTS), la base n'est pas modifiée.
do $$
declare
  ya uuid;
  membre uuid; starter uuid; accueil uuid;
  fiche_membre uuid;
  demain date := (now() at time zone 'Africa/Douala')::date + 1;
  resa uuid;
  n int;
  attendu text;
begin
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  select id into membre from auth.users where email = 'membreyde@appligolf.test';
  select id into starter from auth.users where email = 'starteryde@appligolf.test';
  select id into accueil from auth.users where email = 'accueilyde@appligolf.test';
  if membre is null or starter is null or accueil is null then raise exception 'DÉPARTS : comptes de test introuvables'; end if;
  select id into fiche_membre from public.joueurs where compte_id = membre;
  -- Réglages connus pour le test : 07:00–08:00, toutes les 10 min, 4 joueurs.
  update public.clubs set heure_premier_depart = '07:00', heure_dernier_depart = '08:00',
    intervalle_departs_min = 10, joueurs_max_par_depart = 4, reservation_jours_avance = 7, annulation_minutes_avant = 60, departs_trou_10 = true,
    heure_dernier_depart_18 = '07:30'
  where id = ya;
  -- Les vraies réservations et blocages à venir du club sont mis de côté le temps du test (tout est annulé à la fin).
  update public.reservations_depart set statut = 'annulee' where club_id = ya and jour >= demain - 1;
  delete from public.blocages_departs where club_id = ya and jour >= demain - 1;

  -- Le membre réserve demain 07:10 avec deux invités.
  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.reserver_depart(ya, demain, '07:10', array['Invité Un', 'Invité Deux']);
  select count(*) into n from public.feuille_departs(ya, demain);
  if n <> 3 then raise exception 'DÉPARTS : 3 joueurs attendus sur la feuille, % trouvés', n; end if;
  -- Refus attendus : deuxième départ le même jour, créneau inexistant, trop loin, trop de joueurs.
  begin perform public.reserver_depart(ya, demain, '07:30', '{}'); raise exception 'DÉPARTS : double réservation acceptée';
  exception when unique_violation then null; end;
  begin perform public.reserver_depart(ya, demain + 1, '07:05', '{}'); raise exception 'DÉPARTS : créneau 07:05 accepté';
  exception when invalid_parameter_value then null; end;
  begin perform public.reserver_depart(ya, demain + 30, '07:10', '{}'); raise exception 'DÉPARTS : réservation à 30 jours acceptée';
  exception when invalid_parameter_value then null; end;
  begin perform public.reserver_depart(ya, demain + 1, '07:20', array['A', 'B', 'C', 'D']); raise exception 'DÉPARTS : 5 joueurs acceptés';
  exception when check_violation then null; end;
  reset role;

  -- Le starter complète le départ, puis le cinquième est refusé.
  perform set_config('request.jwt.claims', json_build_object('sub', starter, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.ajouter_au_depart(ya, demain, '07:10', null, 'Invité Trois');
  begin perform public.ajouter_au_depart(ya, demain, '07:10', null, 'Invité Quatre'); raise exception 'DÉPARTS : départ à 5 accepté';
  exception when check_violation then null; end;
  -- Le trou 10 a ses propres places au même horaire.
  perform public.ajouter_au_depart(ya, demain, '07:10', null, 'Invité Dix', 10);
  select count(*) into n from public.feuille_departs(ya, demain) where trou_depart = 10;
  if n <> 1 then raise exception 'DÉPARTS : 1 joueur attendu au trou 10, % trouvés', n; end if;
  select reservation_id into resa from public.feuille_departs(ya, demain) where nom like 'Invité Dix%';
  perform public.annuler_reservation_depart(resa, 'Test trou 10');
  select reservation_id into resa from public.feuille_departs(ya, demain) where joueur_id = fiche_membre;
  perform public.pointer_depart(resa, 'arrivee');
  reset role;

  -- Le membre annule (délai respecté) : ses invités partent avec lui, pas celui ajouté par le starter.
  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.annuler_reservation_depart(resa, null);
  select count(*), string_agg(nom, ',') into n, attendu from public.feuille_departs(ya, demain);
  if n <> 1 then raise exception 'DÉPARTS : après annulation, 1 joueur attendu, trouvés : %', attendu; end if;
  reset role;

  -- L'accueil retire le dernier joueur : motif obligatoire, ligne au journal.
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select reservation_id into resa from public.feuille_departs(ya, demain);
  begin perform public.annuler_reservation_depart(resa, ''); raise exception 'DÉPARTS : retrait sans motif accepté';
  exception when invalid_parameter_value then null; end;
  perform public.annuler_reservation_depart(resa, 'Test de retrait');
  reset role;
  select count(*) into n from public.journal_audit where table_cible = 'reservations_depart' and motif = 'Test de retrait';
  if n <> 1 then raise exception 'DÉPARTS : retrait absent du journal'; end if;

  -- Annulation par le joueur : possible jusqu'à 1 h avant, plus après.
  declare
    proche timestamp := (now() at time zone 'Africa/Douala') + interval '30 minutes';
    loin timestamp := (now() at time zone 'Africa/Douala') + interval '3 hours';
    r_proche uuid; r_loin uuid;
  begin
    insert into public.reservations_depart (club_id, jour, heure, nom_invite, reserve_par)
      values (ya, proche::date, proche::time, 'Invité Proche', fiche_membre) returning id into r_proche;
    insert into public.reservations_depart (club_id, jour, heure, nom_invite, reserve_par)
      values (ya, loin::date, loin::time, 'Invité Loin', fiche_membre) returning id into r_loin;
    perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
    set local role authenticated;
    begin perform public.annuler_reservation_depart(r_proche, null); raise exception 'DÉPARTS : annulation à 30 min acceptée';
    exception when insufficient_privilege then null; end;
    perform public.annuler_reservation_depart(r_loin, null);
    reset role;
  end;

  -- 9 ou 18 trous : après 07:30 (limite du test), 18 trous refusé, 9 trous accepté, invités compris.
  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.reserver_depart(ya, demain + 2, '07:40', '{}', 1, 18); raise exception 'DÉPARTS : 18 trous après la limite acceptés';
  exception when invalid_parameter_value then null; end;
  perform public.reserver_depart(ya, demain + 2, '07:40', array['Invité Neuf'], 1, 9);
  select count(*) into n from public.feuille_departs(ya, demain + 2) where nb_trous = 9;
  if n <> 2 then raise exception 'DÉPARTS : 2 joueurs en 9 trous attendus, % trouvés', n; end if;
  reset role;

  -- Trou 10 fermé : la réservation y est refusée.
  update public.clubs set departs_trou_10 = false where id = ya;
  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.reserver_depart(ya, demain + 1, '07:00', '{}', 10); raise exception 'DÉPARTS : trou 10 fermé accepté';
  exception when invalid_parameter_value then null; end;
  reset role;

  raise exception 'DÉPARTS OK : réservation avec invités, refus (doublon, créneau, délai, capacité), trou 10, 9 ou 18 trous, ajout par le starter, arrivée, annulation par le membre (1 h avant), retrait par l''accueil tracé. Base inchangée.';
end;
$$;
