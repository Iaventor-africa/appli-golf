"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_CATEGORIES } from "@/lib/membres";

export type EtatAdhesion = { erreur?: string; message?: string };

function texte(formData: FormData, nom: string): string {
  return String(formData.get(nom) ?? "").trim();
}

function messageErreur(error: PostgrestError): string {
  if (["42501", "22023", "23505", "P0002"].includes(error.code)) return error.message;
  return "L'opération a échoué. Réessayez, ou prévenez l'administrateur.";
}

function rafraichir() {
  revalidatePath("/", "layout");
}

/** Le joueur connecté demande à rejoindre un club. */
export async function demanderAdhesion(_etat: EtatAdhesion, formData: FormData): Promise<EtatAdhesion> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("demander_adhesion", {
    club: texte(formData, "club_id"), p_message: texte(formData, "message"),
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Demande envoyée." };
}

export async function retirerDemande(_etat: EtatAdhesion, formData: FormData): Promise<EtatAdhesion> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("retirer_demande_adhesion", { demande: texte(formData, "demande_id") });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return {};
}

/** L'accueil accepte : le joueur devient membre, et sa fiche s'ouvre pour la suite (droit d'entrée, cotisation). */
export async function accepterDemande(_etat: EtatAdhesion, formData: FormData): Promise<EtatAdhesion> {
  const categorie = texte(formData, "categorie");
  if (!Object.hasOwn(LIBELLES_CATEGORIES, categorie)) return { erreur: "Choisissez une catégorie." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accepter_demande_adhesion", {
    demande: texte(formData, "demande_id"), p_categorie: categorie,
    p_formule: texte(formData, "formule") || null, p_titulaire: texte(formData, "titulaire_id") || null,
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  redirect(`/club/${texte(formData, "club_id")}/membres/${data}`);
}

/** L'accueil accepte en reliant le compte à la fiche que le club a déjà. */
export async function rattacherDemande(_etat: EtatAdhesion, formData: FormData): Promise<EtatAdhesion> {
  const fiche = texte(formData, "fiche_id");
  if (!fiche) return { erreur: "Choisissez la fiche du membre." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rattacher_demande_adhesion", { demande: texte(formData, "demande_id"), fiche });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  redirect(`/club/${texte(formData, "club_id")}/membres/${data}`);
}

export async function refuserDemande(_etat: EtatAdhesion, formData: FormData): Promise<EtatAdhesion> {
  const motif = texte(formData, "motif");
  if (!motif) return { erreur: "Indiquez le motif du refus : le joueur le verra." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("refuser_demande_adhesion", { demande: texte(formData, "demande_id"), p_motif: motif });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Demande refusée." };
}
