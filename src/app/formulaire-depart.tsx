"use client";

import { useActionState, type ReactNode } from "react";
import type { EtatDepart } from "./actions-departs";

/** Petit formulaire relié à une action de départ, avec son message. */
export function FormDepart({
  action, children, libelle, className = "flex flex-wrap items-end gap-2", style = "principal",
}: {
  action: (etat: EtatDepart, formData: FormData) => Promise<EtatDepart>;
  children?: ReactNode;
  libelle: string;
  className?: string;
  style?: "principal" | "discret" | "danger";
}) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  const classes = {
    principal: "rounded bg-green-800 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60",
    discret: "rounded border border-neutral-300 px-2 py-1 text-sm disabled:opacity-60",
    danger: "rounded border border-red-300 px-2 py-1 text-sm text-red-700 disabled:opacity-60",
  }[style];
  return (
    <form action={envoyer} className={className}>
      {children}
      <button type="submit" disabled={enCours} className={classes}>{enCours ? "…" : libelle}</button>
      {etat.erreur ? <p role="alert" className="w-full text-sm text-red-700">{etat.erreur}</p> : null}
      {etat.message ? <p role="status" className="w-full text-sm text-green-800">{etat.message}</p> : null}
    </form>
  );
}
