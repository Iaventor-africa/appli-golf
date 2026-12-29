"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { lireMontant, planifierCotisations, type ModePaiement, type NatureSomme } from "@/lib/cotisations";
import { JOURS_GREEN_FEE, LIBELLES_JOURS, RUBRIQUES } from "@/lib/tarifs-jeu";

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
    p_formule: texte(formData, "formule") || null,
    p_titulaire: texte(formData, "titulaire_id") || null,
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

const NATURES: NatureSomme[] = ["cotisation", "droit_entree"];

/**
 * Enregistre les formules d'une saison. Chaque ligne i porte formule_id_i (vide pour une nouvelle),
 * nature_i, libelle_i et montant_i ; une ligne existante dont le libellé est vidé est supprimée.
 */
export async function enregistrerFormules(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const saison = Number(texte(formData, "saison"));
  const nombre = Number(texte(formData, "nombre_lignes"));
  const aGarder = [];
  const aSupprimer: string[] = [];
  for (let i = 0; i < nombre; i++) {
    const id = texte(formData, `formule_id_${i}`);
    const libelle = texte(formData, `libelle_${i}`);
    const saisie = texte(formData, `montant_${i}`);
    const nature = parmi(texte(formData, `nature_${i}`), NATURES) ?? "cotisation";
    if (!libelle) { if (id) aSupprimer.push(id); continue; }
    const montant = saisie === "0" ? 0 : lireMontant(saisie);
    if (montant === null) return { erreur: `Montant illisible pour « ${libelle} » : « ${saisie} ».` };
    aGarder.push({ ...(id ? { id } : {}), club_id: clubId, saison, nature, libelle, montant, ordre: i });
  }

  const supabase = await createClient();
  if (aSupprimer.length) {
    const { error } = await supabase.from("formules_cotisation").delete().in("id", aSupprimer).eq("club_id", clubId);
    if (error) return { erreur: messageErreur(error) };
  }
  for (const ligne of aGarder) {
    const { error } = "id" in ligne
      ? await supabase.from("formules_cotisation").update(ligne).eq("id", ligne.id).eq("club_id", clubId)
      : await supabase.from("formules_cotisation").insert(ligne);
    if (error) {
      return { erreur: error.code === "23505" ? `Le libellé « ${ligne.libelle} » est en double.` : messageErreur(error) };
    }
  }
  rafraichir(clubId);
  return { message: `Tarifs ${saison} enregistrés.` };
}

/** Recopie les formules de la saison précédente dans une saison qui n'en a pas encore. */
export async function copierFormules(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const saison = Number(texte(formData, "saison"));
  const supabase = await createClient();
  const { data, error } = await supabase.from("formules_cotisation")
    .select("nature, libelle, montant, ordre").eq("club_id", clubId).eq("saison", saison - 1);
  if (error) return { erreur: messageErreur(error) };
  if (!data?.length) return { erreur: `Aucun tarif en ${saison - 1} à recopier.` };
  const { error: e2 } = await supabase.from("formules_cotisation")
    .upsert(data.map((f) => ({ ...f, club_id: clubId, saison })), {
      onConflict: "club_id,saison,nature,libelle", ignoreDuplicates: true,
    });
  if (e2) return { erreur: messageErreur(e2) };
  rafraichir(clubId);
  return { message: `Tarifs ${saison - 1} recopiés dans ${saison}. Ajustez les montants si besoin.` };
}

/**
 * Enregistre les tarifs de jeu d'une saison. Chaque ligne i porte tarif_id_i (vide pour une nouvelle),
 * rubrique_i, jours_i (green fee seulement), libelle_i et montant_i ; une ligne existante dont le libellé est vidé est supprimée.
 */
export async function enregistrerTarifsJeu(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const saison = Number(texte(formData, "saison"));
  const nombre = Number(texte(formData, "nombre_lignes"));
  const aGarder = [];
  const aSupprimer: string[] = [];
  for (let i = 0; i < nombre; i++) {
    const id = texte(formData, `tarif_id_${i}`);
    const libelle = texte(formData, `libelle_${i}`);
    const saisie = texte(formData, `montant_${i}`);
    if (!libelle) { if (id) aSupprimer.push(id); continue; }
    const rubrique = parmi(texte(formData, `rubrique_${i}`), RUBRIQUES);
    if (!rubrique) return { erreur: `Choisissez une rubrique pour « ${libelle} ».` };
    const montant = saisie === "0" ? 0 : lireMontant(saisie);
    if (montant === null) return { erreur: `Montant illisible pour « ${libelle} » : « ${saisie} ».` };
    aGarder.push({
      ...(id ? { id } : {}), club_id: clubId, saison, rubrique, libelle, montant, ordre: i,
      jours: rubrique === "green_fee" ? parmi(texte(formData, `jours_${i}`), JOURS_GREEN_FEE) : null,
    });
  }

  for (const jours of JOURS_GREEN_FEE) {
    if (aGarder.filter((l) => l.jours === jours).length > 1) {
      return { erreur: `Un seul green fee peut s'appliquer à « ${LIBELLES_JOURS[jours]} ».` };
    }
  }

  const supabase = await createClient();
  if (aSupprimer.length) {
    const { error } = await supabase.from("tarifs_jeu").delete().in("id", aSupprimer).eq("club_id", clubId);
    if (error) return { erreur: messageErreur(error) };
  }
  for (const ligne of aGarder) {
    const { error } = "id" in ligne
      ? await supabase.from("tarifs_jeu").update(ligne).eq("id", ligne.id).eq("club_id", clubId)
      : await supabase.from("tarifs_jeu").insert(ligne);
    if (error?.message.includes("tarifs_jeu_un_par_jours")) {
      return { erreur: `« ${ligne.libelle} » reprend les jours d'une autre ligne : videz « S'applique » sur les deux, enregistrez, puis choisissez à nouveau.` };
    }
    if (error) {
      return { erreur: error.code === "23505" ? `Le libellé « ${ligne.libelle} » est en double.` : messageErreur(error) };
    }
  }
  rafraichir(clubId);
  revalidatePath("/tarifs");
  return { message: `Tarifs de jeu ${saison} enregistrés.` };
}

/** Recopie les tarifs de jeu de la saison précédente dans une saison qui n'en a pas encore. */
export async function copierTarifsJeu(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const saison = Number(texte(formData, "saison"));
  const supabase = await createClient();
  const { data, error } = await supabase.from("tarifs_jeu")
    .select("rubrique, libelle, montant, ordre, jours").eq("club_id", clubId).eq("saison", saison - 1);
  if (error) return { erreur: messageErreur(error) };
  if (!data?.length) return { erreur: `Aucun tarif de jeu en ${saison - 1} à recopier.` };
  const { error: e2 } = await supabase.from("tarifs_jeu")
    .upsert(data.map((t) => ({ ...t, club_id: clubId, saison })), {
      onConflict: "club_id,saison,rubrique,libelle", ignoreDuplicates: true,
    });
  if (e2) return { erreur: messageErreur(e2) };
  rafraichir(clubId);
  revalidatePath("/tarifs");
  return { message: `Tarifs de jeu ${saison - 1} recopiés dans ${saison}. Ajustez les montants si besoin.` };
}

/** Dernier jour où une cotisation non réglée n'est pas en retard ; vide = aucun retard signalé. */
export async function enregistrerFinGrace(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const jour = texte(formData, "fin_grace_cotisation") || null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("clubs").update({ fin_grace_cotisation: jour }).eq("id", clubId).select("id");
  if (error) return { erreur: messageErreur(error) };
  if (!data?.length) return { erreur: "Vous n'avez pas les droits pour cette opération." };
  revalidatePath(`/club/${clubId}`, "layout");
  revalidatePath("/compte");
  return { message: jour ? "Date enregistrée." : "Période de grâce retirée." };
}

/** Crée la cotisation de la saison pour chaque membre actif titulaire qui n'en a pas, au tarif de sa formule. */
export async function genererCotisations(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const saison = Number(texte(formData, "saison"));
  const supabase = await createClient();
  const [{ data: formules, error: e1 }, { data: adhesions, error: e2 }] = await Promise.all([
    supabase.from("formules_cotisation").select("libelle, montant")
      .eq("club_id", clubId).eq("saison", saison).eq("nature", "cotisation"),
    supabase.from("adhesions").select("joueur_id, statut, formule, titulaire_id").eq("club_id", clubId),
  ]);
  if (e1 || e2) return { erreur: messageErreur((e1 ?? e2)!) };
  if (!formules?.length) return { erreur: `Aucun tarif n'est fixé pour ${saison}. L'administrateur les saisit dans la page Administration.` };

  const plan = planifierCotisations(adhesions ?? [], formules);
  const { data, error } = await supabase.from("cotisations")
    .upsert(plan.lignes.map((l) => ({ ...l, club_id: clubId, saison, nature: "cotisation" as const })), {
      onConflict: "club_id,joueur_id,saison,nature", ignoreDuplicates: true,
    }).select("id");
  if (error) return { erreur: messageErreur(error) };
  rafraichir(clubId);
  const creees = data?.length ?? 0;
  const s = (n: number) => (n > 1 ? "s" : "");
  return {
    message: `${creees} cotisation${s(creees)} créée${s(creees)}.`
      + (plan.sansTarif.length ? ` ${plan.sansTarif.length} membre${s(plan.sansTarif.length)} sans formule tarifée : complétez leur fiche.` : ""),
  };
}

/** Ajoute à un membre le droit d'entrée choisi, pour la saison en cours. */
export async function ajouterDroitEntree(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const clubId = texte(formData, "club_id");
  const supabase = await createClient();
  const { data: formule } = await supabase.from("formules_cotisation").select("libelle, montant, saison")
    .eq("id", texte(formData, "formule_id")).eq("club_id", clubId).eq("nature", "droit_entree").maybeSingle();
  if (!formule) return { erreur: "Choisissez un droit d'entrée." };
  const { error } = await supabase.from("cotisations").insert({
    club_id: clubId, joueur_id: texte(formData, "joueur_id"), saison: formule.saison,
    nature: "droit_entree", libelle: formule.libelle, montant_du: formule.montant,
  });
  if (error) {
    return { erreur: error.code === "23505" ? `Ce membre a déjà un droit d'entrée en ${formule.saison}.` : messageErreur(error) };
  }
  rafraichir(clubId);
  return { message: "Droit d'entrée ajouté." };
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
