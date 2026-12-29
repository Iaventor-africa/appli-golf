"use server";

import { revalidatePath } from "next/cache";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { adresseDeConnexion, LIBELLES_ROLES, lireRole } from "@/lib/roles";
import type { EtatAction } from "./actions";

/** Les refus attendus arrivent de la base avec un message en français. */
function messageErreur(error: PostgrestError): string {
  if (["42501", "22023", "23505", "P0002"].includes(error.code)) return error.message;
  return "L'enregistrement a échoué. Réessayez, ou prévenez l'administrateur de l'appli.";
}

export async function attribuerRole(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = String(formData.get("club_id") ?? "");
  const compte = String(formData.get("compte") ?? "").trim();
  const role = lireRole(formData.get("role"));
  if (!compte) return { erreur: "Indiquez l'e-mail ou l'identifiant de la personne." };
  if (!role) return { erreur: "Choisissez un rôle." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("attribuer_role", {
    club: clubId, p_compte: adresseDeConnexion(compte), p_role: role,
  });
  if (error) return { erreur: messageErreur(error) };
  revalidatePath(`/club/${clubId}`, "layout");
  return { message: `${data} a maintenant le rôle « ${LIBELLES_ROLES[role]} ».` };
}

export async function retirerRole(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = String(formData.get("club_id") ?? "");
  const role = lireRole(formData.get("role"));
  if (!role) return { erreur: "Rôle inconnu." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("retirer_role", {
    club: clubId, joueur: String(formData.get("joueur_id") ?? ""), p_role: role,
  });
  if (error) return { erreur: messageErreur(error) };
  revalidatePath(`/club/${clubId}`, "layout");
  return { message: "Rôle retiré." };
}
