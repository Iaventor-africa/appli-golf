"use client";

import { useActionState } from "react";
import { demanderNouveauMotDePasse } from "../connexion/actions";

export function FormulaireOubli() {
  const [etat, action, enCours] = useActionState(demanderNouveauMotDePasse, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="etiquette">E-mail
        <input name="email" type="text" inputMode="email" autoComplete="username" autoCapitalize="none" required className="champ" />
      </label>
      {etat.erreur ? <p role="alert" className="message message-refus">{etat.erreur}</p> : null}
      {etat.message ? <p role="status" className="message message-ok">{etat.message}</p> : null}
      <button type="submit" disabled={enCours} className="bouton bouton-principal w-full">
        {enCours ? "Envoi…" : "Recevoir le lien"}
      </button>
    </form>
  );
}
