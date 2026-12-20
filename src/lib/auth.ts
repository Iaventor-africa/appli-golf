import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { aRoleDansClub, type RoleDansClub, type RolePersonnel } from "@/lib/roles";

export type Utilisateur = { id: string; email: string | null };

/** Le compte connecté, vérifié auprès de Supabase, ou renvoi vers la connexion. */
export async function exigerConnexion(retour = "/compte"): Promise<Utilisateur> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) {
    redirect(`/connexion?retour=${encodeURIComponent(retour)}`);
  }
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
}

/** Les rôles du compte connecté, tous clubs confondus (la RLS ne renvoie que les siens). */
export async function lireMesRoles(utilisateur: Utilisateur): Promise<RoleDansClub[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("roles").select("club_id, role").eq("joueur_id", utilisateur.id);
  if (error) throw new Error(`Lecture des rôles impossible : ${error.message}`);
  return (data ?? []) as RoleDansClub[];
}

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
