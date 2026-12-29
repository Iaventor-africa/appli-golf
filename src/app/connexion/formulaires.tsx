"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { LONGUEUR_MIN } from "@/lib/mot-de-passe";
import { creerCompte, seConnecter, type EtatCompte, type EtatFormulaire } from "./actions";
import { VerifierEmail } from "./verifier-email";

const bouton = "bouton bouton-principal mt-1 w-full";

type Mode = "connexion" | "inscription";

function Retour({ etat }: { etat: EtatFormulaire }) {
  if (etat.erreur) return <p role="alert" className="message message-refus">{etat.erreur}</p>;
  if (etat.message) return <p role="status" className="message message-ok">{etat.message}</p>;
  return null;
}

export function Formulaires({ retour, modeInitial }: { retour: string; modeInitial: Mode }) {
  const [mode, setMode] = useState<Mode>(modeInitial);
  const [etatConnexion, actionConnexion, connexionEnCours] = useActionState<EtatCompte, FormData>(seConnecter, {});
  const [etatInscription, actionInscription, inscriptionEnCours] = useActionState<EtatCompte, FormData>(creerCompte, {});
  // La réponse dont la personne a quitté l'écran de vérification, pour corriger son adresse ou se connecter.
  const [quitte, setQuitte] = useState<EtatCompte | null>(null);

  const etat = mode === "connexion" ? etatConnexion : etatInscription;
  if (etat.aConfirmer && etat !== quitte) {
    return (
      <VerifierEmail email={etat.aConfirmer} corriger={() => { setQuitte(etat); setMode("inscription"); }}
        seConnecter={() => { setQuitte(etat); setMode("connexion"); }} />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-marque-pale p-1" role="tablist">
        {([["connexion", "Se connecter"], ["inscription", "Créer un compte"]] as const).map(([valeur, libelle]) => (
          <button key={valeur} type="button" role="tab" aria-selected={mode === valeur} onClick={() => setMode(valeur)}
            className={`min-h-11 rounded-lg px-2 font-semibold ${mode === valeur ? "bg-white text-marque shadow-sm" : "text-encre-2"}`}>
            {libelle}
          </button>
        ))}
      </div>

      {mode === "connexion" ? (
        <form action={actionConnexion} className="flex flex-col gap-4">
          <input type="hidden" name="retour" value={retour} />
          <label className="etiquette">E-mail ou identifiant
            <input name="email" type="text" autoComplete="username" autoCapitalize="none" required defaultValue={etatConnexion.valeurs?.email ?? etatInscription.valeurs?.email} className="champ" />
          </label>
          <label className="etiquette">Mot de passe
            <input name="mot_de_passe" type="password" autoComplete="current-password" required className="champ" />
          </label>
          <Retour etat={etatConnexion} />
          <button type="submit" disabled={connexionEnCours} className={bouton}>
            {connexionEnCours ? "Connexion…" : "Se connecter"}
          </button>
          <Link href="/mot-de-passe-oublie" className="lien self-center">Mot de passe oublié ?</Link>
        </form>
      ) : (
        <form action={actionInscription} className="flex flex-col gap-4">
          <input type="hidden" name="retour" value={retour} />
          <p className="text-sm text-encre-2">Membre ou visiteur, le compte est le même. Un visiteur peut réserver aussitôt et règle son green fee à l&apos;accueil.</p>
          <div className="flex gap-3">
            <label className="etiquette min-w-0 flex-1">Prénom
              <input name="prenom" autoComplete="given-name" required defaultValue={etatInscription.valeurs?.prenom} className="champ" />
            </label>
            <label className="etiquette min-w-0 flex-1">Nom
              <input name="nom" autoComplete="family-name" required defaultValue={etatInscription.valeurs?.nom} className="champ" />
            </label>
          </div>
          <label className="etiquette">Téléphone (facultatif)
            <input name="telephone" type="tel" autoComplete="tel" placeholder="+237 6…" defaultValue={etatInscription.valeurs?.telephone} className="champ" />
          </label>
          <label className="etiquette">E-mail
            <input name="email" type="email" autoComplete="email" required defaultValue={etatInscription.valeurs?.email} className="champ" />
          </label>
          <label className="etiquette">Mot de passe ({LONGUEUR_MIN} caractères minimum)
            <input name="mot_de_passe" type="password" autoComplete="new-password" minLength={LONGUEUR_MIN} required className="champ" />
          </label>
          <Retour etat={etatInscription} />
          <button type="submit" disabled={inscriptionEnCours} className={bouton}>
            {inscriptionEnCours ? "Création…" : "Créer mon compte"}
          </button>
        </form>
      )}
    </div>
  );
}
