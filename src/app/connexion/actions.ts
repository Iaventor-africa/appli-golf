"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { adresseDeConnexion, cheminDeRetour } from "@/lib/roles";

export type EtatFormulaire = { erreur?: string; message?: string };

function texte(formData: FormData, champ: string): string {
  return String(formData.get(champ) ?? "").trim();
}

export async function seConnecter(_etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const saisie = texte(formData, "email");
  const motDePasse = String(formData.get("mot_de_passe") ?? "");
  if (!saisie || !motDePasse) return { erreur: "Renseignez l'e-mail ou l'identifiant, et le mot de passe." };
  const email = adresseDeConnexion(saisie);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: motDePasse });
  if (error) {
    return {
      erreur:
        error.code === "email_not_confirmed"
          ? "Confirmez d'abord votre adresse avec le lien reçu par e-mail."
          : "Identifiant ou mot de passe incorrect.",
    };
  }
  redirect(cheminDeRetour(formData.get("retour")));
}

export async function creerCompte(_etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const prenom = texte(formData, "prenom");
  const nom = texte(formData, "nom");
  const telephone = texte(formData, "telephone");
  const email = texte(formData, "email");
  const motDePasse = String(formData.get("mot_de_passe") ?? "");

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
    return {
      erreur:
        error.code === "user_already_exists"
          ? "Un compte existe déjà avec cet e-mail. Connectez-vous."
          : `Création du compte impossible : ${error.message}`,
    };
  }
  if (data.session) redirect("/compte");
  return { message: "Compte créé. Ouvrez le lien reçu par e-mail pour l'activer, puis connectez-vous." };
}

export async function seDeconnecter() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
