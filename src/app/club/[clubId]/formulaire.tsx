"use client";

import { useActionState, type ReactNode } from "react";
import type { EtatAction } from "./actions";

export const champ = "w-full rounded border border-neutral-300 px-3 py-2";

/** Formulaire relié à une action serveur, avec message d'erreur ou de confirmation. */
export function Formulaire({
  action, children, libelle, libelleEnCours = "Enregistrement…", className = "flex flex-col gap-3",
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
      {etat.erreur ? <p role="alert" className="text-sm text-red-700">{etat.erreur}</p> : null}
      {etat.message ? <p role="status" className="text-sm text-green-800">{etat.message}</p> : null}
      <button type="submit" disabled={enCours}
        className="self-start rounded bg-green-800 px-4 py-2 font-medium text-white disabled:opacity-60">
        {enCours ? libelleEnCours : libelle}
      </button>
    </form>
  );
}
