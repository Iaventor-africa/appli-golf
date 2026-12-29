import Link from "next/link";
import { Suspense } from "react";
import { cheminDeRetour } from "@/lib/roles";
import { NOM_APPLI } from "@/lib/nom-appli";
import { Embleme } from "../composants/cadre";
import { Formulaires } from "./formulaires";

export default function PageConnexion({ searchParams }: PageProps<"/connexion">) {
  return (
    <main className="flex flex-1 flex-col items-center bg-[linear-gradient(var(--marque)_15rem,transparent_15rem)] px-4 pt-10 pb-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <Link href="/" className="sur-marque flex items-center justify-center gap-3 text-2xl font-bold text-white">
          <Embleme taille={48} /> {NOM_APPLI}
        </Link>
        <div className="carte flex flex-col gap-5 p-5 sm:p-7">
          <h1 className="text-2xl text-marque">Bienvenue au club</h1>
          <Suspense fallback={<div className="h-72" />}>
            <ContenuConnexion searchParams={searchParams} />
          </Suspense>
        </div>
        <Link href="/aide" className="lien self-center">Besoin d&apos;aide ?</Link>
        <ul className="flex flex-col gap-3 self-center text-sm text-encre-2">
          {["Yaoundé Golf & Country Club", "Nkoabe Golf Club"].map((nom) => (
            <li key={nom} className="flex items-center gap-3"><Embleme club={nom} taille={44} /> {nom}</li>
          ))}
        </ul>
      </div>
    </main>
  );
}

async function ContenuConnexion({ searchParams }: Pick<PageProps<"/connexion">, "searchParams">) {
  const { retour, mode, lien } = await searchParams;
  return (
    <>
      {lien === "invalide" ? (
        <p role="alert" className="message message-refus">
          Ce lien a expiré, a déjà servi ou a été ouvert dans un autre navigateur. Essayez de vous connecter ; sinon,
          demandez un nouveau lien avec « Mot de passe oublié ? ».
        </p>
      ) : null}
      <Formulaires retour={cheminDeRetour(retour)} modeInitial={mode === "inscription" ? "inscription" : "connexion"} />
    </>
  );
}
