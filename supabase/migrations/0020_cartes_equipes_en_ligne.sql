-- Carte en ligne des équipes : une adresse spéciale par compétition, un identifiant par équipe et un mot de passe
-- commun, sans compte. Demande d'Ol du 2 janv. 2027 pour le cross Dagobert.
-- L'accès est volontairement simple : il ne permet que de lire et remplir la carte de l'équipe, dans cette seule
-- compétition, tant que l'accès est ouvert et la compétition en cours de saisie.

create table public.acces_cartes (
  competition_id uuid primary key references public.competitions on delete cascade,
  club_id uuid not null references public.clubs on delete cascade,
  adresse text not null unique check (adresse ~ '^[a-z0-9-]{3,40}$'),
  mot_de_passe text not null, -- empreinte, jamais en clair
  plan text check (plan ~ '^/parcours/[a-z0-9-]+\.(jpg|png)$'),
  ouvert boolean not null default true
);
alter table public.acces_cartes enable row level security;
create policy acces_cartes_lecture on public.acces_cartes for select to authenticated
  using (public.a_role(club_id, '{sportif,admin}'));
-- L'empreinte du mot de passe ne se lit pas, et rien ne s'écrit directement.
revoke all on public.acces_cartes from anon, authenticated;
grant select (competition_id, club_id, adresse, plan, ouvert) on public.acces_cartes to authenticated;

-- Identifiant de l'équipe, indépendant de son nom : il reste valable quand on ajoute les joueurs au nom.
alter table public.inscriptions_competition add column identifiant_carte text check (identifiant_carte ~ '^[a-z0-9]{1,40}$');
create unique index inscriptions_identifiant_carte on public.inscriptions_competition (competition_id, identifiant_carte);

-- Score noté par une équipe sans compte : pas d'auteur.
alter table public.scores_competition alter column saisi_par drop not null;

-- « Équipe 1 », « equipe1 », « EQUIPE 1 » : le même identifiant.
create function public.normaliser_identifiant_carte(t text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(normalize(coalesce(t, ''), nfc)), 'éèêëàâîïôûùç', 'eeeeaaiioouuc'), '[^a-z0-9]', '', 'g')
$$;

-- Ce que l'écran de connexion affiche.
create function public.infos_carte_en_ligne(p_adresse text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nom', c.nom, 'jour', c.jour, 'club', k.nom, 'plan', a.plan,
                            'ouvert', a.ouvert and c.statut = 'tirage_publie')
  from public.acces_cartes a
  join public.competitions c on c.id = a.competition_id
  join public.clubs k on k.id = a.club_id
  where a.adresse = lower(p_adresse)
$$;
revoke execute on function public.infos_carte_en_ligne from public;
grant execute on function public.infos_carte_en_ligne to anon, authenticated;

-- Contrôle commun : renvoie l'inscription de l'équipe, ou une erreur. Jamais appelable directement.
create function public.verifier_acces_carte(p_adresse text, p_identifiant text, p_mot_de_passe text)
returns public.inscriptions_competition
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.acces_cartes;
  i public.inscriptions_competition;
begin
  select * into a from public.acces_cartes where adresse = lower(p_adresse);
  if a.competition_id is null then raise exception 'Adresse inconnue.' using errcode = 'P0002'; end if;
  if not a.ouvert or not exists (select 1 from public.competitions where id = a.competition_id and statut = 'tirage_publie') then
    raise exception 'La saisie en ligne est fermée.' using errcode = '22023';
  end if;
  select * into i from public.inscriptions_competition
    where competition_id = a.competition_id and identifiant_carte = public.normaliser_identifiant_carte(p_identifiant);
  if i.id is null or a.mot_de_passe <> extensions.crypt(trim(coalesce(p_mot_de_passe, '')), a.mot_de_passe) then
    raise exception 'Identifiant ou mot de passe incorrect.' using errcode = '42501';
  end if;
  return i;
end;
$$;
revoke execute on function public.verifier_acces_carte from public, anon, authenticated;

create function public.lire_carte_en_ligne(p_adresse text, p_identifiant text, p_mot_de_passe text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  i public.inscriptions_competition := public.verifier_acces_carte(p_adresse, p_identifiant, p_mot_de_passe);
begin
  return jsonb_build_object(
    'nom', coalesce(i.nom_libre, (select j.prenom || ' ' || j.nom from public.joueurs j where j.id = i.joueur_id)),
    'validee', i.statut_carte = 'validee',
    'trous', (select coalesce(jsonb_agg(jsonb_build_object('numero', t.numero, 'par', t.par) order by t.numero), '[]')
              from public.trous t join public.competitions c on c.parcours_id = t.parcours_id where c.id = i.competition_id),
    'scores', (select coalesce(jsonb_object_agg(s.trou, s.coups), '{}') from public.scores_competition s where s.inscription_id = i.id));
end;
$$;
revoke execute on function public.lire_carte_en_ligne from public;
grant execute on function public.lire_carte_en_ligne to anon, authenticated;

create function public.noter_carte_en_ligne(p_adresse text, p_identifiant text, p_mot_de_passe text, p_trou int, p_coups int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition := public.verifier_acces_carte(p_adresse, p_identifiant, p_mot_de_passe);
begin
  -- Verrou : une validation par le secrétariat au même moment ne peut pas être contournée.
  select * into i from public.inscriptions_competition where id = i.id for update;
  if i.statut_carte = 'validee' then raise exception 'Cette carte est validée : adressez-vous au secrétariat.' using errcode = '22023'; end if;
  if not exists (select 1 from public.trous t join public.competitions c on c.parcours_id = t.parcours_id
                 where c.id = i.competition_id and t.numero = p_trou) then
    raise exception 'Trou inexistant.' using errcode = '22023';
  end if;
  if p_coups is null or p_coups not between 1 and 20 then raise exception 'Entre 1 et 20 coups.' using errcode = '22023'; end if;
  insert into public.scores_competition (inscription_id, club_id, trou, coups, saisi_par)
  values (i.id, i.club_id, p_trou, p_coups, null)
  on conflict (inscription_id, trou) do update set coups = excluded.coups, saisi_par = null, saisi_le = now();
  update public.inscriptions_competition set statut_carte = 'en_saisie', signee_par = null where id = i.id and statut_carte = 'signee';
end;
$$;
revoke execute on function public.noter_carte_en_ligne from public;
grant execute on function public.noter_carte_en_ligne to anon, authenticated;

-- Fermer ou rouvrir l'accès, tracé au journal.
create function public.basculer_cartes_en_ligne(competition uuid, p_ouvert boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.acces_cartes;
begin
  select * into a from public.acces_cartes where competition_id = competition for update;
  if a.competition_id is null then raise exception 'Cette compétition n''a pas de carte en ligne.' using errcode = 'P0002'; end if;
  if not public.a_role(a.club_id, '{sportif,admin}') then
    raise exception 'Seuls le secrétariat sportif et l''administrateur ouvrent ou ferment la carte en ligne.' using errcode = '42501';
  end if;
  if a.ouvert = p_ouvert then return; end if;
  update public.acces_cartes set ouvert = p_ouvert where competition_id = a.competition_id;
  insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, nouvelle_valeur, motif)
  values (a.club_id, public.mon_joueur_id(), 'acces_cartes', a.competition_id::text,
          jsonb_build_object('ouvert', a.ouvert), jsonb_build_object('ouvert', p_ouvert), 'Carte en ligne des équipes');
end;
$$;
revoke execute on function public.basculer_cartes_en_ligne from public, anon;
grant execute on function public.basculer_cartes_en_ligne to authenticated;
