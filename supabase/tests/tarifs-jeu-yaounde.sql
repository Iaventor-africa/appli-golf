-- Green fees, practice et caddies 2026 et 2027 de Yaoundé (document « Tarifications 2026 » transmis par Ol le 29 déc. 2026).
-- À passer après la migration 0015. Rejouable. Ol a choisi de n'afficher que ces trois rubriques.
insert into public.tarifs_jeu (club_id, saison, rubrique, libelle, montant, ordre, jours)
select c.id, s.saison, t.rubrique::public.rubrique_tarif, t.libelle, t.montant, t.ordre,
  case t.libelle when 'Semaine' then 'semaine'::public.jours_green_fee when 'Week-end et jour férié' then 'week_end' end
from public.clubs c, (values
  ('green_fee', 'Semaine', 25000, 1),
  ('green_fee', 'Week-end et jour férié', 30000, 2),
  ('green_fee', 'Carte de 10 green fees', 200000, 3),
  ('practice', 'Ticket (40 balles)', 2000, 4),
  ('practice', 'Carnet de 10 tickets (400 balles)', 15000, 5),
  ('caddie', 'Parcours 9 trous', 5000, 6),
  ('caddie', 'Parcours 18 trous', 10000, 7)
) t (rubrique, libelle, montant, ordre), (values (2026), (2027)) s (saison)
where c.nom = 'Yaoundé Golf & Country Club'
on conflict (club_id, saison, rubrique, libelle) do update set montant = excluded.montant, ordre = excluded.ordre, jours = excluded.jours;
