-- Test de cloisonnement entre clubs.
-- À exécuter dans l'éditeur SQL de Supabase. Crée deux comptes fictifs (un administrateur
-- par club), se met dans la peau de chacun et vérifie qu'il ne voit ni ne modifie rien
-- de l'autre club. Tout est annulé à la fin : le résultat s'affiche comme une « erreur »
-- qui commence par CLOISONNEMENT, et la base n'est pas modifiée.

do $$
declare
  nk uuid;
  ya uuid;
  comptes uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  clubs_a uuid[];
  i int;
  moi uuid;
  mon_club uuid;
  autre_club uuid;
  autre_compte uuid;
  cotis uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  paiements bigint[] := array[0, 0]::bigint[];
  comps uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  inscr uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  demandes uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  paies uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  resas uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  parc uuid;
  p_id bigint;
  n int;
  echecs int := 0;
  rapport text := '';
begin
  select id into nk from public.clubs where nom = 'Nkoabe Golf Club';
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  clubs_a := array[nk, ya];

  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
    (comptes[1], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'test-nkoabe@exemple.invalid', '{"prenom":"Test","nom":"Nkoabe"}', now(), now()),
    (comptes[2], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'test-yaounde@exemple.invalid', '{"prenom":"Test","nom":"Yaoundé"}', now(), now());

  -- Un compte de l'autre club est un visiteur : la réservation aux visiteurs est fermée le temps du test,
  -- parcours-visiteurs.sql vérifie ce qu'ils voient quand elle est ouverte.
  update public.clubs set reservation_visiteurs = false where id in (nk, ya);

  for i in 1..2 loop
    insert into public.roles values (comptes[i], clubs_a[i], 'admin'), (comptes[i], clubs_a[i], 'accueil');
    insert into public.adhesions (joueur_id, club_id) values (comptes[i], clubs_a[i]);
    insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, motif)
      values (clubs_a[i], comptes[i], 'test', 'test', 'test de cloisonnement');
    insert into public.formules_cotisation (club_id, saison, libelle, montant) values (clubs_a[i], 2099, 'Test', 100000);
    insert into public.cotisations (id, club_id, joueur_id, saison, montant_du) values (cotis[i], clubs_a[i], comptes[i], 2099, 100000);
    insert into public.paiements_cotisation (cotisation_id, club_id, montant, mode, saisi_par)
      values (cotis[i], clubs_a[i], 50000, 'especes', comptes[i]) returning id into p_id;
    paiements[i] := p_id;
    insert into public.reservations_depart (id, club_id, jour, heure, joueur_id, reserve_par, green_fee_du)
      values (resas[i], clubs_a[i], current_date + 30, '07:00', comptes[i], comptes[i], 1000);
    insert into public.parcours (club_id, nom, nb_trous) values (clubs_a[i], 'Test cloisonnement', 9) returning id into parc;
    insert into public.competitions (id, club_id, parcours_id, nom, jour, date_limite_inscription, statut, cree_par)
      values (comps[i], clubs_a[i], parc, 'Test', current_date + 30, current_date + 20, 'tirage_publie', comptes[i]);
    insert into public.inscriptions_competition (id, competition_id, club_id, joueur_id, heure_depart)
      values (inscr[i], comps[i], clubs_a[i], comptes[i], '08:00');
    insert into public.scores_competition (inscription_id, club_id, trou, coups, saisi_par)
      values (inscr[i], clubs_a[i], 1, 4, comptes[i]);
    insert into public.demandes_adhesion (id, club_id, joueur_id) values (demandes[i], clubs_a[i], comptes[i]);
    insert into public.tarifs_jeu (club_id, saison, rubrique, libelle, montant) values (clubs_a[i], 2099, 'green_fee', 'Test', 1000);
    insert into public.demandes_paiement (id, club_id, joueur_id, objet, cotisation_id, montant)
      values (paies[i], clubs_a[i], comptes[i], 'cotisation', cotis[i], 1000);
  end loop;

  for i in 1..2 loop
    moi := comptes[i];
    mon_club := clubs_a[i];
    autre_club := clubs_a[3 - i];
    autre_compte := comptes[3 - i];

    perform set_config('request.jwt.claims', json_build_object('sub', moi, 'role', 'authenticated')::text, true);
    set local role authenticated;

    -- Témoins : sans eux, un « 0 » pourrait venir d'un test cassé plutôt que du cloisonnement.
    select count(*) into n from public.adhesions where club_id = mon_club and joueur_id = moi;
    if n <> 1 then echecs := echecs + 1; rapport := rapport || format(' [compte %s ne voit pas ses adhésions]', i); end if;
    select count(*) into n from public.journal_audit where club_id = mon_club and auteur_id = moi;
    if n <> 1 then echecs := echecs + 1; rapport := rapport || format(' [compte %s ne voit pas son journal]', i); end if;

    select count(*) into n from public.paiements_cotisation where cotisation_id = cotis[i];
    if n <> 1 then echecs := echecs + 1; rapport := rapport || format(' [compte %s ne voit pas ses paiements]', i); end if;

    select count(*) into n from public.adhesions where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit %s adhésions de l''autre club]', i, n); end if;
    select count(*) into n from public.joueurs where id = autre_compte;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit le joueur de l''autre club]', i); end if;
    select count(*) into n from public.roles where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les rôles de l''autre club]', i); end if;
    select count(*) into n from public.journal_audit where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit le journal de l''autre club]', i); end if;

    update public.clubs set intervalle_departs_min = 15 where id = autre_club;
    get diagnostics n = row_count;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s modifie l''autre club]', i); end if;
    update public.adhesions set statut = 'suspendu' where club_id = autre_club;
    get diagnostics n = row_count;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s suspend un membre de l''autre club]', i); end if;

    begin
      insert into public.adhesions (joueur_id, club_id) values (moi, autre_club);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s s''inscrit dans l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      insert into public.roles values (moi, autre_club, 'admin');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s se donne un rôle dans l''autre club]', i);
    exception when insufficient_privilege then null;
    end;

    begin
      perform public.attribuer_role(autre_club, 'test-nkoabe@exemple.invalid', 'starter');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s attribue un rôle dans l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.retirer_role(autre_club, autre_compte, 'accueil');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s retire un rôle dans l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.lister_equipe(autre_club);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s lit l''équipe de l''autre club]', i);
    exception when insufficient_privilege then null;
    end;

    select count(*) into n from public.cotisations where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les cotisations de l''autre club]', i); end if;
    select count(*) into n from public.paiements_cotisation where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les paiements de l''autre club]', i); end if;
    select count(*) into n from public.formules_cotisation where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les formules de l''autre club]', i); end if;
    begin
      insert into public.paiements_cotisation (cotisation_id, club_id, montant, mode, saisi_par)
        values (cotis[3 - i], autre_club, 1000, 'especes', moi);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s encaisse pour l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.annuler_paiement_cotisation(paiements[3 - i], 'test');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s annule un paiement de l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.creer_membre(autre_club, 'Intrus', 'Test', null, null, null, 'membre', null, null);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s ajoute un membre à l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    select count(*) into n from public.feuille_departs(mon_club, current_date + 30);
    if n <> 1 then echecs := echecs + 1; rapport := rapport || format(' [compte %s ne voit pas sa feuille de départs]', i); end if;
    select count(*) into n from public.reservations_depart where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les départs de l''autre club]', i); end if;
    begin
      perform public.feuille_departs(autre_club, current_date + 30);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s lit la feuille de l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.reserver_depart(autre_club, current_date + 1, '08:00', '{}');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s réserve dans l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.ajouter_au_depart(autre_club, current_date + 1, '08:00', null, 'Intrus');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s remplit la feuille de l''autre club]', i);
    exception when insufficient_privilege then null;
    end;

    -- Compétitions : témoin, puis rien de l'autre club.
    select count(*) into n from public.scores_competition where inscription_id = inscr[i];
    if n <> 1 then echecs := echecs + 1; rapport := rapport || format(' [compte %s ne voit pas ses scores]', i); end if;
    select count(*) into n from public.competitions where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les compétitions de l''autre club]', i); end if;
    select count(*) into n from public.inscriptions_competition where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les inscrits de l''autre club]', i); end if;
    select count(*) into n from public.scores_competition where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les scores de l''autre club]', i); end if;
    update public.competitions set nom = 'Piratée' where id = comps[3 - i];
    get diagnostics n = row_count;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s modifie une compétition de l''autre club]', i); end if;
    begin
      perform public.inscrits_competition(comps[3 - i]);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s lit les inscrits de l''autre club]', i);
    exception when no_data_found then null;
    end;
    begin
      perform public.inscrire_competition(comps[3 - i], null);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s s''inscrit dans l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.saisir_score(inscr[3 - i], 2, 5);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s saisit un score dans l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.tirer_departs(comps[3 - i], 'index');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s fait le tirage de l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.valider_carte(inscr[3 - i], false, 'intrus');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s touche une carte de l''autre club]', i);
    exception when insufficient_privilege then null;
    end;

    -- Demandes d'adhésion : témoin, puis rien de l'autre club.
    select count(*) into n from public.demandes_du_club(mon_club) d where d.id = demandes[i];
    if n <> 1 then echecs := echecs + 1; rapport := rapport || format(' [compte %s ne voit pas les demandes de son club]', i); end if;
    select count(*) into n from public.demandes_adhesion where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les demandes de l''autre club]', i); end if;
    begin
      perform public.demandes_du_club(autre_club);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s liste les demandes de l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.accepter_demande_adhesion(demandes[3 - i], 'membre', null, null);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s accepte une demande de l''autre club]', i);
    exception when insufficient_privilege then null;
    end;

    -- Tarifs de jeu : lisibles par tous, modifiables seulement dans son club.
    update public.tarifs_jeu set montant = 2000 where club_id = mon_club and saison = 2099;
    get diagnostics n = row_count;
    if n <> 1 then echecs := echecs + 1; rapport := rapport || format(' [compte %s ne modifie pas les tarifs de jeu de son club]', i); end if;
    update public.tarifs_jeu set montant = 1 where club_id = autre_club;
    get diagnostics n = row_count;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s modifie les tarifs de jeu de l''autre club]', i); end if;
    begin
      insert into public.tarifs_jeu (club_id, saison, rubrique, libelle, montant) values (autre_club, 2098, 'caddie', 'Intrus', 1);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s ajoute un tarif de jeu à l''autre club]', i);
    exception when insufficient_privilege then null;
    end;

    -- Paiement en ligne : témoin, puis rien de l'autre club, et aucune écriture directe.
    select count(*) into n from public.demandes_paiement where id = paies[i];
    if n <> 1 then echecs := echecs + 1; rapport := rapport || format(' [compte %s ne voit pas sa demande de paiement]', i); end if;
    select count(*) into n from public.demandes_paiement where club_id = autre_club;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s voit les demandes de paiement de l''autre club]', i); end if;
    update public.demandes_paiement set statut = 'confirmee' where id = any (paies);
    get diagnostics n = row_count;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s confirme un paiement en ligne]', i); end if;
    update public.paiement_en_ligne set actif = true;
    get diagnostics n = row_count;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s ouvre le paiement en ligne]', i); end if;
    begin
      perform public.demander_paiement_cotisation(cotis[3 - i], 1000);
      echecs := echecs + 1; rapport := rapport || format(' [compte %s paie une cotisation de l''autre club]', i);
    exception when no_data_found then null;
    end;

    -- Green fees et jours fériés : rien dans l'autre club.
    begin
      perform public.noter_green_fee(resas[3 - i], 'paye');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s encaisse un green fee de l''autre club]', i);
    exception when insufficient_privilege then null;
    end;
    begin
      insert into public.jours_feries values (autre_club, '2099-01-01', 'Intrus');
      echecs := echecs + 1; rapport := rapport || format(' [compte %s ajoute un jour férié à l''autre club]', i);
    exception when insufficient_privilege then null;
    end;

    -- Un paiement ne se supprime ni ne se modifie, même dans son propre club.
    delete from public.paiements_cotisation where id = paiements[i];
    get diagnostics n = row_count;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s supprime un paiement]', i); end if;
    update public.paiements_cotisation set montant = 1 where id = paiements[i];
    get diagnostics n = row_count;
    if n <> 0 then echecs := echecs + 1; rapport := rapport || format(' [compte %s modifie un paiement]', i); end if;

    reset role;
  end loop;

  if echecs = 0 then
    raise exception 'CLOISONNEMENT OK : 2 comptes x 48 contrôles, aucune fuite entre les clubs. Base inchangée.';
  else
    raise exception 'CLOISONNEMENT EN ÉCHEC (% problème(s)) :%', echecs, rapport;
  end if;
end;
$$;
