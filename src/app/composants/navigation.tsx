"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icone, type NomIcone } from "./icones";

export type Onglet = { href: string; libelle: string; icone: NomIcone; exact?: boolean; aTraiter?: number };

/** Onglets dans l'en-tête sur ordinateur, barre fixe en bas de l'écran sur téléphone. */
export function Navigation({ onglets }: { onglets: Onglet[] }) {
  const chemin = usePathname();
  const actif = (o: Onglet) => chemin === o.href || (!o.exact && chemin.startsWith(`${o.href}/`));
  return (
    <nav aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-white/15 bg-marque-fonce pb-[env(safe-area-inset-bottom)] md:static md:gap-1 md:border-0 md:bg-transparent md:pb-0">
      {onglets.map((o) => (
        <Link key={o.href} href={o.href} aria-current={actif(o) ? "page" : undefined}
          className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 border-t-3 px-1 pt-1.5 pb-2 text-xs font-semibold md:flex-none md:flex-row md:gap-2 md:rounded-lg md:border-0 md:px-3 md:py-2 md:text-[.9375rem] ${
            actif(o) ? "border-or text-or md:bg-white/12" : "border-transparent text-white/85 hover:text-white"
          }`}>
          <span className="relative md:flex md:items-center md:gap-1.5">
            <Icone nom={o.icone} className="size-6 md:size-5" />
            {o.aTraiter ? (
              <span className="absolute -top-1.5 left-3.5 grid h-5 min-w-5 place-items-center rounded-full bg-refus px-1 text-xs leading-none font-bold text-white md:static">
                {o.aTraiter}<span className="sr-only"> à traiter</span>
              </span>
            ) : null}
          </span>
          <span className="max-w-full truncate">{o.libelle}</span>
        </Link>
      ))}
    </nav>
  );
}
