"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { EtatDepart as Etat } from "./actions-departs";

function texte(formData: FormData, nom: string): string {
  return String(formData.get(nom) ?? "").trim();
}

function messageErreur(error: PostgrestError): string {
  if (error.message.includes("row-level security")) return "Vous n'avez pas les droits pour cette opération.";
  if (["42501", "22023", "23505", "23514", "P0002"].includes(error.code)) return error.message;
  return "L'opération a échoué. Réessayez, ou prévenez le secrétariat.";
}

function rafraichir() {
  revalidatePath("/", "layout");
}

async function monJoueurId(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.auth.getClaims();
  const { data: fiche } = await supabase.from("joueurs").select("id").eq("compte_id", data?.claims.sub ?? "").maybeSingle();
  return fiche?.id ?? null;
}

export async function creerCompetition(_etat: Etat, formData: FormData): Promise<Etat> {
  const clubId = texte(formData, "club_id");
  const champs = {
    club_id: clubId,
    nom: texte(formData, "nom"),
    jour: texte(formData, "jour"),
    parcours_id: texte(formData, "parcours_id"),
    formule: texte(formData, "formule"),
    pourcentage_index: Number(texte(formData, "pourcentage_index") || 100),
    date_limite_inscription: texte(formData, "date_limite_inscription"),
    droit_jeu: Number(texte(formData, "droit_jeu").replace(/\s/g, "") || 0),
    heure_premier_depart: texte(formData, "heure_premier_depart") || "08:00",
    taille_parties: Number(texte(formData, "taille_parties") || 4),
  };
  if (!champs.nom || !champs.jour || !champs.parcours_id || !champs.date_limite_inscription) {
    return { erreur: "Nom, date, parcours et date limite d'inscription sont obligatoires." };
  }
  if (champs.date_limite_inscription > champs.jour) return { erreur: "La date limite doit précéder la compétition." };
  if (!Number.isInteger(champs.droit_jeu) || champs.droit_jeu < 0) return { erreur: "Droit de jeu : un montant en FCFA, sans décimales." };
  const supabase = await createClient();
  const cree_par = await monJoueurId(supabase);
  if (!cree_par) return { erreur: "Votre compte n'a pas de fiche joueur." };
  const { data, error } = await supabase.from("competitions").insert({ ...champs, cree_par }).select("id").single();
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  redirect(`/club/${clubId}/competitions/${data.id}`);
}

export async function changerStatutCompetition(_etat: Etat, formData: FormData): Promise<Etat> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("competitions").update({ statut: texte(formData, "statut") })
    .eq("id", texte(formData, "competition_id")).select("id");
  if (error) return { erreur: messageErreur(error) };
  if (!data?.length) return { erreur: "Vous n'avez pas les droits pour cette opération." };
  rafraichir();
  return { message: "Statut mis à jour." };
}

export async function inscrireCompetition(_etat: Etat, formData: FormData): Promise<Etat> {
  const supabase = await createClient();
  const joueur = texte(formData, "joueur_id");
  const { error } = await supabase.rpc("inscrire_competition", {
    competition: texte(formData, "competition_id"), p_joueur: joueur || null,
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Inscription enregistrée." };
}

/** Inscrit une équipe, ou un joueur sans fiche au club, par son nom (personnel du club). */
export async function inscrireNomCompetition(_etat: Etat, formData: FormData): Promise<Etat> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("inscrire_nom_competition", {
    competition: texte(formData, "competition_id"), p_nom: texte(formData, "nom"),
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Inscription enregistrée." };
}

/** Change le nom d'une équipe ou d'un joueur sans fiche, par exemple pour ajouter les noms des joueurs. */
export async function renommerInscrit(_etat: Etat, formData: FormData): Promise<Etat> {
  const nom = texte(formData, "nom");
  if (!nom || nom.length > 60) return { erreur: "Indiquez un nom de 60 caractères au plus." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("inscriptions_competition").update({ nom_libre: nom })
    .eq("id", texte(formData, "inscription_id")).is("joueur_id", null).select("id");
  if (error) return { erreur: error.code === "23505" ? "Ce nom est déjà inscrit." : messageErreur(error) };
  if (!data?.length) return { erreur: "Vous n'avez pas les droits pour cette opération." };
  rafraichir();
  return { message: "Nom modifié." };
}

/** Index de jeu d'un inscrit pour cette compétition seulement (tracé au journal) ; l'index du club ne change pas. */
export async function fixerIndexJeu(_etat: Etat, formData: FormData): Promise<Etat> {
  const saisie = texte(formData, "index_jeu");
  const index = Number(saisie);
  if (!saisie || !Number.isInteger(index) || index < 0 || index > 54) return { erreur: "Un nombre entier entre 0 et 54." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("fixer_index_jeu", { inscription: texte(formData, "inscription_id"), p_index: index });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Index modifié." };
}

export async function desinscrireCompetition(_etat: Etat, formData: FormData): Promise<Etat> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("desinscrire_competition", { inscription: texte(formData, "inscription_id") });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Désinscription enregistrée." };
}

export async function tirerDeparts(_etat: Etat, formData: FormData): Promise<Etat> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tirer_departs", {
    competition: texte(formData, "competition_id"), methode: texte(formData, "methode"),
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: `Tirage fait pour ${data ?? 0} joueurs. Ajustez si besoin, puis publiez.` };
}

export async function publierTirage(_etat: Etat, formData: FormData): Promise<Etat> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("publier_tirage", { competition: texte(formData, "competition_id") });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Départs publiés : les créneaux sont bloqués sur la feuille de départs et la saisie des cartes est ouverte." };
}

/** Ajustement manuel d'un départ après le tirage. */
export async function modifierDepartCompetition(_etat: Etat, formData: FormData): Promise<Etat> {
  const heure = texte(formData, "heure_depart");
  const supabase = await createClient();
  const { data, error } = await supabase.from("inscriptions_competition")
    .update({ heure_depart: heure || null, ordre: Number(texte(formData, "ordre")) || null })
    .eq("id", texte(formData, "inscription_id")).select("id");
  if (error) return { erreur: messageErreur(error) };
  if (!data?.length) return { erreur: "Vous n'avez pas les droits pour cette opération." };
  rafraichir();
  return { message: "Départ modifié." };
}

export async function basculerDroitPaye(_etat: Etat, formData: FormData): Promise<Etat> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("inscriptions_competition")
    .update({ droit_paye: texte(formData, "droit_paye") === "oui" })
    .eq("id", texte(formData, "inscription_id")).select("id");
  if (error) return { erreur: messageErreur(error) };
  if (!data?.length) return { erreur: "Vous n'avez pas les droits pour cette opération." };
  rafraichir();
  return {};
}

/** Enregistre les scores saisis trou par trou (champs coups_1 … coups_18 ; vide = effacé). */
export async function enregistrerCarte(_etat: Etat, formData: FormData): Promise<Etat> {
  const inscription = texte(formData, "inscription_id");
  const nb = Number(texte(formData, "nb_trous"));
  const supabase = await createClient();
  let modifies = 0;
  for (let trou = 1; trou <= nb; trou++) {
    const saisie = texte(formData, `coups_${trou}`);
    const avant = texte(formData, `avant_${trou}`);
    if (saisie === avant) continue;
    const coups = saisie === "" ? null : Number(saisie);
    if (coups !== null && (!Number.isInteger(coups) || coups < 1 || coups > 20)) {
      return { erreur: `Trou ${trou} : un nombre de coups entre 1 et 20.` };
    }
    const { error } = await supabase.rpc("saisir_score", { inscription, p_trou: trou, p_coups: coups });
    if (error) return { erreur: `Trou ${trou} : ${messageErreur(error)}` };
    modifies++;
  }
  rafraichir();
  return { message: modifies ? `Carte enregistrée (${modifies} trou${modifies > 1 ? "s" : ""}).` : "Aucun changement." };
}

export async function signerCarte(_etat: Etat, formData: FormData): Promise<Etat> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("signer_carte", { inscription: texte(formData, "inscription_id") });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Carte contresignée." };
}

export async function validerCarte(_etat: Etat, formData: FormData): Promise<Etat> {
  const valider = texte(formData, "valider") === "oui";
  const supabase = await createClient();
  const { error } = await supabase.rpc("valider_carte", {
    inscription: texte(formData, "inscription_id"), valider, p_motif: texte(formData, "motif") || null,
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: valider ? "Carte validée." : "Carte renvoyée en saisie." };
}

/** Parcours : nom, nombre de trous, par et ordre de difficulté de chaque trou (administrateur du club). */
export async function enregistrerParcours(_etat: Etat, formData: FormData): Promise<Etat> {
  const clubId = texte(formData, "club_id");
  const nom = texte(formData, "nom");
  const nb = Number(texte(formData, "nb_trous"));
  if (!nom || !Number.isInteger(nb) || nb < 1 || nb > 18) return { erreur: "Donnez un nom et un nombre de trous entre 1 et 18." };
  const trous = [];
  for (let n = 1; n <= nb; n++) {
    const par = Number(texte(formData, `par_${n}`));
    const ordre = Number(texte(formData, `ordre_${n}`));
    if (![3, 4, 5, 6].includes(par)) return { erreur: `Trou ${n} : par entre 3 et 6.` };
    if (!Number.isInteger(ordre) || ordre < 1 || ordre > nb) return { erreur: `Trou ${n} : difficulté entre 1 et ${nb}.` };
    trous.push({ numero: n, par, ordre_difficulte: ordre });
  }
  if (new Set(trous.map((t) => t.ordre_difficulte)).size !== nb) {
    return { erreur: `Chaque difficulté de 1 à ${nb} doit être utilisée une seule fois.` };
  }
  const supabase = await createClient();
  let parcoursId = texte(formData, "parcours_id");
  if (parcoursId) {
    const { error } = await supabase.from("parcours").update({ nom, nb_trous: nb }).eq("id", parcoursId).eq("club_id", clubId);
    if (error) return { erreur: messageErreur(error) };
  } else {
    const { data, error } = await supabase.from("parcours").insert({ club_id: clubId, nom, nb_trous: nb }).select("id").single();
    if (error) return { erreur: error.code === "23505" ? "Un parcours porte déjà ce nom." : messageErreur(error) };
    parcoursId = data.id;
  }
  // Remplacement complet des trous (l'unicité de la difficulté empêche une mise à jour trou par trou).
  const { error: e1 } = await supabase.from("trous").delete().eq("parcours_id", parcoursId);
  if (e1) return { erreur: messageErreur(e1) };
  const { error: e2 } = await supabase.from("trous").insert(trous.map((t) => ({ ...t, parcours_id: parcoursId })));
  if (e2) return { erreur: messageErreur(e2) };
  rafraichir();
  return { message: "Parcours enregistré." };
}

/** Carte sur téléphone : les coups d'un trou pour les joueurs de la partie. */
export async function enregistrerTrou(trou: number, saisies: { inscription: string; coups: number }[]): Promise<Etat> {
  if (!Number.isInteger(trou) || trou < 1 || trou > 18) return { erreur: "Trou inexistant." };
  const supabase = await createClient();
  for (const s of saisies) {
    if (!Number.isInteger(s.coups) || s.coups < 1 || s.coups > 20) return { erreur: "Un nombre de coups entre 1 et 20." };
    const { error } = await supabase.rpc("saisir_score", { inscription: s.inscription, p_trou: trou, p_coups: s.coups });
    if (error) return { erreur: messageErreur(error) };
  }
  rafraichir();
  return {};
}

/** Ferme ou rouvre la carte en ligne des équipes (adresse spéciale, sans compte). */
export async function basculerCartesEnLigne(_etat: Etat, formData: FormData): Promise<Etat> {
  const ouvert = texte(formData, "ouvert") === "oui";
  const supabase = await createClient();
  const { error } = await supabase.rpc("basculer_cartes_en_ligne", { competition: texte(formData, "competition_id"), p_ouvert: ouvert });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: ouvert ? "Carte en ligne ouverte." : "Carte en ligne fermée." };
}

export type LigneJoueurEquipe = { id?: string; nom: string; handicap: number | null; equipe_id: string | null };

/** Liste des joueurs d'une compétition par équipes : nom, handicap et équipe, enregistrés en une fois. */
export async function enregistrerJoueursEquipes(competitionId: string, joueurs: LigneJoueurEquipe[]): Promise<Etat> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("enregistrer_joueurs_equipes", { competition: competitionId, p_joueurs: joueurs });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Enregistré." };
}

export async function retirerJoueurEquipe(joueurId: string): Promise<Etat> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("retirer_joueur_equipe", { joueur: joueurId });
  if (error) return { erreur: messageErreur(error) };
  rafraichir();
  return { message: "Joueur retiré." };
}
