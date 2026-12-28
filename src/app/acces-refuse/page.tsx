import Link from "next/link";
import { Embleme } from "../composants/cadre";

export default function AccesRefuse() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-start justify-center gap-4 p-6">
      <Embleme taille={56} />
      <h1 className="text-[1.75rem] text-marque">Cette page est réservée à l&apos;équipe du club</h1>
      <p>Votre compte n&apos;a pas de rôle qui l&apos;ouvre dans ce club. Demandez-le à l&apos;administrateur du club.</p>
      <Link href="/compte" className="bouton bouton-principal">Retour à mon golf</Link>
    </main>
  );
}
