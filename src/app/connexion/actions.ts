"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { exigerConnexion } from "@/lib/auth";
import { attenteAvantNouvelEmail, compteSansEmail, refusCreationCompte, refusNouveauMotDePasse } from "@/lib/mot-de-passe";
import { COOKIE_RETOUR, adresseDeConnexion, cheminDeRetour } from "@/lib/roles";

export type EtatFormulaire = { erreur?: string; message?: string };
/** « envoyeA » : l'e-mail d'activation est parti. « attente » : il était déjà parti, secondes avant de pouvoir le renvoyer. */
export type EtatInscription = { erreur?: string; envoyeA?: string; attente?: number };

function texte(formData: FormData, champ: string): string {
  return String(formData.get(champ) ?? "").trim();
}

/** Garde la page demandée jusqu'à l'ouverture du lien d'activation, dans le même navigateur. */
async function retenirRetour(retour: string) {
  (await cookies()).set(COOKIE_RETOUR, retour, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/auth", maxAge: 24 * 3600,
  });
}

/** « envoyeA » : le compte existe mais son adresse n'est pas encore confirmée. */
export async function seConnecter(_etat: EtatInscription, formData: FormData): Promise<EtatInscription> {
  const saisie = texte(formData, "email");
  const motDePasse = String(formData.get("mot_de_passe") ?? "");
  if (!saisie || !motDePasse) return { erreur: "Renseignez l'e-mail ou l'identifiant, et le mot de passe." };
  const email = adresseDeConnexion(saisie);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: motDePasse });
  if (error) {
    if (error.code !== "email_not_confirmed") return { erreur: "Identifiant ou mot de passe incorrect." };
    await retenirRetour(cheminDeRetour(formData.get("retour")));
    return { envoyeA: email };
  }
  redirect(cheminDeRetour(formData.get("retour")));
}

export async function creerCompte(_etat: EtatInscription, formData: FormData): Promise<EtatInscription> {
  const prenom = texte(formData, "prenom");
  const nom = texte(formData, "nom");
  const telephone = texte(formData, "telephone");
  const email = texte(formData, "email");
  const motDePasse = String(formData.get("mot_de_passe") ?? "");
  const retour = cheminDeRetour(formData.get("retour"));

  if (!prenom || !nom || !email) return { erreur: "Prénom, nom et e-mail sont obligatoires." };
  if (motDePasse.length < 8) return { erreur: "Le mot de passe doit faire au moins 8 caractères." };

  const origine = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: motDePasse,
    options: {
      data: { prenom, nom, telephone },
      emailRedirectTo: `${origine}/auth/confirmer`,
    },
  });
  if (error) {
    const attente = attenteAvantNouvelEmail(error.code, error.message);
    if (attente !== null) {
      await retenirRetour(retour);
      return { envoyeA: email, attente };
    }
    console.error("Création de compte refusée :", error.code, error.message);
    return { erreur: refusCreationCompte(error.code) };
  }
  if (data.session) redirect(retour);
  await retenirRetour(retour);
  return { envoyeA: email };
}

/** Renvoie l'e-mail d'activation. La réponse ne dit pas si un compte existe avec cette adresse. */
export async function renvoyerActivation(_etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const email = texte(formData, "email");
  if (!email) return { erreur: "Indiquez votre e-mail." };
  const origine = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${origine}/auth/confirmer` } });
  if (error) {
    const attente = attenteAvantNouvelEmail(error.code, error.message);
    if (attente !== null) return { erreur: `Un e-mail vient déjà de partir. Réessayez dans ${attente} s.` };
    console.error("Renvoi de l'e-mail d'activation refusé :", error.code, error.message);
    return { erreur: "L'e-mail n'a pas pu être envoyé. Réessayez un peu plus tard, ou adressez-vous à l'accueil de votre club." };
  }
  return { message: "Si cette adresse attend une activation, un nouvel e-mail vient de partir." };
}

/** Envoie le lien de réinitialisation. La réponse ne dit pas si un compte existe avec cette adresse. */
export async function demanderNouveauMotDePasse(_etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const saisie = texte(formData, "email");
  if (!saisie) return { erreur: "Indiquez l'e-mail de votre compte." };
  const email = adresseDeConnexion(saisie);
  if (compteSansEmail(email)) {
    return { erreur: "Un compte à simple identifiant n'a pas d'e-mail : demandez un nouveau mot de passe à l'administrateur de l'appli." };
  }
  const origine = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origine}/auth/confirmer` });
  if (error) {
    console.error("Envoi du lien de mot de passe refusé :", error.code, error.message);
    return {
      erreur: error.code === "over_email_send_rate_limit"
        ? "Trop de demandes en peu de temps. Patientez quelques minutes, puis réessayez."
        : "L'e-mail n'a pas pu être envoyé. Vérifiez l'adresse, ou adressez-vous à l'accueil de votre club.",
    };
  }
  return { message: "Si un compte existe avec cet e-mail, le lien vient de partir. Regardez aussi dans les courriers indésirables." };
}

/** Change le mot de passe du compte connecté. L'actuel est exigé, sauf juste après un lien reçu par e-mail. */
export async function changerMotDePasse(_etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const { email, parLienEmail } = await exigerConnexion("/compte/mot-de-passe");
  const nouveau = String(formData.get("nouveau") ?? "");
  const refus = refusNouveauMotDePasse(nouveau, String(formData.get("confirmation") ?? ""));
  if (refus) return { erreur: refus };

  const supabase = await createClient();
  if (!parLienEmail) {
    const { error } = await supabase.auth.signInWithPassword({ email: email ?? "", password: String(formData.get("actuel") ?? "") });
    if (error) {
      return { erreur: error.code === "invalid_credentials" ? "Le mot de passe actuel est incorrect." : "Vérification impossible. Réessayez dans quelques minutes." };
    }
  }
  const { error } = await supabase.auth.updateUser({ password: nouveau });
  if (error) {
    if (error.code === "same_password") return { erreur: "Choisissez un mot de passe différent de l'ancien." };
    if (error.code === "weak_password") return { erreur: "Ce mot de passe est trop simple. Choisissez-en un autre." };
    console.error("Changement de mot de passe refusé :", error.code, error.message);
    return { erreur: "Le changement a échoué. Réessayez." };
  }
  // Un mot de passe changé ferme les autres appareils, au cas où quelqu'un d'autre serait connecté.
  await supabase.auth.signOut({ scope: "others" });
  return { message: "Mot de passe enregistré. Vos autres appareils devront se reconnecter." };
}

export async function seDeconnecter() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
