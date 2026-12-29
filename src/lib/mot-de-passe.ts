// Règles du mot de passe, en fonctions pures (testées).
import { DOMAINE_IDENTIFIANTS } from "./roles.ts";

export const LONGUEUR_MIN = 8;

/** Message d'erreur si le nouveau mot de passe ne convient pas, sinon null. */
export function refusNouveauMotDePasse(nouveau: string, confirmation: string): string | null {
  if (nouveau.length < LONGUEUR_MIN) return `Le mot de passe doit faire au moins ${LONGUEUR_MIN} caractères.`;
  if (nouveau !== confirmation) return "Les deux mots de passe sont différents.";
  return null;
}

/** Un compte à simple identifiant n'a pas de boîte e-mail : aucun lien ne peut lui parvenir. */
export function compteSansEmail(adresse: string): boolean {
  return adresse.toLowerCase().endsWith(`@${DOMAINE_IDENTIFIANTS}`);
}

const DUREE_LIEN_S = 3600;

/**
 * Vrai si la session vient d'un lien reçu par e-mail il y a moins d'une heure : la personne a prouvé
 * qu'elle tient la boîte e-mail, on ne lui demande pas l'ancien mot de passe. « amr » est la liste
 * des preuves de connexion inscrite par Supabase dans le jeton.
 */
export function vientDUnLienEmail(amr: unknown, maintenantS: number): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some((p) =>
    p && typeof p === "object" && ["recovery", "otp"].includes(p.method)
    && typeof p.timestamp === "number" && maintenantS - p.timestamp < DUREE_LIEN_S);
}
