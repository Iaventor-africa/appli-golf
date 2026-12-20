import Link from "next/link";

export default function AccesRefuse() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">Accès refusé</h1>
      <p>Votre compte n&apos;a pas de rôle qui ouvre cette page dans ce club. Demandez-le à l&apos;administrateur du club.</p>
      <Link href="/compte" className="underline">Retour à mon compte</Link>
    </main>
  );
}
