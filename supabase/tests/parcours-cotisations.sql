-- Parcours complet des cotisations, joué avec les comptes de test de Yaoundé (adminyde, accueilyde).
-- À exécuter dans l'éditeur SQL de Supabase. Tout est annulé à la fin : le résultat s'affiche
-- comme une « erreur » qui commence par PARCOURS, et la base n'est pas modifiée.
do $$
declare
  ya uuid;
  admin_id uuid;
  accueil_id uuid;
  titulaire uuid;
  conjoint uuid;
  cotis uuid;
  paiement bigint;
  n int;
  total int;
begin
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  select id into admin_id from auth.users where email = 'adminyde@appligolf.test';
  select id into accueil_id from auth.users where email = 'accueilyde@appligolf.test';
  if admin_id is null or accueil_id is null then raise exception 'PARCOURS : comptes de test introuvables'; end if;

  -- L'accueil ajoute un couple : le titulaire, puis le conjoint rattaché.
  perform set_config('request.jwt.claims', json_build_object('sub', accueil_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  titulaire := public.creer_membre(ya, 'Paul', 'Test Parcours', '+237 600 000 999', null, null, 'membre', 'National · couple', null);
  conjoint := public.creer_membre(ya, 'Marie', 'Test Parcours', null, null, null, 'membre', 'National · couple', titulaire);

  -- Cotisation et droit d'entrée, aux tarifs saisis (comme le font les écrans).
  insert into public.cotisations (club_id, joueur_id, saison, nature, libelle, montant_du)
  select ya, titulaire, 2026, 'cotisation', libelle, montant from public.formules_cotisation
  where club_id = ya and saison = 2026 and nature = 'cotisation' and libelle = 'National · couple'
  returning id into cotis;
  if cotis is null then raise exception 'PARCOURS : tarif National · couple 2026 introuvable'; end if;
  insert into public.cotisations (club_id, joueur_id, saison, nature, libelle, montant_du)
  select ya, titulaire, 2026, 'droit_entree', libelle, montant from public.formules_cotisation
  where club_id = ya and saison = 2026 and nature = 'droit_entree' and libelle like 'Famille%';

  -- Paiement partiel, puis annulation avec motif.
  insert into public.paiements_cotisation (cotisation_id, club_id, montant, mode, saisi_par)
  values (cotis, ya, 300000, 'mobile_money', public.mon_joueur_id()) returning id into paiement;
  perform public.annuler_paiement_cotisation(paiement, 'Erreur de montant');
  select sum(montant), count(*) into total, n from public.paiements_cotisation where cotisation_id = cotis;
  if total <> 0 or n <> 2 then raise exception 'PARCOURS : annulation incorrecte (total %, % lignes)', total, n; end if;

  -- Suspension avec motif, tracée.
  perform public.modifier_membre(ya, conjoint, 'Marie', 'Test Parcours', null, null, null, 'membre', 'suspendu',
    'Test de suspension', 'National · couple', titulaire);

  -- L'accueil ne modifie pas les tarifs.
  update public.formules_cotisation set montant = 1 where club_id = ya;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'PARCOURS : l''accueil a modifié des tarifs'; end if;
  reset role;

  -- L'administrateur lit le journal (l'accueil n'y a pas accès) et modifie les tarifs.
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.journal_audit where table_cible = 'paiements_cotisation' and ligne_id = paiement::text;
  if n <> 1 then raise exception 'PARCOURS : annulation absente du journal'; end if;
  select count(*) into n from public.journal_audit where table_cible = 'adhesions' and motif = 'Test de suspension';
  if n <> 1 then raise exception 'PARCOURS : suspension absente du journal'; end if;
  update public.formules_cotisation set montant = montant where club_id = ya and saison = 2026;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'PARCOURS : l''administrateur ne peut pas modifier les tarifs'; end if;
  reset role;

  raise exception 'PARCOURS OK : ajout d''un couple, cotisation, droit d''entrée, paiement, annulation, suspension et droits sur les tarifs. Base inchangée.';
end;
$$;
