import Link from "next/link";
import { AideInstallation } from "./installer";

export default function Accueil() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 p-8">
      <h1 className="text-3xl font-semibold">Appli Golf</h1>
      <p>
        Gestion des membres, des départs, des compétitions et de l&apos;index club pour Nkoabe Golf Club et
        Yaoundé Golf &amp; Country Club.
      </p>
      <p className="text-sm">Lot 0 en place : comptes, rôles et cloisonnement par club. Les écrans métier arrivent avec les lots suivants.</p>
      <Link href="/connexion" className="w-fit rounded bg-green-800 px-4 py-2 font-medium text-white">
        Se connecter ou créer un compte
      </Link>
      <AideInstallation />
    </main>
  );
}
