-- Parcours de TEST pour Yaoundé : pars et ordres de difficulté FICTIFS (par 72), en attendant la carte du club.
-- À remplacer par l'administrateur dans la page Parcours dès que la vraie carte est connue.
with ya as (select id from public.clubs where nom = 'Yaoundé Golf & Country Club'),
p as (
  insert into public.parcours (club_id, nom, nb_trous)
  select id, 'Parcours 18 trous (pars fictifs)', 18 from ya
  on conflict (club_id, nom) do update set nb_trous = excluded.nb_trous
  returning id
)
insert into public.trous (parcours_id, numero, par, ordre_difficulte)
select p.id, t.numero, t.par, t.ordre from p, (values
  (1, 4, 7), (2, 4, 11), (3, 3, 17), (4, 5, 1), (5, 4, 5), (6, 4, 13), (7, 3, 15), (8, 5, 3), (9, 4, 9),
  (10, 4, 8), (11, 4, 12), (12, 3, 18), (13, 5, 2), (14, 4, 6), (15, 4, 14), (16, 3, 16), (17, 5, 4), (18, 4, 10)
) as t (numero, par, ordre)
on conflict (parcours_id, numero) do update set par = excluded.par, ordre_difficulte = excluded.ordre_difficulte;
