-- Lot 1 — Un membre peut exister sans compte de connexion.
-- Jusqu'ici joueurs.id était l'identifiant du compte : impossible d'enregistrer un membre
-- qui n'a pas (encore) créé de compte. Le lien passe désormais par joueurs.compte_id.
-- Quand un membre crée son compte avec l'e-mail déjà connu du club, sa fiche lui est rattachée.

alter table public.joueurs drop constraint joueurs_id_fkey;
alter table public.joueurs alter column id set default gen_random_uuid();
alter table public.joueurs add column compte_id uuid unique references auth.users on delete set null;
update public.joueurs j set compte_id = j.id where exists (select 1 from auth.users u where u.id = j.id);
create index joueurs_email_idx on public.joueurs (lower(email));

-- Fiche joueur du compte connecté.
create function public.mon_joueur_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.joueurs where compte_id = (select auth.uid());
$$;

create or replace function public.est_admin_plateforme() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins_plateforme where joueur_id = public.mon_joueur_id());
$$;

create or replace function public.a_role(club uuid, roles_admis public.role_personnel[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.roles r
    where r.joueur_id = public.mon_joueur_id() and r.club_id = club and r.role = any (roles_admis)
  );
$$;

create or replace function public.est_personnel(club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.roles r where r.joueur_id = public.mon_joueur_id() and r.club_id = club);
$$;

-- À l'ouverture d'un compte : rattacher la fiche existante (même e-mail, pas encore de compte), sinon en créer une.
create or replace function public.creer_fiche_joueur() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  fiche uuid;
begin
  select id into fiche from public.joueurs
    where compte_id is null and new.email is not null and lower(email) = lower(new.email)
    order by cree_le limit 1;
  if fiche is not null then
    update public.joueurs set compte_id = new.id where id = fiche;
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

-- Politiques qui comparaient joueur_id à l'identifiant du compte.
drop policy joueurs_lecture on public.joueurs;
drop policy joueurs_creation on public.joueurs;
drop policy joueurs_modification on public.joueurs;
drop policy adhesions_lecture on public.adhesions;
drop policy roles_lecture on public.roles;
drop policy admins_plateforme_lecture on public.admins_plateforme;
drop policy audit_ecriture on public.journal_audit;

-- Joueurs : chacun voit sa fiche ; le personnel voit les adhérents de son club ;
-- l'accueil et l'administrateur créent et modifient les fiches des membres de leur club.
create policy joueurs_lecture on public.joueurs for select to authenticated using (
  compte_id = (select auth.uid())
  or exists (select 1 from public.adhesions a where a.joueur_id = joueurs.id and public.est_personnel(a.club_id))
);
create policy joueurs_creation on public.joueurs for insert to authenticated with check (
  compte_id = (select auth.uid())
  or exists (select 1 from public.roles r where r.joueur_id = public.mon_joueur_id() and r.role in ('accueil', 'admin'))
);
create policy joueurs_modification on public.joueurs for update to authenticated
  using (
    compte_id = (select auth.uid())
    or exists (select 1 from public.adhesions a where a.joueur_id = joueurs.id and public.a_role(a.club_id, '{accueil,admin}'))
  )
  with check (
    compte_id = (select auth.uid())
    or exists (select 1 from public.adhesions a where a.joueur_id = joueurs.id and public.a_role(a.club_id, '{accueil,admin}'))
  );

create policy adhesions_lecture on public.adhesions for select to authenticated
  using (joueur_id = public.mon_joueur_id() or public.est_personnel(club_id));

create policy roles_lecture on public.roles for select to authenticated
  using (joueur_id = public.mon_joueur_id() or public.a_role(club_id, '{admin}') or public.est_admin_plateforme());

create policy admins_plateforme_lecture on public.admins_plateforme for select to authenticated
  using (joueur_id = public.mon_joueur_id());

create policy audit_ecriture on public.journal_audit for insert to authenticated
  with check (auteur_id = public.mon_joueur_id() and public.est_personnel(club_id));
