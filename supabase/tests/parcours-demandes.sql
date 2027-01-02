-- Parcours des demandes d'adhésion : demander, accepter, relier à une fiche existante, refuser, retirer, et les refus attendus.
-- À exécuter dans l'éditeur SQL de Supabase. Tout est annulé à la fin : le résultat s'affiche comme une
-- « erreur » qui commence par DEMANDES, et la base n'est pas modifiée.

do $$
declare
  ya uuid;
  nk uuid;
  accueil uuid := gen_random_uuid();
  starter uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  fiche uuid := gen_random_uuid();
  fiche_role uuid := gen_random_uuid();
  dem uuid;
  dem_b uuid;
  n int;
  etape text := 'préparation';
begin
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  select id into nk from public.clubs where nom = 'Nkoabe Golf Club';
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, email_confirmed_at, created_at, updated_at)
  select u.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u.nom || '@exemple.invalid',
    jsonb_build_object('prenom', 'Test', 'nom', u.nom), now(), now(), now()
  from (values (accueil, 'demaccueil'), (starter, 'demstarter'), (a, 'demande-a'), (b, 'demande-b')) as u(id, nom);
  insert into public.roles values (accueil, ya, 'accueil'), (starter, ya, 'starter');
  insert into public.joueurs (id, prenom, nom, telephone) values (fiche, 'Test', 'Ancienne', '600'), (fiche_role, 'Test', 'Équipe', null);
  insert into public.adhesions (joueur_id, club_id, categorie, index_courant) values (fiche, ya, 'corporate', 12.3), (fiche_role, ya, 'membre', null);
  insert into public.roles values (fiche_role, ya, 'comite');

  etape := 'le joueur demande';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  dem := public.demander_adhesion(ya, ' Bonjour ');
  begin perform public.demander_adhesion(ya, null); raise exception 'double demande admise';
  exception when unique_violation then null; end;
  begin perform public.accepter_demande_adhesion(dem, 'membre', null, null); raise exception 'le joueur s''accepte lui-même';
  exception when insufficient_privilege then null; end;
  begin insert into public.demandes_adhesion (club_id, joueur_id, statut) values (nk, a, 'acceptee'); raise exception 'écriture directe admise';
  exception when insufficient_privilege then null; end;
  update public.demandes_adhesion set statut = 'acceptee' where id = dem;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'modification directe admise'; end if;
  begin perform public.prendre_demande(dem); raise exception 'fonction interne ouverte';
  exception when insufficient_privilege then null; end;

  etape := 'le joueur retire puis redemande';
  perform public.retirer_demande_adhesion(dem);
  dem := public.demander_adhesion(ya, 'Bonjour');

  etape := 'l''autre joueur demande aux deux clubs';
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.demandes_adhesion;
  if n <> 0 then raise exception 'un joueur voit la demande d''un autre'; end if;
  begin perform public.retirer_demande_adhesion(dem); raise exception 'retrait de la demande d''un autre';
  exception when no_data_found then null; end;
  dem_b := public.demander_adhesion(ya, null);
  perform public.demander_adhesion(nk, null);

  etape := 'le starter ne traite pas les demandes';
  perform set_config('request.jwt.claims', json_build_object('sub', starter, 'role', 'authenticated')::text, true);
  begin perform public.demandes_du_club(ya); raise exception 'le starter liste les demandes';
  exception when insufficient_privilege then null; end;
  begin perform public.refuser_demande_adhesion(dem, 'non'); raise exception 'le starter refuse';
  exception when insufficient_privilege then null; end;

  etape := 'l''accueil refuse avec un motif';
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  select count(*) into n from public.demandes_du_club(ya) d where d.statut = 'en_attente' and d.id in (dem, dem_b) and d.email is not null;
  if n <> 2 then raise exception 'l''accueil voit % demandes au lieu de 2', n; end if;
  begin perform public.refuser_demande_adhesion(dem, ' '); raise exception 'refus sans motif admis';
  exception when invalid_parameter_value then null; end;
  perform public.refuser_demande_adhesion(dem, 'Dossier incomplet');
  begin perform public.accepter_demande_adhesion(dem, 'membre', null, null); raise exception 'demande traitée deux fois';
  exception when no_data_found then null; end;

  etape := 'l''accueil relie à une fiche existante';
  begin perform public.rattacher_demande_adhesion(dem_b, fiche_role); raise exception 'rôle du personnel récupéré';
  exception when insufficient_privilege then null; end;
  begin perform public.rattacher_demande_adhesion(dem_b, a); raise exception 'fiche hors du club admise';
  exception when invalid_parameter_value then null; end;
  if public.rattacher_demande_adhesion(dem_b, fiche) <> fiche then raise exception 'mauvaise fiche'; end if;
  reset role;
  select count(*) into n from public.joueurs j join public.adhesions x on x.joueur_id = j.id
    where j.id = fiche and j.compte_id = b and j.email = 'demande-b@exemple.invalid' and j.telephone = '600'
      and x.categorie = 'corporate' and x.index_courant = 12.3;
  if n <> 1 then raise exception 'fiche mal reliée'; end if;
  if exists (select 1 from public.joueurs where id = b) then raise exception 'doublon conservé'; end if;
  select count(*) into n from public.demandes_adhesion where joueur_id = fiche
    and ((club_id = ya and statut = 'acceptee') or (club_id = nk and statut = 'en_attente'));
  if n <> 2 then raise exception 'demandes mal reprises'; end if;
  select count(*) into n from public.journal_audit where auteur_id = accueil and club_id = ya;
  if n <> 2 then raise exception 'journal : % lignes au lieu de 2', n; end if;

  etape := 'nouvelle demande après refus, puis acceptation';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  dem := public.demander_adhesion(ya, null);
  perform set_config('request.jwt.claims', json_build_object('sub', accueil, 'role', 'authenticated')::text, true);
  if public.accepter_demande_adhesion(dem, 'junior', 'Test', null) <> a then raise exception 'mauvaise fiche acceptée'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.adhesions where joueur_id = a and club_id = ya and categorie = 'junior' and statut = 'actif';
  if n <> 1 then raise exception 'adhésion absente'; end if;
  select count(*) into n from public.demandes_adhesion where id = dem and statut = 'acceptee' and traitee_par = accueil;
  if n <> 1 then raise exception 'demande non close'; end if;
  begin perform public.demander_adhesion(ya, null); raise exception 'un membre redemande';
  exception when unique_violation then null; end;
  reset role;

  raise exception 'DEMANDES OK : parcours complet et refus attendus vérifiés. Base inchangée.';
exception when others then
  if sqlerrm like 'DEMANDES OK%' then raise; end if;
  raise exception 'DEMANDES EN ÉCHEC à l''étape « % » : %', etape, sqlerrm;
end;
$$;
