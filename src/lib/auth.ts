import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { vientDUnLienEmail } from "@/lib/mot-de-passe";
import { aRoleDansClub, type RoleDansClub, type RolePersonnel } from "@/lib/roles";

export type Utilisateur = {
  id: string; email: string | null;
  /** Session ouverte par un lien reçu par e-mail il y a moins d'une heure. */
  parLienEmail: boolean;
};

/** Le compte connecté, vérifié auprès de Supabase, ou renvoi vers la connexion. */
export async function exigerConnexion(retour = "/compte"): Promise<Utilisateur> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) {
    redirect(`/connexion?retour=${encodeURIComponent(retour)}`);
  }
  return {
    id: claims.sub, email: typeof claims.email === "string" ? claims.email : null,
    parLienEmail: vientDUnLienEmail(claims.amr, Date.now() / 1000),
  };
}

export type MaFiche = { id: string; prenom: string; nom: string };

/** La fiche joueur rattachée au compte connecté (null si le compte n'en a pas encore). */
export async function lireMaFiche(utilisateur: Utilisateur): Promise<MaFiche | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("joueurs").select("id, prenom, nom").eq("compte_id", utilisateur.id).maybeSingle();
  if (error) throw new Error(`Lecture de la fiche joueur impossible : ${error.message}`);
  return data;
}

/** Les rôles du compte connecté, tous clubs confondus. */
export async function lireMesRoles(utilisateur: Utilisateur): Promise<RoleDansClub[]> {
  const fiche = await lireMaFiche(utilisateur);
  if (!fiche) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("roles").select("club_id, role").eq("joueur_id", fiche.id);
  if (error) throw new Error(`Lecture des rôles impossible : ${error.message}`);
  return (data ?? []) as RoleDansClub[];
}

export type MonClub = { id: string; nom: string; adherent: boolean; personnel: boolean; roles: RolePersonnel[] };

/**
 * Les clubs où la personne connectée est adhérente ou membre du personnel, pour l'en-tête des pages.
 * Liste vide sans connexion : la redirection reste l'affaire de la page.
 */
export const lireMesClubs = cache(async (): Promise<MonClub[]> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return [];
  const { data: fiche } = await supabase.from("joueurs").select("id").eq("compte_id", data.claims.sub).maybeSingle();
  if (!fiche) return [];
  const [{ data: clubs }, { data: adhesions }, { data: roles }] = await Promise.all([
    supabase.from("clubs").select("id, nom").order("nom"),
    supabase.from("adhesions").select("club_id").eq("joueur_id", fiche.id),
    supabase.from("roles").select("club_id, role").eq("joueur_id", fiche.id),
  ]);
  return (clubs ?? [])
    .map((c) => {
      const mesRoles = ((roles ?? []) as RoleDansClub[]).filter((r) => r.club_id === c.id).map((r) => r.role);
      return {
        id: c.id, nom: c.nom, adherent: Boolean(adhesions?.some((a) => a.club_id === c.id)),
        personnel: mesRoles.length > 0, roles: mesRoles,
      };
    })
    .filter((c) => c.adherent || c.personnel);
});

/**
 * Garde d'une page du personnel : connexion obligatoire et au moins un des rôles admis
 * dans le club (n'importe quel rôle si la liste est vide). Sinon, page « accès refusé ».
 */
export async function exigerRole(clubId: string, admis: RolePersonnel[] = []) {
  const utilisateur = await exigerConnexion(`/club/${clubId}`);
  const roles = await lireMesRoles(utilisateur);
  if (!aRoleDansClub(roles, clubId, admis)) {
    redirect("/acces-refuse");
  }
  return { utilisateur, roles };
}
