-- 10 membres fictifs pour les essais (5 par club), sans compte de connexion.
-- Noms, téléphones et index inventés. Peut être relancé sans créer de doublons.
-- Pour les retirer : delete from public.joueurs where email like '%@fictif.invalid';

drop table if exists pg_temp.membres;
create temp table membres (id uuid, prenom text, nom text, telephone text, club text, categorie text, statut text, index_courant numeric);
insert into membres values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'Jean-Paul', 'Mbarga',  '+237 600 000 001', 'Nkoabe Golf Club', 'membre',    'actif',    12.4),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'Aïcha',     'Bello',   '+237 600 000 002', 'Nkoabe Golf Club', 'membre',    'actif',    24.8),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'Samuel',    'Ewondo',  '+237 600 000 003', 'Nkoabe Golf Club', 'junior',    'actif',    36.0),
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'Claire',    'Ngo Bassa','+237 600 000 004', 'Nkoabe Golf Club', 'corporate', 'actif',     8.1),
  ('a0000000-0000-4000-8000-000000000005'::uuid, 'Patrick',   'Fouda',   '+237 600 000 005', 'Nkoabe Golf Club', 'membre',    'suspendu', 18.6),
  ('a0000000-0000-4000-8000-000000000006'::uuid, 'Martine',   'Atangana','+237 600 000 006', 'Yaoundé Golf & Country Club', 'membre',    'actif', 15.2),
  ('a0000000-0000-4000-8000-000000000007'::uuid, 'Ibrahim',   'Moussa',  '+237 600 000 007', 'Yaoundé Golf & Country Club', 'membre',    'actif', 27.3),
  ('a0000000-0000-4000-8000-000000000008'::uuid, 'Sophie',    'Kamga',   '+237 600 000 008', 'Yaoundé Golf & Country Club', 'junior',    'actif', 44.0),
  ('a0000000-0000-4000-8000-000000000009'::uuid, 'Eric',      'Tchoua',  '+237 600 000 009', 'Yaoundé Golf & Country Club', 'corporate', 'actif',  5.9),
  ('a0000000-0000-4000-8000-000000000010'::uuid, 'Pauline',   'Essomba', '+237 600 000 010', 'Yaoundé Golf & Country Club', 'invite',    'actif', null);

insert into public.joueurs (id, prenom, nom, telephone, email)
select id, prenom, nom, telephone, 'membre' || right(id::text, 2) || '@fictif.invalid' from membres
on conflict (id) do nothing;

insert into public.adhesions (joueur_id, club_id, categorie, statut, index_courant)
select m.id, c.id, m.categorie::public.categorie_membre, m.statut::public.statut_adhesion, m.index_courant
from membres m join public.clubs c on c.nom = m.club
on conflict (joueur_id, club_id) do nothing;

drop table membres;
