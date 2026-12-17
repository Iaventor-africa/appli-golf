-- Les deux clubs de lancement. Parcours et trous : à saisir à partir des cartes de score réelles.
insert into public.clubs (nom, ville) values
  ('Nkoabe Golf Club', null),
  ('Yaoundé Golf & Country Club', 'Yaoundé')
on conflict (nom) do nothing;
