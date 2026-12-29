-- Attribution des rôles depuis l'appli, par l'administrateur du club (demande d'Ol, 29 déc. 2026).
-- Toute écriture passe par les deux fonctions ci-dessous, qui laissent une ligne au journal :
-- l'écriture directe dans la table, ouverte jusqu'ici à l'administrateur du club, est fermée.
drop policy roles_ecriture on public.roles;

create function public.peut_gerer_equipe(club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.a_role(club, '{admin}') or public.est_admin_plateforme();
$$;
revoke execute on function public.peut_gerer_equipe from public, anon;
grant execute on function public.peut_gerer_equipe to authenticated;

-- L'équipe du club, y compris les personnes qui n'y sont pas adhérentes (leur fiche n'est pas lisible autrement).
create function public.lister_equipe(club uuid)
returns table (joueur_id uuid, prenom text, nom text, compte text, role public.role_personnel)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.peut_gerer_equipe(club) then
    raise exception 'Seul l''administrateur du club voit la liste de l''équipe.' using errcode = '42501';
  end if;
  return query
    select j.id, j.prenom, j.nom, u.email::text, r.role
    from public.roles r
    join public.joueurs j on j.id = r.joueur_id
    left join auth.users u on u.id = j.compte_id
    where r.club_id = club
    order by j.nom, j.prenom, j.id, r.role;
end;
$$;
revoke execute on function public.lister_equipe from public, anon;
grant execute on function public.lister_equipe to authenticated;

-- La personne est désignée par l'adresse exacte de son compte, lue dans auth.users :
-- l'e-mail de la fiche joueur est modifiable par le joueur et ne prouve rien.
create function public.attribuer_role(club uuid, p_compte text, p_role public.role_personnel) returns text
language plpgsql security definer set search_path = '' as $$
declare
  j public.joueurs;
begin
  if not public.peut_gerer_equipe(club) then
    raise exception 'Seul l''administrateur du club attribue les rôles.' using errcode = '42501';
  end if;
  select f.* into j from public.joueurs f join auth.users u on u.id = f.compte_id
  where lower(u.email) = lower(trim(p_compte)) and u.email_confirmed_at is not null;
  if j.id is null then
    raise exception 'Aucun compte actif avec cet e-mail ou cet identifiant. La personne doit d''abord créer son compte et confirmer son e-mail.'
      using errcode = 'P0002';
  end if;
  insert into public.roles (joueur_id, club_id, role) values (j.id, club, p_role) on conflict do nothing;
  if not found then
    raise exception '% % a déjà ce rôle.', j.prenom, j.nom using errcode = '23505';
  end if;
  insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, nouvelle_valeur, motif)
  values (club, public.mon_joueur_id(), 'roles', j.id::text, jsonb_build_object('role', p_role), 'Rôle attribué');
  return j.prenom || ' ' || j.nom;
end;
$$;
revoke execute on function public.attribuer_role from public, anon;
grant execute on function public.attribuer_role to authenticated;

create function public.retirer_role(club uuid, joueur uuid, p_role public.role_personnel) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.peut_gerer_equipe(club) then
    raise exception 'Seul l''administrateur du club retire les rôles.' using errcode = '42501';
  end if;
  if p_role = 'admin' then
    -- Un club garde toujours un administrateur, même si deux retraits arrivent en même temps.
    perform 1 from public.clubs where id = club for update;
    if joueur = public.mon_joueur_id() then
      raise exception 'Vous ne pouvez pas retirer votre propre rôle d''administrateur : un autre administrateur doit le faire.'
        using errcode = '22023';
    end if;
    if not exists (select 1 from public.roles r where r.club_id = club and r.role = 'admin' and r.joueur_id <> joueur) then
      raise exception 'Le club doit garder au moins un administrateur.' using errcode = '22023';
    end if;
  end if;
  delete from public.roles r where r.club_id = club and r.joueur_id = joueur and r.role = p_role;
  if not found then
    raise exception 'Cette personne n''a plus ce rôle.' using errcode = 'P0002';
  end if;
  insert into public.journal_audit (club_id, auteur_id, table_cible, ligne_id, ancienne_valeur, motif)
  values (club, public.mon_joueur_id(), 'roles', joueur::text, jsonb_build_object('role', p_role), 'Rôle retiré');
end;
$$;
revoke execute on function public.retirer_role from public, anon;
grant execute on function public.retirer_role to authenticated;
