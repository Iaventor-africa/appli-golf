-- Sécurité des comptes : à exécuter dans l'éditeur SQL. Tout est annulé à la fin ;
-- le résultat s'affiche comme une « erreur » qui commence par COMPTES.
do $$
declare
  ya uuid;
  chef uuid := gen_random_uuid(); accueil uuid := gen_random_uuid(); second uuid := gen_random_uuid();
  membre uuid := gen_random_uuid(); couple uuid := gen_random_uuid(); equipe uuid := gen_random_uuid();
  fiche uuid; fiche_equipe uuid;
  n int;
  echecs text := '';
begin
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.nom || '@exemple.invalid',
    jsonb_build_object('prenom', 'Test', 'nom', u.nom), now(), now(), now()
  from (values (chef, 'cptchef'), (accueil, 'cptaccueil'), (second, 'cptsecond')) as u(id, nom);
  insert into public.adhesions (joueur_id, club_id) values (chef, ya), (accueil, ya), (second, ya);
  insert into public.roles values (chef, ya, 'admin'), (accueil, ya, 'accueil');

  -- L'accueil n'écrit pas directement dans joueurs, mais modifie toujours un membre par la fonction.
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    update public.joueurs set compte_id = null where id = second;
    echecs := echecs || ' [l''accueil délie un compte]';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.joueurs (prenom, nom) values ('Écriture', 'Directe');
    echecs := echecs || ' [création directe]';
  exception when insufficient_privilege then null; end;
  fiche := public.creer_membre(ya, 'Vrai', 'Membre', null, 'cptmembre@exemple.invalid', null, 'membre', null, null);
  perform public.modifier_membre(ya, fiche, 'Vrai', 'Membre', '+237 600 000 000', 'cptmembre@exemple.invalid', null, 'membre', 'actif', '', null, null);
  reset role;

  -- Inscription avec l'e-mail d'un membre : rien n'est relié avant la confirmation, tout l'est après.
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (membre, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'CptMembre@exemple.invalid', '{"prenom":"X","nom":"Y"}', now(), now());
  if exists (select 1 from public.joueurs where compte_id = membre) then echecs := echecs || ' [relié sans confirmation]'; end if;
  update auth.users set email_confirmed_at = now() where id = membre;
  if not exists (select 1 from public.joueurs where compte_id = membre and id = fiche) then echecs := echecs || ' [non relié après confirmation]'; end if;
  update auth.users set email_confirmed_at = now() where id = membre;
  select count(*) into n from public.joueurs where compte_id = membre;
  if n <> 1 then echecs := echecs || ' [fiche en double]'; end if;

  -- E-mail partagé par deux fiches : une fiche neuve au nom saisi, aucune des deux n'est prise.
  insert into public.joueurs (prenom, nom, email) values ('Paul', 'Couple', 'cptcouple@exemple.invalid'), ('Marie', 'Couple', 'cptcouple@exemple.invalid');
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (couple, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cptcouple@exemple.invalid', '{"prenom":"Marie","nom":"Couple"}', now(), now());
  update auth.users set email_confirmed_at = now() where id = couple;
  if not exists (select 1 from public.joueurs where compte_id = couple and id = couple and prenom = 'Marie') then echecs := echecs || ' [e-mail partagé]'; end if;

  -- Une fiche qui porte un rôle n'est jamais reliée toute seule.
  insert into public.joueurs (prenom, nom, email) values ('Ancien', 'Admin', 'cptequipe@exemple.invalid') returning id into fiche_equipe;
  insert into public.roles values (fiche_equipe, ya, 'admin');
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  values (equipe, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cptequipe@exemple.invalid', '{}', now(), now(), now());
  if exists (select 1 from public.joueurs where id = fiche_equipe and compte_id is not null) then echecs := echecs || ' [rôle reçu par e-mail]'; end if;

  if echecs = '' then raise exception 'COMPTES OK. Base inchangée.'; else raise exception 'COMPTES EN ÉCHEC :%', echecs; end if;
end;
$$;
