import Link from "next/link";
import { Suspense } from "react";
import { exigerConnexion, lireMaFiche, lireMesRoles } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_ROLES, libelleCompte, rolesDansClub } from "@/lib/roles";
import { seDeconnecter } from "@/app/connexion/actions";
import { aujourdhui, libelleJour, peutAnnulerSoiMeme } from "@/lib/departs";
import { annulerReservation } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";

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
  const jourCourant = aujourdhui();
  const [roles, { data: clubs }, { data: adhesions }, { data: departs }] = await Promise.all([
    lireMesRoles(utilisateur),
    supabase.from("clubs").select("id, nom, annulation_jours_avant").order("nom"),
    joueur
      ? supabase.from("adhesions").select("club_id, categorie, statut, index_courant").eq("joueur_id", joueur.id)
      : Promise.resolve({ data: [] as { club_id: string; categorie: string; statut: string; index_courant: number | null }[] }),
    joueur
      ? supabase.from("reservations_depart").select("id, club_id, jour, heure").eq("joueur_id", joueur.id)
        .neq("statut", "annulee").gte("jour", jourCourant).order("jour").order("heure")
      : Promise.resolve({ data: [] as { id: string; club_id: string; jour: string; heure: string }[] }),
  ]);

  return (
    <>
      <p>
        {joueur ? `${joueur.prenom} ${joueur.nom}` : libelleCompte(utilisateur.email)}
        {joueur && utilisateur.email ? <span className="text-neutral-500"> · {libelleCompte(utilisateur.email)}</span> : null}
      </p>

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-medium">Mes prochains départs</h2>
          {adhesions?.length ? (
            <span className="flex gap-2">
              <Link href="/competitions" className="rounded border border-green-800 px-3 py-1.5 text-sm font-medium text-green-800">Compétitions</Link>
              <Link href="/reserver" className="rounded bg-green-800 px-3 py-1.5 text-sm font-medium text-white">Réserver</Link>
            </span>
          ) : null}
        </div>
        {departs?.length ? (
          <ul className="flex flex-col gap-2 text-sm">
            {departs.map((d) => {
              const club = clubs?.find((c) => c.id === d.club_id);
              return (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-neutral-200 p-3">
                  <span>{libelleJour(d.jour)} à <strong>{d.heure.slice(0, 5)}</strong> · {club?.nom}</span>
                  {club && peutAnnulerSoiMeme(d.jour, jourCourant, club.annulation_jours_avant) ? (
                    <FormDepart action={annulerReservation} libelle="Annuler" style="danger" className="flex">
                      <input type="hidden" name="reservation_id" value={d.id} />
                    </FormDepart>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-neutral-600">Aucun départ réservé.</p>}
      </section>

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
