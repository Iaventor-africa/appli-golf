"use client";

import { useActionState, type ReactNode } from "react";
import type { EtatDepart } from "./actions-departs";

/** Petit formulaire relié à une action de départ, avec son message. */
export function FormDepart({
  action, children, libelle, className = "flex flex-wrap items-end gap-2", style = "principal", pleineLargeur = false,
}: {
  action: (etat: EtatDepart, formData: FormData) => Promise<EtatDepart>;
  children?: ReactNode;
  libelle: string;
  className?: string;
  style?: "principal" | "discret" | "danger";
  pleineLargeur?: boolean;
}) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  const classes = { principal: "bouton-principal", discret: "bouton-clair", danger: "bouton-danger" }[style];
  return (
    <form action={envoyer} className={className}>
      {children}
      <button type="submit" disabled={enCours} className={`bouton ${classes} ${pleineLargeur ? "w-full" : ""}`}>
        {enCours ? "Un instant…" : libelle}
      </button>
      {etat.erreur ? <p role="alert" className="message message-refus w-full">{etat.erreur}</p> : null}
      {etat.message ? <p role="status" className="message message-ok w-full">{etat.message}</p> : null}
    </form>
  );
}
