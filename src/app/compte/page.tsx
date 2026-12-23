import Link from "next/link";
import { Suspense } from "react";
import { exigerConnexion, lireMaFiche, lireMesRoles } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_ROLES, libelleCompte, rolesDansClub } from "@/lib/roles";
import { seDeconnecter } from "@/app/connexion/actions";

export default function PageCompte() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-8">
      <h1 className="text-2xl font-semibold">Mon compte</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <ContenuCompte />
      </Suspense>
    </main>
  );
}

async function ContenuCompte() {
  const utilisateur = await exigerConnexion("/compte");
  const supabase = await createClient();
  const joueur = await lireMaFiche(utilisateur);
  const [roles, { data: clubs }, { data: adhesions }] = await Promise.all([
    lireMesRoles(utilisateur),
    supabase.from("clubs").select("id, nom").order("nom"),
    joueur
      ? supabase.from("adhesions").select("club_id, categorie, statut, index_courant").eq("joueur_id", joueur.id)
      : Promise.resolve({ data: [] as { club_id: string; categorie: string; statut: string; index_courant: number | null }[] }),
  ]);

  return (
    <>
      <p>
        {joueur ? `${joueur.prenom} ${joueur.nom}` : libelleCompte(utilisateur.email)}
        {joueur && utilisateur.email ? <span className="text-neutral-500"> · {libelleCompte(utilisateur.email)}</span> : null}
      </p>

      <ul className="flex flex-col gap-3">
        {(clubs ?? []).map((club) => {
          const mesRoles = rolesDansClub(roles, club.id);
          const adhesion = adhesions?.find((a) => a.club_id === club.id);
          return (
            <li key={club.id} className="rounded border border-neutral-200 p-4">
              <p className="font-medium">{club.nom}</p>
              <p className="text-sm text-neutral-600">
                {adhesion
                  ? `Membre (${adhesion.categorie}, ${adhesion.statut})${adhesion.index_courant != null ? ` · index ${adhesion.index_courant}` : ""}`
                  : "Pas d'adhésion enregistrée"}
              </p>
              {mesRoles.length > 0 ? (
                <p className="text-sm">
                  {mesRoles.map((r) => LIBELLES_ROLES[r]).join(", ")} ·{" "}
                  <Link href={`/club/${club.id}`} className="underline">Espace du personnel</Link>
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      <form action={seDeconnecter}>
        <button type="submit" className="underline">Se déconnecter</button>
      </form>
    </>
  );
}
