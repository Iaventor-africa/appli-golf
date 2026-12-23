"use client";

import { useActionState, useState } from "react";
import { creerCompte, seConnecter, type EtatFormulaire } from "./actions";

const champ = "w-full rounded border border-neutral-300 px-3 py-2";
const bouton = "w-full rounded bg-green-800 px-3 py-2 font-medium text-white disabled:opacity-60";

function Retour({ etat }: { etat: EtatFormulaire }) {
  if (etat.erreur) return <p role="alert" className="text-sm text-red-700">{etat.erreur}</p>;
  if (etat.message) return <p role="status" className="text-sm text-green-800">{etat.message}</p>;
  return null;
}

export function Formulaires({ retour }: { retour: string }) {
  const [mode, setMode] = useState<"connexion" | "inscription">("connexion");
  const [etatConnexion, actionConnexion, connexionEnCours] = useActionState(seConnecter, {});
  const [etatInscription, actionInscription, inscriptionEnCours] = useActionState(creerCompte, {});

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-2" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "connexion"} onClick={() => setMode("connexion")}
          className={mode === "connexion" ? "font-semibold underline" : ""}>Se connecter</button>
        <span aria-hidden>·</span>
        <button type="button" role="tab" aria-selected={mode === "inscription"} onClick={() => setMode("inscription")}
          className={mode === "inscription" ? "font-semibold underline" : ""}>Créer un compte</button>
      </div>

      {mode === "connexion" ? (
        <form action={actionConnexion} className="flex flex-col gap-3">
          <input type="hidden" name="retour" value={retour} />
          <label className="flex flex-col gap-1">E-mail ou identifiant
            <input name="email" type="text" autoComplete="username" autoCapitalize="none" required className={champ} />
          </label>
          <label className="flex flex-col gap-1">Mot de passe
            <input name="mot_de_passe" type="password" autoComplete="current-password" required className={champ} />
          </label>
          <Retour etat={etatConnexion} />
          <button type="submit" disabled={connexionEnCours} className={bouton}>
            {connexionEnCours ? "Connexion…" : "Se connecter"}
          </button>
        </form>
      ) : (
        <form action={actionInscription} className="flex flex-col gap-3">
          <div className="flex gap-3">
            <label className="flex flex-1 flex-col gap-1">Prénom
              <input name="prenom" autoComplete="given-name" required className={champ} />
            </label>
            <label className="flex flex-1 flex-col gap-1">Nom
              <input name="nom" autoComplete="family-name" required className={champ} />
            </label>
          </div>
          <label className="flex flex-col gap-1">Téléphone (facultatif)
            <input name="telephone" type="tel" autoComplete="tel" placeholder="+237 6…" className={champ} />
          </label>
          <label className="flex flex-col gap-1">E-mail
            <input name="email" type="email" autoComplete="email" required className={champ} />
          </label>
          <label className="flex flex-col gap-1">Mot de passe (8 caractères minimum)
            <input name="mot_de_passe" type="password" autoComplete="new-password" minLength={8} required className={champ} />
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
