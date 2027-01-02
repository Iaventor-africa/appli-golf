-- Scramble à 2 : équipes, handicap, tirage 2 contre 2, carte d'équipe. À exécuter dans l'éditeur SQL.
-- Crée ses propres comptes fictifs ; tout est annulé à la fin. Le résultat s'affiche comme une « erreur »
-- qui commence par SCRAMBLE.
do $$
declare
  ya uuid; parc uuid; comp uuid;
  j uuid[]; -- 1 à 6 : joueurs ; 7 : secrétariat sportif
  e1 uuid; e2 uuid; e3 uuid;
  n int; h time; t int;
  jour_c date := (now() at time zone 'Africa/Douala')::date + 10;
  etat public.statut_carte;
begin
  if public.calculer_handicap_equipe(10, 20, 35, 15) <> 7 -- 3,5 + 3 = 6,5
    or public.calculer_handicap_equipe(20, 10, 35, 15) <> 7
    or public.calculer_handicap_equipe(12.4, 18.2, 35, 15) <> 7 -- 4,34 + 2,73 = 7,07
    or public.calculer_handicap_equipe(null, 0, 35, 15) <> 8 then -- 0 + 8,1
    raise exception 'SCRAMBLE EN ÉCHEC : handicap d''équipe';
  end if;

  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  j := array(select gen_random_uuid() from generate_series(1, 7));
  for t in 1..7 loop
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
    values (j[t], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'scramble' || t || '@exemple.invalid',
      jsonb_build_object('prenom', 'Test', 'nom', 'Scramble' || t), now(), now(), now());
    insert into public.adhesions (joueur_id, club_id, index_courant) values (j[t], ya, t * 5);
  end loop;
  insert into public.roles values (j[7], ya, 'sportif');
  update public.clubs set intervalle_departs_min = 10 where id = ya;
  insert into public.parcours (club_id, nom, nb_trous) values (ya, 'Test scramble', 18) returning id into parc;
  insert into public.trous (parcours_id, numero, par, ordre_difficulte) select parc, g, 4, g from generate_series(1, 18) g;

  perform set_config('request.jwt.claims', json_build_object('sub', j[7], 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.competitions (club_id, parcours_id, nom, jour, formule, date_limite_inscription, heure_premier_depart, cree_par, statut)
  values (ya, parc, 'Test scramble', jour_c, 'scramble_2', jour_c - 2, '08:00', j[7], 'inscriptions') returning id into comp;

  -- Joueur 1 s'inscrit seul, joueur 2 le rejoint (index 5 et 10 : 1,75 + 1,5 = 3,25 → 3).
  perform set_config('request.jwt.claims', json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
  e1 := public.inscrire_competition(comp);
  begin perform public.rejoindre_equipe(e1); raise exception 'SCRAMBLE EN ÉCHEC : équipe avec soi-même';
  exception when invalid_parameter_value then null; end;
  begin perform public.rejoindre_equipe(e1, j[2]); raise exception 'SCRAMBLE EN ÉCHEC : un joueur en place un autre';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', j[2], 'role', 'authenticated')::text, true);
  perform public.rejoindre_equipe(e1);
  select index_jeu into n from public.inscriptions_competition where id = e1;
  if n <> 3 then raise exception 'SCRAMBLE EN ÉCHEC : handicap 3 attendu, %', n; end if;
  begin perform public.inscrire_competition(comp); raise exception 'SCRAMBLE EN ÉCHEC : partenaire inscrit deux fois';
  exception when unique_violation then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', j[3], 'role', 'authenticated')::text, true);
  begin perform public.rejoindre_equipe(e1); raise exception 'SCRAMBLE EN ÉCHEC : équipe de trois';
  exception when unique_violation then null; end;
  begin perform public.quitter_equipe(e1); raise exception 'SCRAMBLE EN ÉCHEC : équipe défaite par un tiers';
  exception when insufficient_privilege then null; end;

  -- Le premier inscrit part : le second garde la place, puis le premier revient.
  perform set_config('request.jwt.claims', json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
  perform public.desinscrire_competition(e1);
  if not exists (select 1 from public.inscriptions_competition where id = e1 and joueur_id = j[2] and partenaire_id is null) then
    raise exception 'SCRAMBLE EN ÉCHEC : le partenaire a perdu sa place';
  end if;
  -- Inscrit seul de son côté, il rejoint l'équipe sans rester en double.
  perform public.inscrire_competition(comp);
  perform public.rejoindre_equipe(e1);
  select count(*) into n from public.inscriptions_competition where competition_id = comp;
  if n <> 1 then raise exception 'SCRAMBLE EN ÉCHEC : inscription en double'; end if;

  -- Le secrétariat inscrit une équipe entière ; un joueur seul bloque le tirage jusqu'à ce qu'il soit complété.
  perform set_config('request.jwt.claims', json_build_object('sub', j[7], 'role', 'authenticated')::text, true);
  e2 := public.inscrire_competition(comp, j[3], j[4]);
  e3 := public.inscrire_competition(comp, j[5]);
  begin perform public.tirer_departs(comp, 'index'); raise exception 'SCRAMBLE EN ÉCHEC : tirage avec un joueur seul';
  exception when invalid_parameter_value then null; end;
  perform public.rejoindre_equipe(e3, j[6]);
  n := public.tirer_departs(comp, 'index');
  if n <> 3 then raise exception 'SCRAMBLE EN ÉCHEC : 3 équipes attendues, %', n; end if;
  select count(*) into n from public.inscriptions_competition where competition_id = comp and heure_depart = '08:00' and id in (e1, e2);
  select heure_depart into h from public.inscriptions_competition where id = e3;
  if n <> 2 or h <> '08:10' then raise exception 'SCRAMBLE EN ÉCHEC : deux équipes par partie attendues'; end if;
  perform public.publier_tirage(comp);

  -- Le partenaire (joueur 1) saisit la carte ; son équipe ne peut pas la signer, l'autre équipe si.
  perform set_config('request.jwt.claims', json_build_object('sub', j[1], 'role', 'authenticated')::text, true);
  select count(*) into n from public.inscrits_competition(comp) where (inscription_id = e1 and est_moi) or (inscription_id = e2 and je_marque);
  if n <> 2 then raise exception 'SCRAMBLE EN ÉCHEC : partie mal affichée'; end if;
  for t in 1..18 loop perform public.saisir_score(e1, t, 4); end loop;
  begin perform public.signer_carte(e1); raise exception 'SCRAMBLE EN ÉCHEC : une équipe signe sa carte';
  exception when insufficient_privilege then null; end;
  begin perform public.saisir_score(e3, 1, 4); raise exception 'SCRAMBLE EN ÉCHEC : carte d''une autre partie';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', j[4], 'role', 'authenticated')::text, true);
  perform public.signer_carte(e1);

  -- Équipe partie seule : le secrétariat contresigne, mais pas à la place d'une équipe adverse présente.
  perform set_config('request.jwt.claims', json_build_object('sub', j[7], 'role', 'authenticated')::text, true);
  perform public.valider_carte(e1, true, null);
  for t in 1..18 loop perform public.saisir_score(e2, t, 5); perform public.saisir_score(e3, t, 5); end loop;
  begin perform public.signer_carte(e2); raise exception 'SCRAMBLE EN ÉCHEC : le secrétariat signe à la place de l''autre équipe';
  exception when insufficient_privilege then null; end;
  perform public.signer_carte(e3);
  perform public.valider_carte(e3, true, null);
  select statut_carte into etat from public.inscriptions_competition where id = e3;
  if etat <> 'validee' then raise exception 'SCRAMBLE EN ÉCHEC : équipe seule non validée'; end if;
  reset role;

  raise exception 'SCRAMBLE OK : équipes, handicap, tirage 2 contre 2, carte et contresignature. Base inchangée.';
end;
$$;
