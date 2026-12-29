// Messages de la création de compte, en fonctions pures (testées).
import { LONGUEUR_MIN } from "./mot-de-passe.ts";

/** Cookie qui garde la page demandée pendant que la personne confirme son e-mail. */
export const COOKIE_RETOUR = "retour_inscription";
export const DUREE_RETOUR_S = 24 * 3600;

/** Attente avant de pouvoir redemander le lien de confirmation. */
export const DELAI_RENVOI_S = 60;

/** Refus de Supabase à l'inscription ou au renvoi du lien, en français ; jamais le texte anglais d'origine. */
export function messageRefusCompte(code: string | undefined): string {
  switch (code) {
    case "user_already_exists":
    case "email_exists":
      return "Un compte existe déjà avec cet e-mail. Connectez-vous, ou choisissez un nouveau mot de passe.";
    case "weak_password":
      return `Ce mot de passe est trop simple. Prenez au moins ${LONGUEUR_MIN} caractères, avec des majuscules, des chiffres et un signe.`;
    case "email_address_invalid":
    case "validation_failed":
      return "Cette adresse e-mail n'est pas valide. Vérifiez-la.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Trop de demandes en peu de temps. Patientez quelques minutes, puis réessayez.";
    case "email_address_not_authorized":
      return "L'e-mail de confirmation n'a pas pu être envoyé à cette adresse. Adressez-vous à l'accueil de votre club.";
    case "signup_disabled":
      return "La création de compte est fermée pour l'instant. Adressez-vous à l'accueil de votre club.";
    default:
      return "L'opération a échoué. Réessayez dans quelques minutes, ou adressez-vous à l'accueil de votre club.";
  }
}
