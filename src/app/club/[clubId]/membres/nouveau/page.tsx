import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { ajouterMembre } from "../../actions";
import { Formulaire } from "../../formulaire";
import { ChampsFiche } from "../champs-fiche";

export default function NouveauMembre({ params }: PageProps<"/club/[clubId]/membres/nouveau">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-8">
      <h1 className="text-2xl font-semibold">Ajouter un membre</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <Contenu params={params} />
      </Suspense>
    </main>
  );
}

async function Contenu({ params }: Pick<PageProps<"/club/[clubId]/membres/nouveau">, "params">) {
  const { clubId } = await params;
  await exigerRole(clubId, ["accueil", "admin"]);
  return (
    <>
      <p className="text-sm text-neutral-600">
        Le membre n&apos;a pas besoin de compte. S&apos;il en crée un plus tard avec le même e-mail, sa fiche lui sera
        rattachée automatiquement. L&apos;index se calculera à partir de ses cartes.
      </p>
      <Formulaire action={ajouterMembre} libelle="Ajouter le membre">
        <input type="hidden" name="club_id" value={clubId} />
        <ChampsFiche />
      </Formulaire>
      <Link href={`/club/${clubId}/membres`} className="underline">Retour à la liste</Link>
    </>
  );
}
