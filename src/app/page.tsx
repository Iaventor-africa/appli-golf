import Image from "next/image";
import Link from "next/link";
import { NOM_APPLI } from "@/lib/nom-appli";
import { AideInstallation } from "./installer";
import { Embleme } from "./composants/cadre";
import { Icone, type NomIcone } from "./composants/icones";

const USAGES: { icone: NomIcone; titre: string; texte: string }[] = [
  { icone: "drapeau", titre: "Réserver un départ", texte: "Choisissez le jour, l'heure et le trou, puis ajoutez vos invités. Pas membre ? Réservez en visiteur." },
  { icone: "compte", titre: "Suivre son golf", texte: "Vos prochains départs, votre adhésion et votre index au même endroit." },
  { icone: "membres", titre: "Gérer le club", texte: "Feuille de départs, membres et cotisations pour l'équipe du club." },
];

export default function Accueil() {
  return (
    <main className="flex flex-1 flex-col">
      <section className="sur-marque relative overflow-hidden bg-marque text-white">
        <Parcours />
        <div className="relative mx-auto grid w-full max-w-5xl items-center gap-8 px-4 pt-10 pb-40 sm:px-6 md:grid-cols-[1.2fr_1fr] md:pt-20 md:pb-52">
          <div className="flex flex-col items-start gap-5">
            <p className="flex items-center gap-3 text-lg font-bold"><Embleme taille={44} /> {NOM_APPLI}</p>
            <h1 className="text-[2.5rem] leading-[1.1] sm:text-5xl">Votre départ, réservé en quelques secondes</h1>
            <p className="max-w-[46ch] text-lg text-white/90">
              L&apos;appli gratuite des joueurs et des équipes de Yaoundé Golf &amp; Country Club et de Nkoabe Golf Club.
            </p>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link href="/connexion" className="bouton bouton-or">Se connecter</Link>
              <Link href="/connexion?mode=inscription" className="bouton border-white/60 text-white hover:border-white">Créer mon compte</Link>
            </div>
          </div>
          <div className="hidden justify-self-end rounded-3xl bg-white p-8 md:block">
            <Image src="/clubs/yaounde-logo.png" alt="Golf & Country Club de Yaoundé" width={300} height={268} priority />
          </div>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10 sm:px-6">
        <Image src="/clubs/yaounde-logo.png" alt="Golf & Country Club de Yaoundé" width={220} height={197} className="self-center md:hidden" />
        <ul className="grid gap-6 md:grid-cols-3">
          {USAGES.map((u) => (
            <li key={u.titre} className="flex gap-3">
              <Icone nom={u.icone} className="mt-0.5 size-7 text-accent" />
              <div>
                <h2 className="text-lg text-marque">{u.titre}</h2>
                <p className="text-encre-2">{u.texte}</p>
              </div>
            </li>
          ))}
        </ul>
        <p>
          <Link href="/jeu" className="lien">Jouer à Green Legacy</Link>, le jeu pour un parcours sans déchets.
        </p>
        <AideInstallation />
      </section>
    </main>
  );
}

/** Le parcours au pied du bandeau : fairways, green et drapeau violet du logo. */
function Parcours() {
  return (
    <svg aria-hidden viewBox="0 0 1200 220" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-44 w-full md:h-56">
      <path d="M0 120C200 40 380 60 620 110s420 30 580-30v140H0Z" fill="var(--marque-moyen)" />
      <path d="M0 175c240-70 460-50 700-15s380 20 500-10v70H0Z" fill="#4a9a62" />
      <ellipse cx="600" cy="176" rx="135" ry="17" fill="#8cc79b" />
      <path d="M612 176V62" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <path d="M614 62c26 2 34 22 62 26-22 12-40 10-62 6Z" fill="var(--accent)" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="545" cy="172" r="7" fill="#fff" />
    </svg>
  );
}
