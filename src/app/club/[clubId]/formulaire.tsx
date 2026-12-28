"use client";

import { useActionState, type ReactNode } from "react";
import type { EtatAction } from "./actions";

/** Formulaire relié à une action serveur, avec message d'erreur ou de confirmation. */
export function Formulaire({
  action, children, libelle, libelleEnCours = "Enregistrement…", className = "flex flex-col gap-4",
}: {
  action: (etat: EtatAction, formData: FormData) => Promise<EtatAction>;
  children: ReactNode;
  libelle: string;
  libelleEnCours?: string;
  className?: string;
}) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  return (
    <form action={envoyer} className={className}>
      {children}
      {etat.erreur ? <p role="alert" className="message message-refus">{etat.erreur}</p> : null}
      {etat.message ? <p role="status" className="message message-ok">{etat.message}</p> : null}
      <button type="submit" disabled={enCours}
        className="bouton bouton-principal sm:self-start">
        {enCours ? libelleEnCours : libelle}
      </button>
    </form>
  );
}
