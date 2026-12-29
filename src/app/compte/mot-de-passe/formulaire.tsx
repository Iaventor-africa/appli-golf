"use client";

import { useActionState } from "react";
import { changerMotDePasse } from "@/app/connexion/actions";
import { LONGUEUR_MIN } from "@/lib/mot-de-passe";

export function FormulaireMotDePasse({ demanderActuel, identifiant }: { demanderActuel: boolean; identifiant: string }) {
  const [etat, action, enCours] = useActionState(changerMotDePasse, {});
  return (
    <form action={action} className="carte flex flex-col gap-4">
      {/* Permet au téléphone d'enregistrer le nouveau mot de passe avec le bon compte. */}
      <input type="text" autoComplete="username" value={identifiant} readOnly hidden />
      {demanderActuel ? (
        <label className="etiquette">Mot de passe actuel
          <input name="actuel" type="password" autoComplete="current-password" required className="champ" />
        </label>
      ) : null}
      <label className="etiquette">Nouveau mot de passe ({LONGUEUR_MIN} caractères minimum)
        <input name="nouveau" type="password" autoComplete="new-password" minLength={LONGUEUR_MIN} required className="champ" />
      </label>
      <label className="etiquette">Nouveau mot de passe, une seconde fois
        <input name="confirmation" type="password" autoComplete="new-password" minLength={LONGUEUR_MIN} required className="champ" />
      </label>
      {etat.erreur ? <p role="alert" className="message message-refus">{etat.erreur}</p> : null}
      {etat.message ? <p role="status" className="message message-ok">{etat.message}</p> : null}
      <button type="submit" disabled={enCours} className="bouton bouton-principal sm:self-start">
        {enCours ? "Enregistrement…" : "Enregistrer le mot de passe"}
      </button>
    </form>
  );
}
