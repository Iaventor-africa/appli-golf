import Link from "next/link";
import { NOM_APPLI } from "@/lib/nom-appli";
import { Embleme } from "../composants/cadre";
import { FormulaireOubli } from "./formulaire";

export default function PageMotDePasseOublie() {
  return (
    <main className="flex flex-1 flex-col items-center bg-[linear-gradient(var(--marque)_15rem,transparent_15rem)] px-4 pt-10 pb-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <Link href="/" className="sur-marque flex items-center justify-center gap-3 text-2xl font-bold text-white">
          <Embleme taille={48} /> {NOM_APPLI}
        </Link>
        <div className="carte flex flex-col gap-5 p-5 sm:p-7">
          <h1 className="text-2xl text-marque">Mot de passe oublié</h1>
          <p className="text-encre-2">Indiquez l&apos;e-mail de votre compte. Vous recevrez un lien pour choisir un nouveau mot de passe.</p>
          <FormulaireOubli />
          <Link href="/connexion" className="lien self-start">Retour à la connexion</Link>
        </div>
      </div>
    </main>
  );
}
