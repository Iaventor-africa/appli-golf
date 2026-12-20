-- Lot 0 — Création automatique de la fiche joueur à l'ouverture d'un compte.
-- Le nom, le prénom et le téléphone sont transmis par le formulaire d'inscription
-- dans les métadonnées du compte (raw_user_meta_data).

create function public.creer_fiche_joueur() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.joueurs (id, nom, prenom, telephone, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nom'), ''), 'À compléter'),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'prenom'), ''), 'À compléter'),
    nullif(trim(new.raw_user_meta_data ->> 'telephone'), ''),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.creer_fiche_joueur() from public, anon, authenticated;

create trigger apres_creation_compte
  after insert on auth.users
  for each row execute function public.creer_fiche_joueur();
