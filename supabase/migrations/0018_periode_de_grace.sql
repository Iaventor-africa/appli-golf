-- Période de grâce des cotisations (Ol, 29 déc. 2026) : l'appli démarre sur la saison 2027, et jusqu'à cette date
-- incluse un membre qui n'a pas réglé sa cotisation n'est pas en retard. Après, il est signalé « En retard ».
-- La date vaut pour la saison de son année. Vide = pas de période de grâce : le club ne signale aucun retard.
-- (0016 et 0017 sont prises par d'autres branches ; cette migration n'en dépend pas.)
alter table public.clubs add column fin_grace_cotisation date;
update public.clubs set fin_grace_cotisation = '2027-02-28' where nom = 'Yaoundé Golf & Country Club';
