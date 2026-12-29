import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { RolePersonnel } from "@/lib/roles";

/** Rôles qui acceptent ou refusent une demande d'adhésion. */
export const ROLES_DEMANDES: RolePersonnel[] = ["accueil", "admin"];

/** Nombre de demandes d'adhésion à traiter dans un club ; 0 pour qui ne les traite pas. */
export const compterDemandes = cache(async (clubId: string, traite: boolean): Promise<number> => {
  if (!traite) return 0;
  const supabase = await createClient();
  const { count, error } = await supabase.from("demandes_adhesion")
    .select("id", { count: "exact", head: true }).eq("club_id", clubId).eq("statut", "en_attente");
  // Le compteur est un rappel : son échec ne doit pas empêcher d'ouvrir les pages du club.
  if (error) console.error("Compte des demandes d'adhésion impossible :", error.message);
  return count ?? 0;
});
