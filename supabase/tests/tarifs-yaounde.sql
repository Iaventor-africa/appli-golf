-- Tarifs 2026 et 2027 de Yaoundé Golf & Country Club : document « Tarifications 2026 » signé pour le comité,
-- transmis par Ol le 29 déc. 2026. Remplace les tarifs provisoires du 23 déc. 2026.
-- Rejouable : les montants existants sont mis à jour, les formules manquantes ajoutées.
-- Les libellés déjà choisis sur les fiches des membres ne changent pas.
-- Ol a confirmé le 29 déc. 2026 : mêmes prix en 2027, tarif senior supprimé.
-- Green fees, practice et caddies : tarifs-jeu-yaounde.sql. Les autres rubriques sont dans docs/regles-metier.md.
begin;

update public.formules_cotisation f set libelle = 'Couple ou famille (gratuit pour les 16 ans et moins)'
from public.clubs c
where c.id = f.club_id and c.nom = 'Yaoundé Golf & Country Club' and f.saison in (2026, 2027)
  and f.nature = 'droit_entree' and f.libelle = 'Famille (gratuit pour les 16 ans et moins)';

delete from public.formules_cotisation f using public.clubs c
where c.id = f.club_id and c.nom = 'Yaoundé Golf & Country Club' and f.saison in (2026, 2027)
  and f.libelle in ('Senior national (65 ans et plus) · seul', 'Senior national (65 ans et plus) · couple');

with ya as (select id from public.clubs where nom = 'Yaoundé Golf & Country Club'),
formules (nature, libelle, montant, ordre) as (values
  ('cotisation', 'National · seul', 550000, 1),
  ('cotisation', 'National · couple', 750000, 2),
  ('cotisation', 'National · famille', 900000, 3),
  ('cotisation', 'Autre nationalité · seul', 650000, 4),
  ('cotisation', 'Autre nationalité · couple', 1000000, 5),
  ('cotisation', 'Autre nationalité · famille', 1050000, 6),
  ('cotisation', 'Junior · 16 ans et moins', 250000, 9),
  ('cotisation', 'Junior · 17 à 21 ans', 330000, 10),
  ('cotisation', 'Débutant · national', 450000, 11),
  ('cotisation', 'Débutant · autre nationalité', 580000, 12),
  ('cotisation', 'Débutant · junior 16 ans et moins', 250000, 13),
  ('cotisation', 'Débutant · junior 17 à 21 ans', 330000, 14),
  ('droit_entree', 'Individuel', 150000, 1),
  ('droit_entree', 'Couple ou famille (gratuit pour les 16 ans et moins)', 200000, 2)
)
insert into public.formules_cotisation (club_id, saison, nature, libelle, montant, ordre)
select ya.id, s.saison, f.nature::public.nature_somme_due, f.libelle, f.montant, f.ordre
from ya, formules f, (values (2026), (2027)) s (saison)
on conflict (club_id, saison, nature, libelle) do update set montant = excluded.montant, ordre = excluded.ordre;

commit;

select f.saison, f.nature, f.libelle, f.montant
from public.formules_cotisation f join public.clubs c on c.id = f.club_id
where c.nom = 'Yaoundé Golf & Country Club' order by f.saison, f.nature, f.ordre;
