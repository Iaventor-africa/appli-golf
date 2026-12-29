"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { creerCompte, seConnecter, type EtatFormulaire } from "./actions";

const bouton = "bouton bouton-principal mt-1 w-full";

type Mode = "connexion" | "inscription";

function Retour({ etat }: { etat: EtatFormulaire }) {
  if (etat.erreur) return <p role="alert" className="message message-refus">{etat.erreur}</p>;
  if (etat.message) return <p role="status" className="message message-ok">{etat.message}</p>;
  return null;
}

export function Formulaires({ retour, modeInitial }: { retour: string; modeInitial: Mode }) {
  const [mode, setMode] = useState<Mode>(modeInitial);
  const [etatConnexion, actionConnexion, connexionEnCours] = useActionState(seConnecter, {});
  const [etatInscription, actionInscription, inscriptionEnCours] = useActionState(creerCompte, {});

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
            <input name="email" type="text" autoComplete="username" autoCapitalize="none" required className="champ" />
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
          <p className="text-sm text-encre-2">Membre ou visiteur, le compte est le même. Un visiteur peut réserver aussitôt et règle son green fee à l&apos;accueil.</p>
          <div className="flex gap-3">
            <label className="etiquette min-w-0 flex-1">Prénom
              <input name="prenom" autoComplete="given-name" required className="champ" />
            </label>
            <label className="etiquette min-w-0 flex-1">Nom
              <input name="nom" autoComplete="family-name" required className="champ" />
            </label>
          </div>
          <label className="etiquette">Téléphone (facultatif)
            <input name="telephone" type="tel" autoComplete="tel" placeholder="+237 6…" className="champ" />
          </label>
          <label className="etiquette">E-mail
            <input name="email" type="email" autoComplete="email" required className="champ" />
          </label>
          <label className="etiquette">Mot de passe (8 caractères minimum)
            <input name="mot_de_passe" type="password" autoComplete="new-password" minLength={8} required className="champ" />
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
