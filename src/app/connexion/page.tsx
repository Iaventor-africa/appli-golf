import { Suspense } from "react";
import { cheminDeRetour } from "@/lib/roles";
import { Formulaires } from "./formulaires";

export default function PageConnexion({ searchParams }: PageProps<"/connexion">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-8">
      <h1 className="text-2xl font-semibold">Appli Golf</h1>
      <Suspense fallback={null}>
        <ContenuConnexion searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ContenuConnexion({ searchParams }: Pick<PageProps<"/connexion">, "searchParams">) {
  const { retour } = await searchParams;
  return <Formulaires retour={cheminDeRetour(retour)} />;
}
