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

/** Réservation par un membre ou un visiteur, pour lui et jusqu'à trois invités. */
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

/**
 * Annulation par le joueur de sa propre place, avec ses invités. La base exige un motif des membres du personnel
 * et n'annule pas leurs invités : on fournit le motif et on annule les invités du même départ.
 */
export async function annulerMaReservation(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const supabase = await createClient();
  const { data: place } = await supabase.from("reservations_depart")
    .select("id, club_id, jour, heure, trou_depart, joueur_id").eq("id", texte(formData, "reservation_id")).maybeSingle();
  if (!place) return { erreur: "Réservation introuvable." };
  const annuler = (id: string) => supabase.rpc("annuler_reservation_depart", { reservation: id, p_motif: "Annulé par le joueur" });
  const { error } = await annuler(place.id);
  if (error) return { erreur: messageErreur(error) };

  // Vide pour un simple membre : la base a déjà annulé ses invités.
  const { data: invites, error: e2 } = await supabase.from("reservations_depart").select("id")
    .eq("club_id", place.club_id).eq("jour", place.jour).eq("heure", place.heure).eq("trou_depart", place.trou_depart)
    .eq("reserve_par", place.joueur_id).is("joueur_id", null).neq("statut", "annulee");
  const refus = e2 ?? (await Promise.all((invites ?? []).map((i) => annuler(i.id)))).find((r) => r.error)?.error;
  rafraichir();
  if (refus) return { erreur: "Votre place est annulée, mais pas celle de tous vos invités : retirez-les sur la feuille de départs." };
  return { message: "Réservation annulée." };
}

/** Green fee reçu à l'accueil, remis à régler après une erreur, ou non dû. */
export async function noterGreenFee(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("noter_green_fee", {
    reservation: texte(formData, "reservation_id"), p_etat: texte(formData, "etat"), p_motif: texte(formData, "motif") || null,
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return {};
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
  const { data, error } = await supabase.from("clubs").update({
    ...reglages, heure_dernier_depart_18: limite18, departs_trou_10: formData.get("departs_trou_10") === "oui",
    reservation_visiteurs: formData.get("reservation_visiteurs") === "oui",
  }).eq("id", texte(formData, "club_id")).select("id");
  if (error) {
    return { erreur: error.code === "23514" ? "Une valeur sort des limites autorisées (intervalle 5 à 30 min, 1 à 4 joueurs, réservation 0 à 60 jours, annulation 0 à 2 880 minutes)." : messageErreur(error) };
  }
  if (!data?.length) return { erreur: "Vous n'avez pas les droits pour cette opération." };
  rafraichir();
  return { message: "Réglages enregistrés." };
}

/** Ajoute un jour férié : le green fee du week-end s'y applique aux nouvelles réservations. */
export async function ajouterJourFerie(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const jour = texte(formData, "jour");
  const libelle = texte(formData, "libelle");
  if (!jour || !libelle) return { erreur: "Indiquez la date et le nom du jour férié." };
  const supabase = await createClient();
  const { error } = await supabase.from("jours_feries").insert({ club_id: texte(formData, "club_id"), jour, libelle });
  if (error) return { erreur: error.code === "23505" ? "Ce jour est déjà dans la liste." : messageErreur(error) };
  rafraichir();
  return { message: "Jour férié ajouté." };
}

export async function retirerJourFerie(_etat: EtatDepart, formData: FormData): Promise<EtatDepart> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("jours_feries").delete()
    .eq("club_id", texte(formData, "club_id")).eq("jour", texte(formData, "jour")).select("jour");
  if (error) return { erreur: messageErreur(error) };
  if (!data?.length) return { erreur: "Vous n'avez pas les droits pour cette opération." };
  rafraichir();
  return {};
}
