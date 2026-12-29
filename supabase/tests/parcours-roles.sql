-- Attribution des rôles : à exécuter dans l'éditeur SQL. Tout est annulé à la fin ;
-- le résultat s'affiche comme une « erreur » qui commence par RÔLES.
do $$
declare
  ya uuid;
  chef uuid := gen_random_uuid();
  autre uuid := gen_random_uuid();
  n int;
  echecs text := '';
begin
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at) values
    (chef, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'chef@exemple.invalid', '{"prenom":"Chef","nom":"Test"}', now(), now(), now()),
    (autre, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'autre@exemple.invalid', '{"prenom":"Autre","nom":"Test"}', now(), now(), now());
  delete from public.roles where club_id = ya and role = 'admin';
  insert into public.roles values (chef, ya, 'admin');

  perform set_config('request.jwt.claims', json_build_object('sub', autre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.attribuer_role(ya, 'autre@exemple.invalid', 'admin');
    echecs := echecs || ' [un joueur se donne un rôle]';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', chef, 'role', 'authenticated')::text, true);
  begin
    insert into public.roles values (autre, ya, 'starter');
    echecs := echecs || ' [écriture directe sans journal]';
  exception when insufficient_privilege then null; end;
  if public.attribuer_role(ya, ' Autre@Exemple.invalid ', 'accueil') <> 'Autre Test' then echecs := echecs || ' [nom renvoyé]'; end if;
  begin
    perform public.attribuer_role(ya, 'autre@exemple.invalid', 'accueil');
    echecs := echecs || ' [rôle donné deux fois]';
  exception when unique_violation then null; end;
  begin
    perform public.attribuer_role(ya, 'inconnu@exemple.invalid', 'accueil');
    echecs := echecs || ' [compte inconnu accepté]';
  exception when no_data_found then null; end;
  begin
    perform public.retirer_role(ya, chef, 'admin');
    echecs := echecs || ' [retire son propre rôle d''administrateur]';
  exception when invalid_parameter_value then null; end;
  -- Une personne non adhérente du club apparaît dans la liste.
  select count(*) into n from public.lister_equipe(ya) e where e.joueur_id = autre and e.prenom = 'Autre';
  if n <> 1 then echecs := echecs || ' [équipe incomplète]'; end if;
  perform public.retirer_role(ya, autre, 'accueil');
  select count(*) into n from public.journal_audit where club_id = ya and table_cible = 'roles' and ligne_id = autre::text;
  if n <> 2 then echecs := echecs || ' [journal incomplet]'; end if;

  -- L'accueil ne gère pas l'équipe.
  reset role;
  insert into public.roles values (autre, ya, 'accueil');
  perform set_config('request.jwt.claims', json_build_object('sub', autre, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.lister_equipe(ya);
    echecs := echecs || ' [l''accueil gère l''équipe]';
  exception when insufficient_privilege then null; end;
  reset role;
  if echecs = '' then raise exception 'RÔLES OK. Base inchangée.'; else raise exception 'RÔLES EN ÉCHEC :%', echecs; end if;
end;
$$;
