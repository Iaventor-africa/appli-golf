-- Parcours « Cross » de Yaoundé (5 trous, par 26) et compétition Dagobert du 2 janvier 2027.
-- Source : carte de score transmise par Ol le 2 janv. 2027. Demande la migration 0019. Peut être relancé sans doublon.
-- La carte ne donne pas la difficulté : trous classés du plus long au plus court, sans effet car on joue sans index (0 %).
do $$
declare
  ya uuid;
  parc uuid;
  createur uuid;
begin
  select id into ya from public.clubs where nom = 'Yaoundé Golf & Country Club';
  insert into public.parcours (club_id, nom, nb_trous) values (ya, 'Cross', 5) on conflict (club_id, nom) do nothing;
  select id into parc from public.parcours where club_id = ya and nom = 'Cross';
  insert into public.trous (parcours_id, numero, par, ordre_difficulte)
  values (parc, 1, 4, 5), (parc, 2, 5, 3), (parc, 3, 6, 1), (parc, 4, 5, 4), (parc, 5, 6, 2)
  on conflict do nothing;
  select r.joueur_id into createur from public.roles r join public.joueurs j on j.id = r.joueur_id
    where r.club_id = ya and r.role = 'admin' and coalesce(j.email, '') not like '%@appligolf.test' limit 1;
  if createur is null then raise exception 'Aucun administrateur du club trouvé'; end if;
  if not exists (select 1 from public.competitions where club_id = ya and nom = 'La Dagobert fait son cross' and jour = '2027-01-02') then
    insert into public.competitions (club_id, parcours_id, nom, jour, formule, pourcentage_index, date_limite_inscription,
                                     droit_jeu, heure_premier_depart, taille_parties, statut, cree_par)
    values (ya, parc, 'La Dagobert fait son cross', '2027-01-02', 'stroke_net', 0, '2027-01-02', 0, '15:00', 4, 'inscriptions', createur);
  end if;
end;
$$;
