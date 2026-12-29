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

/**
 * Secondes à attendre si Supabase refuse parce qu'un e-mail d'activation vient déjà de partir à cette adresse,
 * sinon null. Le même code sert aussi à la limite d'e-mails par heure de toute l'appli : seul le texte les distingue.
 */
export function attenteAvantNouvelEmail(code: string | undefined, detail: string): number | null {
  const secondes = /after (\d+) seconds?/.exec(detail)?.[1];
  return code === "over_email_send_rate_limit" && secondes ? Number(secondes) : null;
}

/** Message en français quand Supabase refuse une création de compte. */
export function refusCreationCompte(code: string | undefined): string {
  switch (code) {
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Beaucoup de personnes s'inscrivent en ce moment. Votre compte n'est pas encore créé : réessayez un peu plus tard.";
    case "user_already_exists":
    case "email_exists":
      return "Un compte existe déjà avec cet e-mail. Connectez-vous.";
    case "weak_password":
      return "Ce mot de passe est trop simple. Choisissez-en un autre.";
    case "email_address_invalid":
    case "validation_failed":
      return "Cette adresse e-mail n'est pas acceptée. Vérifiez-la.";
    default:
      return "La création du compte a échoué. Vérifiez l'adresse e-mail, puis réessayez. Si cela continue, adressez-vous à l'accueil de votre club.";
  }
}
