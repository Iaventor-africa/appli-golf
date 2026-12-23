-- Lot 1 — Rôle « starter » : la personne qui gère les départs au trou 1.
-- Il fait partie du personnel du club (lecture des membres) ; ses droits sur les
-- départs seront écrits avec le lot 2.
alter type public.role_personnel add value if not exists 'starter';
