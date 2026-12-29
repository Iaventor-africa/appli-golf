-- Parcours des visiteurs : réserver sans adhésion, devoir son green fee, le régler à l'accueil, devenir membre.
-- À exécuter dans l'éditeur SQL de Supabase après la migration 0015. Tout est annulé à la fin : le résultat s'affiche
-- comme une « erreur » qui commence par VISITEURS, et la base n'est pas modifiée.
do $$
declare
  ya uuid;
  accueil uuid := gen_random_uuid();
  starter uuid := gen_random_uuid();
  membre uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  fiche uuid := gen_random_uuid();
  -- Un mardi, un samedi et un mercredi férié, dans la fenêtre de réservation élargie pour le test.
  mardi date := public.aujourdhui_club() + 7 + (9 - extract(isodow from public.aujourdhui_club())::int) % 7;
  samedi date;
  ferie date;
  resa uuid;
  resa_invite uuid;
  dem uuid;
  n int;
  etape text := 'préparation';
begin
  samedi := mardi + 4;
  ferie := mardi + 1;
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.nom || '@exemple.invalid',
    jsonb_build_object('prenom', 'Test', 'nom', u.nom), now(), now(), now()
  from (values (accueil, 'visaccueil'), (starter, 'visstarter'), (membre, 'vismembre'), (a, 'visiteur-a'), (b, 'visiteur-b')) as u(id, nom);
  insert into public.roles values (accueil, ya, 'accueil'), (starter, ya, 'starter');
  insert into public.adhesions (joueur_id, club_id) values (membre, ya);
  insert into public.joueurs (id, prenom, nom) values (fiche, 'Test', 'Ancienne');
  insert into public.adhesions (joueur_id, club_id) values (fiche, ya);
  update public.clubs set heure_premier_depart = '07:00', heure_dernier_depart = '17:00', intervalle_departs_min = 10,
    joueurs_max_par_depart = 4, reservation_jours_avance = 30, heure_dernier_depart_18 = null, reservation_visiteurs = true
  where id = ya;
  delete from public.reservations_depart where club_id = ya and jour in (mardi, samedi, ferie);
  delete from public.blocages_departs where club_id = ya and jour in (mardi, samedi, ferie);
  delete from public.jours_feries where club_id = ya;
  insert into public.jours_feries values (ya, ferie, 'Test');
  delete from public.tarifs_jeu where club_id = ya;
  insert into public.tarifs_jeu (club_id, saison, rubrique, libelle, montant, jours)
  values (ya, 2020, 'green_fee', 'S', 25000, 'semaine'), (ya, 2020, 'green_fee', 'W', 30000, 'week_end');

  etape := 'le membre réserve avec un invité';
  perform set_config('request.jwt.claims', json_build_object('sub', membre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.reserver_depart(ya, mardi, '07:00', array['Invité']);
  select count(*) into n from public.feuille_departs(ya, mardi) where (est_moi and green_fee_du is null) or (invite and green_fee_du = 25000);
  if n <> 2 then raise exception 'green fee du membre ou de son invité faux'; end if;

  etape := 'le visiteur réserve';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.feuille_departs(ya, mardi)
    where nom = 'Joueur' and joueur_id is null and green_fee_du is null and not visiteur and not est_moi;
  if n <> 1 then raise exception 'le visiteur voit les autres joueurs (% ligne masquée au lieu de 1)', n; end if;
  perform public.reserver_depart(ya, mardi, '07:10', array['Ami']);
  perform public.reserver_depart(ya, samedi, '07:10', '{}', 1, 9);
  perform public.reserver_depart(ya, ferie, '07:10', '{}');
  begin perform public.reserver_depart(ya, mardi, '08:00', '{}'); raise exception 'deux départs le même jour';
  exception when unique_violation then null; end;
  select count(*) into n from public.reservations_depart where reserve_par = a and not green_fee_paye
    and green_fee_du = case when jour = mardi then 25000 else 30000 end;
  if n <> 4 then raise exception 'montants dus faux'; end if;
  select id into resa from public.reservations_depart where joueur_id = a and jour = mardi;
  select id into resa_invite from public.reservations_depart where reserve_par = a and joueur_id is null;

  etape := 'le visiteur ne touche pas à son green fee';
  update public.reservations_depart set green_fee_paye = true where id = resa;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'modification directe admise'; end if;
  begin perform public.noter_green_fee(resa, 'paye'); raise exception 'le visiteur se dit payé';
  exception when insufficient_privilege then null; end;
  begin perform public.lever_green_fees(a, ya); raise exception 'fonction interne ouverte';
  exception when insufficient_privilege then null; end;

  etape := 'le starter voit mais n''encaisse pas';
  perform set_config('request.jwt.claims', json_build_object('sub', starter, 'role', 'authenticated')::text, true);
  select count(*) into n from public.feuille_departs(ya, mardi) where visiteur and nom = 'Test visiteur-a' and green_fee_du = 25000;
  if n <> 1 then raise exception 'visiteur mal affiché à l''équipe'; end if;
  begin perform public.noter_green_fee(resa, 'paye'); raise exception 'le starter encaisse';
  exception when insufficient_privilege then null; end;

  etape := 'l''accueil note les green fees';
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  perform public.noter_green_fee(resa, 'paye');
  begin perform public.noter_green_fee(resa, 'paye'); raise exception 'payé deux fois';
  exception when invalid_parameter_value then null; end;
  begin perform public.noter_green_fee(resa, 'non_du', 'x'); raise exception 'somme payée dispensée';
  exception when invalid_parameter_value then null; end;
  begin perform public.noter_green_fee(resa, 'a_regler', ' '); raise exception 'correction sans motif';
  exception when invalid_parameter_value then null; end;
  perform public.noter_green_fee(resa, 'a_regler', 'Erreur de ligne');
  perform public.noter_green_fee(resa, 'paye');
  perform public.noter_green_fee(resa_invite, 'non_du', 'Membre inscrit comme invité');
  perform public.ajouter_au_depart(ya, samedi, '09:00', null, 'Passage');
  perform public.ajouter_au_depart(ya, samedi, '09:00', membre, null);
  select count(*) into n from public.feuille_departs(ya, samedi) where heure = '09:00' and coalesce(green_fee_du, 0) = case when invite then 30000 else 0 end;
  if n <> 2 then raise exception 'ajout par l''accueil : green fee faux'; end if;
  reset role;
  select count(*) into n from public.journal_audit where auteur_id = accueil and table_cible = 'reservations_depart';
  if n <> 4 then raise exception 'journal : % lignes au lieu de 4', n; end if;

  etape := 'le visiteur devient membre';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  dem := public.demander_adhesion(ya, null);
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  perform public.accepter_demande_adhesion(dem, 'membre', null, null);
  reset role;
  select count(*) into n from public.reservations_depart where joueur_id = a
    and ((jour = mardi and green_fee_paye and green_fee_du = 25000) or (jour <> mardi and green_fee_du is null));
  if n <> 3 then raise exception 'green fees mal repris'; end if;

  etape := 'le compte d''un visiteur est relié à sa fiche de membre';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.reserver_depart(ya, mardi, '10:00', array['Ami de B']);
  dem := public.demander_adhesion(ya, null);
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  perform public.ajouter_au_depart(ya, mardi, '11:00', fiche, null);
  begin perform public.rattacher_demande_adhesion(dem, fiche); raise exception 'deux départs le même jour après rattachement';
  exception when unique_violation then null; end;
  select reservation_id into resa from public.feuille_departs(ya, mardi) f where f.joueur_id = fiche;
  perform public.annuler_reservation_depart(resa, 'Doublon');
  perform public.rattacher_demande_adhesion(dem, fiche);
  reset role;
  select count(*) into n from public.reservations_depart where reserve_par = fiche and heure = '10:00'
    and ((joueur_id = fiche and green_fee_du is null) or (joueur_id is null and green_fee_du = 25000));
  if n <> 2 then raise exception 'départs mal repris'; end if;

  etape := 'refus attendus';
  update public.adhesions set statut = 'suspendu' where joueur_id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.reserver_depart(ya, mardi + 2, '07:10', '{}'); raise exception 'un membre suspendu réserve en visiteur';
  exception when insufficient_privilege then null; end;
  reset role;
  delete from public.adhesions where joueur_id = a;
  update public.clubs set reservation_visiteurs = false where id = ya;
  set local role authenticated;
  begin perform public.reserver_depart(ya, mardi + 2, '07:10', '{}'); raise exception 'réservation visiteur malgré la fermeture';
  exception when insufficient_privilege then null; end;
  begin perform public.feuille_departs(ya, mardi); raise exception 'feuille ouverte malgré la fermeture';
  exception when insufficient_privilege then null; end;
  reset role;
  update public.clubs set reservation_visiteurs = true where id = ya;
  update public.tarifs_jeu set jours = null where club_id = ya;
  set local role authenticated;
  begin perform public.reserver_depart(ya, mardi + 2, '07:10', '{}'); raise exception 'réservation visiteur sans tarif publié';
  exception when insufficient_privilege then null; end;
  reset role;

  raise exception 'VISITEURS OK : parcours complet et refus attendus vérifiés. Base inchangée.';
exception when others then
  if sqlerrm like 'VISITEURS OK%' then raise; end if;
  raise exception 'VISITEURS EN ÉCHEC à l''étape « % » : %', etape, sqlerrm;
end;
$$;
