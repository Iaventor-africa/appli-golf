-- Tarifs de Yaoundé Golf & Country Club donnés par Ol le 23 déc. 2026, repris de la page du club.
-- PROVISOIRES : à confirmer avec le club. Saisis pour 2026 et 2027, modifiables dans Administration.
with ya as (select id from public.clubs where nom = 'Yaoundé Golf & Country Club'),
formules (nature, libelle, montant, ordre) as (values
  ('cotisation', 'National · seul', 420000, 1),
  ('cotisation', 'National · couple', 580000, 2),
  ('cotisation', 'National · famille', 680000, 3),
  ('cotisation', 'Autre nationalité · seul', 500000, 4),
  ('cotisation', 'Autre nationalité · couple', 750000, 5),
  ('cotisation', 'Autre nationalité · famille', 800000, 6),
  ('cotisation', 'Senior national (65 ans et plus) · seul', 360000, 7),
  ('cotisation', 'Senior national (65 ans et plus) · couple', 540000, 8),
  ('droit_entree', 'Individuel', 100000, 1),
  ('droit_entree', 'Famille (gratuit pour les 16 ans et moins)', 150000, 2)
)
insert into public.formules_cotisation (club_id, saison, nature, libelle, montant, ordre)
select ya.id, s.saison, f.nature::public.nature_somme_due, f.libelle, f.montant, f.ordre
from ya, formules f, (values (2026), (2027)) s (saison)
on conflict (club_id, saison, nature, libelle) do nothing;
