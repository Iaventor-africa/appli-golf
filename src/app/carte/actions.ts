"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { EtatDepart as Etat } from "@/app/actions-departs";
import { lireAcces, nomCookie } from "./acces";

// Carte en ligne des équipes, sans compte : la base vérifie l'identifiant et le mot de passe à chaque appel.
const CODES_LISIBLES = ["42501", "22023", "P0002"];

function message(error: { code?: string; message: string }) {
  return CODES_LISIBLES.includes(error.code ?? "") ? error.message : "L'enregistrement a échoué. Réessayez.";
}

export async function ouvrirCarte(_etat: Etat, formData: FormData): Promise<Etat> {
  const adresse = String(formData.get("adresse") ?? "");
  const identifiant = String(formData.get("identifiant") ?? "").trim().slice(0, 60);
  const mot_de_passe = String(formData.get("mot_de_passe") ?? "").trim().slice(0, 60);
  const supabase = await createClient();
  const { error } = await supabase.rpc("lire_carte_en_ligne", { p_adresse: adresse, p_identifiant: identifiant, p_mot_de_passe: mot_de_passe });
  if (error) return { erreur: message(error) };
  (await cookies()).set(nomCookie(adresse), JSON.stringify({ identifiant, mot_de_passe }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/carte", maxAge: 12 * 3600,
  });
  revalidatePath("/carte/[adresse]", "page");
  return {};
}

export async function quitterCarte(formData: FormData): Promise<void> {
  (await cookies()).delete({ name: nomCookie(String(formData.get("adresse") ?? "")), path: "/carte" });
  revalidatePath("/carte/[adresse]", "page");
}

export async function noterTrou(adresse: string, trou: number, coups: number): Promise<Etat> {
  const acces = await lireAcces(adresse);
  if (!acces) return { erreur: "Reconnectez-vous avec l'identifiant de votre équipe." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("noter_carte_en_ligne", {
    p_adresse: adresse, p_identifiant: acces.identifiant, p_mot_de_passe: acces.mot_de_passe, p_trou: trou, p_coups: coups,
  });
  return error ? { erreur: message(error) } : {};
}
