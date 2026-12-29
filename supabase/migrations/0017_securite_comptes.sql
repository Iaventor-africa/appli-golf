-- Sécurité des comptes (audit du 29 déc. 2026). (0016 est prise par le paiement en ligne ; cette migration n'en dépend pas.)
-- 1. Plus d'écriture directe dans joueurs, comme pour les rôles (0012) : tout passe par les fonctions
--    (creer_membre, modifier_membre, demandes d'adhésion), qui contrôlent ce qui change.
-- 2. Une fiche n'est créée ou reliée qu'une fois l'e-mail confirmé : une adresse tapée ne prouve rien.
-- 3. Un e-mail porté par plusieurs fiches (couple, famille) ne relie plus personne au hasard : l'accueil relie
--    le compte depuis la demande d'adhésion.

drop policy joueurs_creation on public.joueurs;
drop policy joueurs_modification on public.joueurs;
revoke insert, update, delete, truncate on public.joueurs from anon, authenticated;

create or replace function public.creer_fiche_joueur() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  fiches uuid[];
begin
  if new.email_confirmed_at is null or exists (select 1 from public.joueurs where compte_id = new.id) then
    return new;
  end if;
  select array_agg(j.id) into fiches from public.joueurs j
    where j.compte_id is null and lower(j.email) = lower(new.email);
  -- Un compte ne reçoit jamais des droits du personnel par ce chemin.
  if cardinality(fiches) = 1
    and not exists (select 1 from public.roles where joueur_id = fiches[1])
    and not exists (select 1 from public.admins_plateforme where joueur_id = fiches[1]) then
    update public.joueurs set compte_id = new.id where id = fiches[1];
  else
    insert into public.joueurs (id, compte_id, nom, prenom, telephone, email)
    values (
      new.id,
      new.id,
      coalesce(nullif(trim(new.raw_user_meta_data ->> 'nom'), ''), 'À compléter'),
      coalesce(nullif(trim(new.raw_user_meta_data ->> 'prenom'), ''), 'À compléter'),
      nullif(trim(new.raw_user_meta_data ->> 'telephone'), ''),
      new.email
    );
  end if;
  return new;
end;
$$;

-- Le déclencheur « apres_creation_compte » reste : il sert aux comptes créés déjà confirmés.
create trigger apres_confirmation_compte
  after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.creer_fiche_joueur();

-- Fiches du club déjà reliées à un compte jamais confirmé : on défait le lien, la confirmation le refera.
-- (id = compte_id : fiche née de l'inscription, à garder telle quelle.)
update public.joueurs j set compte_id = null
from auth.users u
where u.id = j.compte_id and u.email_confirmed_at is null and j.id <> j.compte_id;
