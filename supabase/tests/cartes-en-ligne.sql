-- Carte en ligne des équipes : connexion, droits, saisie, fermeture. Ne laisse rien en base (fin par une exception).
-- Demande une compétition ouverte à la saisie avec deux inscrits par leur nom, et aucun accès déjà créé.
do $$
declare
  c public.competitions; un uuid; deux uuid; admin uuid; r jsonb; n int;
  saisie text;
begin
  select x.* into c from public.competitions x where x.statut = 'tirage_publie' and not exists (select 1 from public.acces_cartes where competition_id = x.id) limit 1;
  select id into un from public.inscriptions_competition where competition_id = c.id and nom_libre is not null order by nom_libre limit 1;
  select id into deux from public.inscriptions_competition where competition_id = c.id and nom_libre is not null and id <> un order by nom_libre limit 1;
  if deux is null then raise exception 'Il faut une compétition ouverte avec deux équipes'; end if;
  select j.compte_id into admin from public.roles o join public.joueurs j on j.id = o.joueur_id where o.club_id = c.club_id and o.role = 'admin' and j.compte_id is not null limit 1;
  update public.inscriptions_competition set identifiant_carte = null where competition_id = c.id;
  update public.inscriptions_competition set identifiant_carte = 'essai1' where id = un;
  update public.inscriptions_competition set identifiant_carte = 'essai2' where id = deux;
  insert into public.acces_cartes (competition_id, club_id, adresse, mot_de_passe)
  values (c.id, c.club_id, 'essai-sql', extensions.crypt('secret', extensions.gen_salt('bf')));
  delete from public.scores_competition where inscription_id in (un, deux);

  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  if (public.infos_carte_en_ligne('essai-sql') ->> 'ouvert')::boolean is not true then raise exception 'ÉCHEC : accès fermé'; end if;
  foreach saisie in array array['essai1', 'Éssai 1', ' ESSAI1 '] loop
    r := public.lire_carte_en_ligne('essai-sql', saisie, 'secret');
  end loop;
  begin perform public.lire_carte_en_ligne('essai-sql', 'essai1', 'faux'); raise exception 'ÉCHEC : faux mot de passe accepté' using errcode = 'XX001';
  exception when insufficient_privilege then null; end;
  begin perform public.lire_carte_en_ligne('essai-sql', 'inconnu', 'secret'); raise exception 'ÉCHEC : équipe inconnue acceptée' using errcode = 'XX001';
  exception when insufficient_privilege then null; end;
  begin perform public.verifier_acces_carte('essai-sql', 'essai1', 'secret'); raise exception 'ÉCHEC : contrôle interne appelable' using errcode = 'XX001';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.acces_cartes; raise exception 'ÉCHEC : table lisible sans compte' using errcode = 'XX001';
  exception when insufficient_privilege then null; end;
  begin perform public.basculer_cartes_en_ligne(c.id, false); raise exception 'ÉCHEC : fermeture sans compte' using errcode = 'XX001';
  exception when insufficient_privilege then null; end;
  perform public.noter_carte_en_ligne('essai-sql', 'essai1', 'secret', 1, 4);
  perform public.noter_carte_en_ligne('essai-sql', 'essai1', 'secret', 1, 5);
  begin perform public.noter_carte_en_ligne('essai-sql', 'essai1', 'secret', 19, 4); raise exception 'ÉCHEC : trou inexistant' using errcode = 'XX001';
  exception when invalid_parameter_value then null; end;
  begin perform public.noter_carte_en_ligne('essai-sql', 'essai1', 'secret', 1, 21); raise exception 'ÉCHEC : 21 coups' using errcode = 'XX001';
  exception when invalid_parameter_value then null; end;
  reset role;
  select count(*) into n from public.scores_competition where inscription_id = un and coups = 5;
  if n <> 1 or exists (select 1 from public.scores_competition where inscription_id = deux) then raise exception 'ÉCHEC : score mal rangé'; end if;

  update public.inscriptions_competition set statut_carte = 'validee' where id = un;
  begin perform public.noter_carte_en_ligne('essai-sql', 'essai1', 'secret', 1, 3); raise exception 'ÉCHEC : carte validée modifiée' using errcode = 'XX001';
  exception when invalid_parameter_value then null; end;

  perform set_config('request.jwt.claims', json_build_object('sub', admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform mot_de_passe from public.acces_cartes; raise exception 'ÉCHEC : empreinte lisible' using errcode = 'XX001';
  exception when insufficient_privilege then null; end;
  perform public.basculer_cartes_en_ligne(c.id, false);
  reset role;
  select count(*) into n from public.journal_audit where table_cible = 'acces_cartes' and ligne_id = c.id::text;
  if n <> 1 then raise exception 'ÉCHEC : fermeture non tracée'; end if;
  begin perform public.noter_carte_en_ligne('essai-sql', 'essai2', 'secret', 1, 3); raise exception 'ÉCHEC : saisie après fermeture' using errcode = 'XX001';
  exception when invalid_parameter_value then null; end;
  raise exception 'CARTES EN LIGNE OK : connexion, droits, saisie, carte validée, fermeture tracée. Base inchangée.';
end;
$$;
