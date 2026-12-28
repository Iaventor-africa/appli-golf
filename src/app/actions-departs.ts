"use server";

import { revalidatePath } from "next/cache";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export type EtatDepart = { erreur?: string; message?: string };

function texte(formData: FormData, nom: string): string {
  return String(formData.get(nom) ?? "").trim();
}

function messageErreur(error: PostgrestError): string {
  if (error.message.includes("row-level security")) return "Vous n'avez pas les droits pour cette opération.";
  if (["42501", "22023", "23505", "23514", "P0002"].includes(error.code)) return error.message;
  return "L'opération a échoué. Réessayez, ou prévenez l'accueil.";
}

/** Trou de départ lu dans le formulaire : 10 si demandé, sinon 1. */
function trou(formData: FormData): 1 | 10 {
  return texte(formData, "trou_depart") === "10" ? 10 : 1;
}

/** Nombre de trous joués : 9 si demandé, sinon 18. */
function nbTrous(formData: FormData): 9 | 18 {
  return texte(formData, "nb_trous") === "9" ? 9 : 18;
}

function rafraichir() {
  revalidatePath("/", "layout");
}

/** Réservation par un membre, pour lui et jusqu'à trois invités. */
export async function reserverDepart(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const invites = [1, 2, 3].map((i) => texte(formData, `invite_${i}`)).filter(Boolean);
  const supabase = await createClient();
  const { error } = await supabase.rpc("reserver_depart", {
    club: texte(formData, "club_id"), p_jour: texte(formData, "jour"), p_heure: texte(formData, "heure"), invites,
    p_trou: trou(formData), p_nb_trous: nbTrous(formData),
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: `Départ réservé à ${texte(formData, "heure")}, trou ${trou(formData)}, ${nbTrous(formData)} trous.` };
}

/** Ajout d'un membre ou d'un invité sur un départ, par le personnel. */
export async function ajouterAuDepart(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const joueur = texte(formData, "joueur_id");
  const invite = texte(formData, "nom_invite");
  if (!joueur && !invite) return { erreur: "Choisissez un membre ou saisissez le nom d'un invité." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("ajouter_au_depart", {
    club: texte(formData, "club_id"), p_jour: texte(formData, "jour"), p_heure: texte(formData, "heure"),
    p_joueur: joueur || null, p_nom_invite: joueur ? null : invite, p_trou: trou(formData), p_nb_trous: nbTrous(formData),
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Ajouté." };
}

export async function annulerReservation(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("annuler_reservation_depart", {
    reservation: texte(formData, "reservation_id"), p_motif: texte(formData, "motif"),
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Réservation annulée." };
}

export async function pointerDepart(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("pointer_depart", {
    reservation: texte(formData, "reservation_id"), p_statut: texte(formData, "statut"),
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return {};
}

export async function marquerAbsents(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("marquer_absents", {
    club: texte(formData, "club_id"), p_jour: texte(formData, "jour"),
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: `${data ?? 0} joueur(s) marqué(s) absent(s).` };
}

/** Réglages des départs, par l'administrateur du club. */
export async function enregistrerReglagesDeparts(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const entier = (nom: string) => Number.parseInt(texte(formData, nom), 10);
  const reglages = {
    heure_premier_depart: texte(formData, "heure_premier_depart"),
    heure_dernier_depart: texte(formData, "heure_dernier_depart"),
    intervalle_departs_min: entier("intervalle_departs_min"),
    joueurs_max_par_depart: entier("joueurs_max_par_depart"),
    reservation_jours_avance: entier("reservation_jours_avance"),
    annulation_minutes_avant: entier("annulation_minutes_avant"),
  };
  if (Object.values(reglages).some((v) => v === "" || Number.isNaN(v))) return { erreur: "Remplissez tous les réglages." };
  if (reglages.heure_premier_depart >= reglages.heure_dernier_depart) {
    return { erreur: "Le premier départ doit précéder le dernier." };
  }
  const limite18 = texte(formData, "heure_dernier_depart_18") || null;
  if (limite18 && (limite18 < reglages.heure_premier_depart || limite18 > reglages.heure_dernier_depart)) {
    return { erreur: "L'heure limite des 18 trous doit être entre le premier et le dernier départ." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("clubs").update({ ...reglages, heure_dernier_depart_18: limite18, departs_trou_10: formData.get("departs_trou_10") === "oui" }).eq("id", texte(formData, "club_id")).select("id");
  if (error) {
    return { erreur: error.code === "23514" ? "Une valeur sort des limites autorisées (intervalle 5 à 30 min, 1 à 4 joueurs, réservation 0 à 60 jours, annulation 0 à 2 880 minutes)." : messageErreur(error) };
  }
  if (!data?.length) return { erreur: "Vous n'avez pas les droits pour cette opération." };
  rafraichir();
  return { message: "Réglages enregistrés." };
}
