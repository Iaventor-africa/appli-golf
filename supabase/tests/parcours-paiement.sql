-- Parcours du paiement en ligne : fermé par défaut, demande, confirmation unique, échec, somme déjà réglée, droit de jeu,
-- green fee d'un visiteur.
-- À exécuter dans l'éditeur SQL de Supabase. Tout est annulé à la fin : le résultat s'affiche comme une
-- « erreur » qui commence par PAIEMENT, et la base n'est pas modifiée.

do $$
declare
  ya uuid;
  accueil uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  cot uuid := gen_random_uuid();
  comp uuid := gen_random_uuid();
  insc uuid;
  parc uuid;
  d1 uuid;
  d2 uuid;
  d3 uuid;
  dj uuid;
  v uuid := gen_random_uuid();
  fiche uuid := gen_random_uuid();
  resa uuid;
  resa2 uuid;
  invite uuid;
  dem uuid;
  n int;
  s text;
  etape text := 'préparation';
begin
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.nom || '@exemple.invalid',
    jsonb_build_object('prenom', 'Test', 'nom', u.nom), now(), now()
  from (values (accueil, 'paieaccueil'), (a, 'paie-a'), (b, 'paie-b'), (v, 'paie-visiteur')) as u(id, nom);
  insert into public.roles values (accueil, ya, 'accueil');
  insert into public.adhesions (joueur_id, club_id) values (a, ya), (b, ya);
  insert into public.cotisations (id, club_id, joueur_id, saison, montant_du) values (cot, ya, a, 2099, 100000);
  insert into public.parcours (club_id, nom, nb_trous) values (ya, 'Test paiement', 9) returning id into parc;
  insert into public.competitions (id, club_id, parcours_id, nom, jour, date_limite_inscription, statut, droit_jeu, cree_par)
    values (comp, ya, parc, 'Test', current_date + 30, current_date + 20, 'inscriptions', 10000, accueil);
  insert into public.inscriptions_competition (competition_id, club_id, joueur_id) values (comp, ya, a) returning id into insc;
  update public.paiement_en_ligne set actif = false where club_id = ya;

  etape := 'club fermé';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.demander_paiement_cotisation(cot, 1000); raise exception 'paiement admis dans un club fermé';
  exception when invalid_parameter_value then null; end;
  begin perform public.demander_paiement_droit_jeu(insc); raise exception 'droit de jeu admis dans un club fermé';
  exception when invalid_parameter_value then null; end;

  reset role;
  update public.paiement_en_ligne set actif = true where club_id = ya;
  set local role authenticated;

  etape := 'le membre demande';
  begin perform public.demander_paiement_cotisation(cot, 100001); raise exception 'montant trop élevé admis';
  exception when invalid_parameter_value then null; end;
  begin perform public.demander_paiement_cotisation(cot, -5); raise exception 'montant négatif admis';
  exception when invalid_parameter_value then null; end;
  d1 := public.demander_paiement_cotisation(cot, 40000);
  begin perform public.demander_paiement_cotisation(cot, 40000); raise exception 'deux demandes en cours';
  exception when unique_violation then null; end;

  etape := 'le membre ne confirme pas lui-même';
  begin perform public.terminer_demande_paiement(d1, true, 'FAUX', 40000); raise exception 'le membre confirme son paiement';
  exception when insufficient_privilege then null; end;
  begin insert into public.demandes_paiement (club_id, joueur_id, objet, cotisation_id, montant, statut) values (ya, a, 'cotisation', cot, 1, 'confirmee');
    raise exception 'écriture directe admise';
  exception when insufficient_privilege then null; end;

  etape := 'un autre membre ne voit et ne paie rien';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.demandes_paiement;
  if n <> 0 then raise exception 'demande visible par un autre membre'; end if;
  begin perform public.demander_paiement_cotisation(cot, 1000); raise exception 'paiement de la cotisation d''un autre';
  exception when no_data_found then null; end;

  etape := 'l''accueil ne saisit pas ce mode à la main';
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  select count(*) into n from public.demandes_paiement where id = d1;
  if n <> 1 then raise exception 'demande invisible pour l''accueil'; end if;
  begin insert into public.paiements_cotisation (cotisation_id, club_id, montant, mode, saisi_par) values (cot, ya, 1000, 'orange_money', accueil);
    raise exception 'saisie manuelle admise';
  exception when insufficient_privilege then null; end;
  insert into public.paiements_cotisation (cotisation_id, club_id, montant, mode, saisi_par) values (cot, ya, 10000, 'especes', accueil);

  etape := 'le serveur confirme, une seule écriture';
  set local role service_role;
  s := public.terminer_demande_paiement(d1, true, 'MP-1', 40000);
  if s <> 'confirmee' then raise exception 'statut %', s; end if;
  perform public.terminer_demande_paiement(d1, true, 'MP-1', 40000);
  perform public.terminer_demande_paiement(d1, false, null, null);
  reset role;
  select count(*), sum(montant) into n, s from public.paiements_cotisation where cotisation_id = cot and mode = 'orange_money';
  if n <> 1 or s <> '40000' then raise exception 'écritures : % pour %', n, s; end if;

  etape := 'réponse tardive après une nouvelle demande : rien n''est perdu ni compté deux fois';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  d2 := public.demander_paiement_cotisation(cot, 50000);
  reset role;
  update public.demandes_paiement set cree_le = now() - interval '2 hours' where id = d2;
  set local role authenticated;
  d3 := public.demander_paiement_cotisation(cot, 50000);
  set local role service_role;
  begin perform public.terminer_demande_paiement(d3, true, 'MP-1', 50000); raise exception 'même transaction comptée deux fois';
  exception when unique_violation then null; end;
  if public.terminer_demande_paiement(d3, true, 'MP-3', 50000) <> 'confirmee' then raise exception 'd3 non confirmée'; end if;
  if public.terminer_demande_paiement(d2, true, 'MP-2', 50000) <> 'a_verifier' then raise exception 'double paiement non signalé'; end if;
  reset role;
  select sum(montant) into n from public.paiements_cotisation where cotisation_id = cot;
  if n <> 100000 then raise exception 'total payé : %', n; end if;

  etape := 'droit de jeu : échec, montant différent, réussite';
  set local role authenticated;
  dj := public.demander_paiement_droit_jeu(insc);
  set local role service_role;
  if public.terminer_demande_paiement(dj, false, null, null) <> 'echouee' then raise exception 'échec mal noté'; end if;
  set local role authenticated;
  dj := public.demander_paiement_droit_jeu(insc);
  set local role service_role;
  if public.terminer_demande_paiement(dj, true, 'MP-4', 500) <> 'a_verifier' then raise exception 'montant différent admis'; end if;
  reset role;
  if (select droit_paye from public.inscriptions_competition where id = insc) then raise exception 'droit noté payé à tort'; end if;
  set local role authenticated;
  dj := public.demander_paiement_droit_jeu(insc);
  set local role service_role;
  perform public.terminer_demande_paiement(dj, true, 'MP-5', 10000);
  reset role;
  if not (select droit_paye from public.inscriptions_competition where id = insc) then raise exception 'droit payé non noté'; end if;

  etape := 'green fee : le visiteur paie le sien, pas celui de son invité';
  insert into public.reservations_depart (club_id, jour, heure, joueur_id, reserve_par, green_fee_du)
    values (ya, public.aujourdhui_club() + 40, '08:00', v, v, 25000) returning id into resa;
  insert into public.reservations_depart (club_id, jour, heure, joueur_id, reserve_par, green_fee_du)
    values (ya, public.aujourdhui_club() + 41, '08:00', v, v, 25000) returning id into resa2;
  insert into public.reservations_depart (club_id, jour, heure, nom_invite, reserve_par, green_fee_du)
    values (ya, public.aujourdhui_club() + 40, '08:00', 'Invité', v, 25000) returning id into invite;
  begin perform public.demander_paiement_green_fee(resa); raise exception 'green fee d''un autre payé';
  exception when no_data_found then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.demander_paiement_green_fee(invite); raise exception 'green fee de l''invité admis';
  exception when no_data_found then null; end;
  d1 := public.demander_paiement_green_fee(resa);
  d2 := public.demander_paiement_green_fee(resa2);
  dem := public.demander_adhesion(ya, null);
  set local role service_role;
  if public.terminer_demande_paiement(d1, true, 'MP-6', 25000) <> 'confirmee' then raise exception 'green fee non confirmé'; end if;
  reset role;
  if not (select green_fee_paye from public.reservations_depart where id = resa) then raise exception 'green fee payé non noté'; end if;
  set local role authenticated;
  begin perform public.demander_paiement_green_fee(resa); raise exception 'green fee payé deux fois';
  exception when invalid_parameter_value then null; end;

  etape := 'le visiteur devient membre : ses demandes suivent, le paiement tardif est à vérifier';
  reset role;
  insert into public.joueurs (id, prenom, nom) values (fiche, 'Test', 'Fiche');
  insert into public.adhesions (joueur_id, club_id) values (fiche, ya);
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.rattacher_demande_adhesion(dem, fiche);
  set local role service_role;
  if public.terminer_demande_paiement(d2, true, 'MP-7', 25000) <> 'a_verifier' then raise exception 'green fee non dû encaissé'; end if;
  reset role;
  select count(*) into n from public.demandes_paiement where joueur_id = fiche;
  if n <> 2 then raise exception 'demandes suivies : %', n; end if;

  raise exception 'PAIEMENT OK : fermé par défaut, une seule écriture par transaction, cas douteux signalés. Base inchangée.';
exception when others then
  if sqlerrm like 'PAIEMENT OK%' then raise; end if;
  raise exception 'PAIEMENT EN ÉCHEC à l''étape « % » : %', etape, sqlerrm;
end;
$$;
