"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { lireMontant, type ModePaiement } from "@/lib/cotisations";

export type EtatAction = { erreur?: string; message?: string };

const CATEGORIES = ["membre", "junior", "corporate", "invite"] as const;
const STATUTS = ["actif", "suspendu"] as const;
const MODES: ModePaiement[] = ["especes", "carte", "mobile_money", "virement"];

function texte(formData: FormData, nom: string): string {
  return String(formData.get(nom) ?? "").trim();
}

function parmi<T extends string>(valeur: string, admis: readonly T[]): T | null {
  return (admis as readonly string[]).includes(valeur) ? (valeur as T) : null;
}

/** Les fonctions de la base renvoient des messages en français pour les refus attendus. */
function messageErreur(error: PostgrestError): string {
  if (error.message.includes("row-level security")) return "Vous n'avez pas les droits pour cette opération.";
  if (["42501", "22023", "23505", "P0002"].includes(error.code)) return error.message;
  return "L'enregistrement a échoué. Réessayez, ou prévenez l'administrateur.";
}

function rafraichir(clubId: string) {
  revalidatePath(`/club/${clubId}`, "layout");
}

function lireFicheMembre(formData: FormData) {
  return {
    p_prenom: texte(formData, "prenom"),
    p_nom: texte(formData, "nom"),
    p_telephone: texte(formData, "telephone"),
    p_email: texte(formData, "email"),
    p_date_naissance: texte(formData, "date_naissance") || null,
    p_categorie: parmi(texte(formData, "categorie"), CATEGORIES),
  };
}

export async function ajouterMembre(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const fiche = lireFicheMembre(formData);
  if (!fiche.p_prenom || !fiche.p_nom) return { erreur: "Le prénom et le nom sont obligatoires." };
  if (!fiche.p_categorie) return { erreur: "Choisissez une catégorie." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("creer_membre", { club: clubId, ...fiche });
  if (error) return { erreur: messageErreur(error) };
  rafraichir(clubId);
  redirect(`/club/${clubId}/membres/${data}`);
}

export async function modifierMembre(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const fiche = lireFicheMembre(formData);
  const statut = parmi(texte(formData, "statut"), STATUTS);
  if (!fiche.p_prenom || !fiche.p_nom) return { erreur: "Le prénom et le nom sont obligatoires." };
  if (!fiche.p_categorie || !statut) return { erreur: "Choisissez une catégorie et un statut." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("modifier_membre", {
    club: clubId, joueur: texte(formData, "joueur_id"), ...fiche, p_statut: statut, p_motif: texte(formData, "motif"),
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir(clubId);
  return { message: "Fiche enregistrée." };
}

export async function enregistrerTarifs(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const saison = Number(texte(formData, "saison"));
  const lignes = [];
  for (const categorie of CATEGORIES) {
    const saisie = texte(formData, `tarif_${categorie}`);
    if (!saisie) continue;
    const montant = saisie === "0" ? 0 : lireMontant(saisie);
    if (montant === null) return { erreur: `Montant illisible pour la catégorie ${categorie} : « ${saisie} ».` };
    lignes.push({ club_id: clubId, saison, categorie, montant });
  }
  if (lignes.length === 0) return { erreur: "Renseignez au moins un tarif." };

  const supabase = await createClient();
  const { error } = await supabase.from("tarifs_cotisation").upsert(lignes);
  if (error) return { erreur: messageErreur(error) };
  rafraichir(clubId);
  return { message: `Tarifs ${saison} enregistrés.` };
}

/** Crée la cotisation de la saison pour chaque membre actif qui n'en a pas, au tarif de sa catégorie. */
export async function genererCotisations(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const saison = Number(texte(formData, "saison"));
  const supabase = await createClient();
  const [{ data: tarifs, error: e1 }, { data: adhesions, error: e2 }] = await Promise.all([
    supabase.from("tarifs_cotisation").select("categorie, montant").eq("club_id", clubId).eq("saison", saison),
    supabase.from("adhesions").select("joueur_id, categorie").eq("club_id", clubId).eq("statut", "actif"),
  ]);
  if (e1 || e2) return { erreur: messageErreur((e1 ?? e2)!) };
  if (!tarifs?.length) return { erreur: `Aucun tarif n'est fixé pour ${saison}. L'administrateur les saisit dans la page Administration.` };

  const prix = new Map(tarifs.map((t) => [t.categorie, t.montant]));
  const lignes = (adhesions ?? [])
    .filter((a) => prix.has(a.categorie))
    .map((a) => ({ club_id: clubId, joueur_id: a.joueur_id, saison, montant_du: prix.get(a.categorie)! }));
  const sansTarif = (adhesions ?? []).length - lignes.length;

  const { data, error } = await supabase.from("cotisations")
    .upsert(lignes, { onConflict: "club_id,joueur_id,saison", ignoreDuplicates: true }).select("id");
  if (error) return { erreur: messageErreur(error) };
  rafraichir(clubId);
  const creees = data?.length ?? 0;
  return {
    message: `${creees} cotisation${creees > 1 ? "s" : ""} créée${creees > 1 ? "s" : ""}.`
      + (sansTarif ? ` ${sansTarif} membre${sansTarif > 1 ? "s" : ""} sans tarif pour sa catégorie.` : ""),
  };
}

export async function enregistrerPaiement(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const montant = lireMontant(texte(formData, "montant"));
  const mode = parmi(texte(formData, "mode"), MODES);
  if (montant === null) return { erreur: "Saisissez un montant en FCFA, sans décimales." };
  if (!mode) return { erreur: "Choisissez le mode de paiement." };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const { data: moi } = await supabase.from("joueurs").select("id").eq("compte_id", claims?.claims.sub ?? "").maybeSingle();
  if (!moi) return { erreur: "Votre compte n'a pas de fiche joueur." };

  const { error } = await supabase.from("paiements_cotisation").insert({
    cotisation_id: texte(formData, "cotisation_id"), club_id: clubId, montant, mode,
    recu_le: texte(formData, "recu_le") || undefined, saisi_par: moi.id,
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir(clubId);
  return { message: "Paiement enregistré." };
}

export async function annulerPaiement(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const motif = texte(formData, "motif");
  if (!motif) return { erreur: "Le motif de l'annulation est obligatoire." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("annuler_paiement_cotisation", {
    paiement: Number(texte(formData, "paiement_id")), p_motif: motif,
  });
  if (error) return { erreur: messageErreur(error) };
  rafraichir(clubId);
  return { message: "Paiement annulé." };
}
