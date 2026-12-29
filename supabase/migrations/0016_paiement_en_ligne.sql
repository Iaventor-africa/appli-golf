-- Paiement en ligne (Orange Money, par un prestataire) : la partie qui ne dépend pas du prestataire.
-- Fermé pour tous les clubs à la création : rien ne change pour les joueurs tant qu'un club n'est pas ouvert.
--
-- Principe : le joueur crée une demande ; le serveur l'envoie au prestataire ; seul le serveur, après avoir vérifié
-- le résultat auprès du prestataire, la termine. Le navigateur ne peut jamais déclarer un paiement réussi.
-- (0014 n'existe pas : ce numéro avait été réservé à cette migration, passée après 0015.)

alter type public.mode_paiement add value 'orange_money';
create type public.objet_paiement as enum ('cotisation', 'droit_jeu', 'green_fee');
create type public.statut_demande_paiement as enum ('en_attente', 'confirmee', 'echouee', 'a_verifier');

-- Ouverture par club. Aucune politique d'écriture : l'ouverture se fait en base, quand le compte marchand
-- du club est branché et essayé, pas depuis les réglages.
create table public.paiement_en_ligne (
  club_id uuid primary key references public.clubs on delete cascade,
  actif boolean not null default false,
  -- Délai après lequel une demande sans réponse n'empêche plus d'en refaire une.
  attente_minutes int not null default 15 check (attente_minutes between 1 and 1440)
);
alter table public.paiement_en_ligne enable row level security;
create policy paiement_en_ligne_lecture on public.paiement_en_ligne for select to authenticated using (true);
insert into public.paiement_en_ligne (club_id) select id from public.clubs;

create table public.demandes_paiement (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs,
  joueur_id uuid not null references public.joueurs,
  objet public.objet_paiement not null,
  -- Vidés si la cotisation, l'inscription ou la réservation disparaît : la trace de l'argent reste.
  cotisation_id uuid references public.cotisations on delete set null,
  inscription_id uuid references public.inscriptions_competition on delete set null,
  reservation_id uuid references public.reservations_depart on delete set null,
  montant int not null check (montant > 0),
  statut public.statut_demande_paiement not null default 'en_attente',
  -- Numéro de transaction du prestataire : une même transaction ne compte qu'une fois.
  reference_externe text unique,
  -- Montant annoncé par le prestataire, s'il diffère du montant demandé.
  montant_recu int,
  paiement_id bigint unique references public.paiements_cotisation,
  cree_le timestamptz not null default now(),
  terminee_le timestamptz,
  check (cotisation_id is null or objet = 'cotisation'),
  check (inscription_id is null or objet = 'droit_jeu'),
  check (reservation_id is null or objet = 'green_fee')
);
create unique index demandes_paiement_cotisation_en_cours on public.demandes_paiement (cotisation_id) where statut = 'en_attente';
create unique index demandes_paiement_inscription_en_cours on public.demandes_paiement (inscription_id) where statut = 'en_attente';
create unique index demandes_paiement_reservation_en_cours on public.demandes_paiement (reservation_id) where statut = 'en_attente';
alter table public.demandes_paiement enable row level security;
-- Lecture seule : les écritures passent par les fonctions ci-dessous.
create policy demandes_paiement_lecture on public.demandes_paiement for select to authenticated
  using (joueur_id = public.mon_joueur_id() or public.est_personnel(club_id));

-- L'accueil ne peut pas saisir à la main un paiement « Orange Money en ligne ».
-- (Comparaison en texte : une valeur d'enum ne peut pas servir dans la transaction qui la crée.)
drop policy paiements_creation on public.paiements_cotisation;
create policy paiements_creation on public.paiements_cotisation for insert to authenticated
  with check (
    montant > 0
    and mode::text <> 'orange_money'
    and saisi_par = public.mon_joueur_id()
    and public.a_role(club_id, '{accueil,admin}')
    and exists (select 1 from public.cotisations c where c.id = cotisation_id and c.club_id = paiements_cotisation.club_id)
  );

-- Vérifie que le club accepte le paiement en ligne et rend le délai d'attente.
create function public.exiger_paiement_en_ligne(club uuid) returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.paiement_en_ligne;
begin
  select * into r from public.paiement_en_ligne where club_id = club;
  if not coalesce(r.actif, false) then
    raise exception 'Le paiement en ligne n''est pas ouvert dans ce club : réglez à l''accueil.' using errcode = '22023';
  end if;
  return r.attente_minutes;
end;
$$;
revoke execute on function public.exiger_paiement_en_ligne from public, anon, authenticated;

-- Le membre demande à payer sa cotisation ou son droit d'entrée, en entier ou en partie.
create function public.demander_paiement_cotisation(p_cotisation uuid, p_montant int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.cotisations;
  attente int;
  reste int;
  nouvelle uuid;
begin
  select * into c from public.cotisations where id = p_cotisation and joueur_id = public.mon_joueur_id() for update;
  if c.id is null then raise exception 'Cotisation introuvable.' using errcode = 'P0002'; end if;
  attente := public.exiger_paiement_en_ligne(c.club_id);
  select c.montant_du - coalesce(sum(montant), 0) into reste from public.paiements_cotisation where cotisation_id = c.id;
  if reste <= 0 then raise exception 'Cette somme est déjà payée.' using errcode = '22023'; end if;
  if p_montant is null or p_montant <= 0 or p_montant > reste then
    raise exception 'Le montant doit être compris entre 1 et % FCFA.', reste using errcode = '22023';
  end if;
  -- Sans réponse depuis trop longtemps. Si l'argent arrive quand même, terminer_demande_paiement l'enregistre.
  update public.demandes_paiement set statut = 'echouee', terminee_le = now()
  where cotisation_id = c.id and statut = 'en_attente' and cree_le < now() - make_interval(mins => attente);
  insert into public.demandes_paiement (club_id, joueur_id, objet, cotisation_id, montant)
  values (c.club_id, c.joueur_id, 'cotisation', c.id, p_montant) returning id into nouvelle;
  return nouvelle;
exception when unique_violation then
  raise exception 'Un paiement est déjà en cours : validez-le sur votre téléphone ou patientez.' using errcode = '23505';
end;
$$;
revoke execute on function public.demander_paiement_cotisation from public, anon;
grant execute on function public.demander_paiement_cotisation to authenticated;

-- Le joueur inscrit demande à payer son droit de jeu, toujours en entier.
create function public.demander_paiement_droit_jeu(p_inscription uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  i public.inscriptions_competition;
  attente int;
  droit int;
  nouvelle uuid;
begin
  select * into i from public.inscriptions_competition where id = p_inscription and joueur_id = public.mon_joueur_id() for update;
  if i.id is null then raise exception 'Inscription introuvable.' using errcode = 'P0002'; end if;
  attente := public.exiger_paiement_en_ligne(i.club_id);
  select droit_jeu into droit from public.competitions where id = i.competition_id;
  if i.droit_paye or droit = 0 then raise exception 'Aucun droit de jeu à payer.' using errcode = '22023'; end if;
  update public.demandes_paiement set statut = 'echouee', terminee_le = now()
  where inscription_id = i.id and statut = 'en_attente' and cree_le < now() - make_interval(mins => attente);
  insert into public.demandes_paiement (club_id, joueur_id, objet, inscription_id, montant)
  values (i.club_id, i.joueur_id, 'droit_jeu', i.id, droit) returning id into nouvelle;
  return nouvelle;
exception when unique_violation then
  raise exception 'Un paiement est déjà en cours : validez-le sur votre téléphone ou patientez.' using errcode = '23505';
end;
$$;
revoke execute on function public.demander_paiement_droit_jeu from public, anon;
grant execute on function public.demander_paiement_droit_jeu to authenticated;

-- Le visiteur demande à payer son green fee, toujours en entier. Seulement le sien : l'invité sans compte règle à l'accueil.
create function public.demander_paiement_green_fee(p_reservation uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.reservations_depart;
  attente int;
  nouvelle uuid;
begin
  select * into r from public.reservations_depart where id = p_reservation and joueur_id = public.mon_joueur_id() for update;
  if r.id is null then raise exception 'Réservation introuvable.' using errcode = 'P0002'; end if;
  attente := public.exiger_paiement_en_ligne(r.club_id);
  if r.statut = 'annulee' or r.green_fee_du is null or r.green_fee_paye then
    raise exception 'Aucun green fee à payer.' using errcode = '22023';
  end if;
  update public.demandes_paiement set statut = 'echouee', terminee_le = now()
  where reservation_id = r.id and statut = 'en_attente' and cree_le < now() - make_interval(mins => attente);
  insert into public.demandes_paiement (club_id, joueur_id, objet, reservation_id, montant)
  values (r.club_id, r.joueur_id, 'green_fee', r.id, r.green_fee_du) returning id into nouvelle;
  return nouvelle;
exception when unique_violation then
  raise exception 'Un paiement est déjà en cours : validez-le sur votre téléphone ou patientez.' using errcode = '23505';
end;
$$;
revoke execute on function public.demander_paiement_green_fee from public, anon;
grant execute on function public.demander_paiement_green_fee to authenticated;

-- Quand le compte d'un visiteur est relié à une fiche de membre (rattacher_demande_adhesion), ses réservations changent
-- de fiche puis l'ancienne est supprimée : ses demandes de paiement suivent la réservation.
create function public.suivre_reservation_payee() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.demandes_paiement set joueur_id = new.joueur_id where reservation_id = new.id;
  return new;
end;
$$;
revoke execute on function public.suivre_reservation_payee() from public, anon, authenticated;
create trigger demandes_paiement_suivent
  after update of joueur_id on public.reservations_depart
  for each row when (new.joueur_id is not null and new.joueur_id is distinct from old.joueur_id)
  execute function public.suivre_reservation_payee();

-- Résultat d'une demande, donné par le serveur seul (service_role), après vérification auprès du prestataire.
-- Peut être appelée plusieurs fois pour la même transaction : elle n'écrit qu'un paiement.
create function public.terminer_demande_paiement(p_demande uuid, p_reussi boolean, p_reference text, p_montant int)
returns public.statut_demande_paiement
language plpgsql security definer set search_path = '' as $$
declare
  d public.demandes_paiement;
  ecriture bigint;
  du boolean;
begin
  select * into d from public.demandes_paiement where id = p_demande for update;
  if d.id is null then raise exception 'Demande de paiement introuvable.' using errcode = 'P0002'; end if;
  if d.statut in ('confirmee', 'a_verifier') then return d.statut; end if;

  if not coalesce(p_reussi, false) then
    update public.demandes_paiement set statut = 'echouee', terminee_le = now() where id = d.id;
    return 'echouee';
  end if;
  if coalesce(trim(p_reference), '') = '' then
    raise exception 'Un paiement réussi doit porter la référence du prestataire.' using errcode = '22023';
  end if;

  -- La somme est-elle encore due ? Non si elle a été réglée entre-temps (à l'accueil, ou par une demande plus récente).
  if d.objet = 'cotisation' then
    perform 1 from public.cotisations where id = d.cotisation_id for update;
    select c.montant_du - coalesce((select sum(p.montant) from public.paiements_cotisation p where p.cotisation_id = c.id), 0) >= d.montant
      into du from public.cotisations c where c.id = d.cotisation_id;
  elsif d.objet = 'green_fee' then
    -- Vide aussi quand le départ est annulé ou que le visiteur est devenu membre entre-temps.
    select r.green_fee_du = d.montant and not r.green_fee_paye and r.statut <> 'annulee' into du
      from public.reservations_depart r where r.id = d.reservation_id for update;
  else
    select not i.droit_paye into du from public.inscriptions_competition i where i.id = d.inscription_id for update;
  end if;

  -- Montant différent, somme déjà réglée ou qui n'est plus due : l'argent est tracé, le club tranche.
  if p_montant is distinct from d.montant or not coalesce(du, false) then
    update public.demandes_paiement
    set statut = 'a_verifier', reference_externe = trim(p_reference), montant_recu = p_montant, terminee_le = now()
    where id = d.id;
    return 'a_verifier';
  end if;

  if d.objet = 'cotisation' then
    insert into public.paiements_cotisation (cotisation_id, club_id, montant, mode, recu_le, saisi_par)
    values (d.cotisation_id, d.club_id, d.montant, 'orange_money', public.aujourdhui_club(), d.joueur_id)
    returning id into ecriture;
  elsif d.objet = 'green_fee' then
    update public.reservations_depart set green_fee_paye = true where id = d.reservation_id;
  else
    update public.inscriptions_competition set droit_paye = true where id = d.inscription_id;
  end if;
  update public.demandes_paiement
  set statut = 'confirmee', reference_externe = trim(p_reference), montant_recu = p_montant, paiement_id = ecriture, terminee_le = now()
  where id = d.id;
  return 'confirmee';
end;
$$;
revoke execute on function public.terminer_demande_paiement from public, anon, authenticated;
grant execute on function public.terminer_demande_paiement to service_role;
