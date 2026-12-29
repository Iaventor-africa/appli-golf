import Link from "next/link";
import { exigerConnexion, lireMaFiche, lireMesRoles } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_ROLES, libelleCompte, rolesDansClub } from "@/lib/roles";
import { LIBELLES_CATEGORIES, afficherIndex, type LigneMembre } from "@/lib/membres";
import { seDeconnecter } from "@/app/connexion/actions";
import { aujourdhui, heureActuelle, libelleJour, peutAnnulerSoiMeme } from "@/lib/departs";
import { annulerMaReservation } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";
import { AideInstallation } from "@/app/installer";
import { Cadre, Embleme, Pastille } from "@/app/composants/cadre";

export default function PageCompte() {
  return <Cadre largeur="moyenne"><ContenuCompte /></Cadre>;
}

async function ContenuCompte() {
  const utilisateur = await exigerConnexion("/compte");
  const supabase = await createClient();
  const joueur = await lireMaFiche(utilisateur);
  const jourCourant = aujourdhui();
  const heureCourante = heureActuelle();
  const [roles, { data: clubs }, { data: adhesions }, { data: departs }] = await Promise.all([
    lireMesRoles(utilisateur),
    supabase.from("clubs").select("id, nom, annulation_minutes_avant, departs_trou_10").order("nom"),
    joueur
      ? supabase.from("adhesions").select("club_id, categorie, statut, index_courant").eq("joueur_id", joueur.id)
      : Promise.resolve({ data: [] as { club_id: string; categorie: string; statut: string; index_courant: number | null }[] }),
    joueur
      ? supabase.from("reservations_depart").select("id, club_id, jour, heure, trou_depart, nb_trous").eq("joueur_id", joueur.id)
        .neq("statut", "annulee").gte("jour", jourCourant).order("jour").order("heure")
      : Promise.resolve({ data: [] as { id: string; club_id: string; jour: string; heure: string; trou_depart: number; nb_trous: number }[] }),
  ]);
  const membre = Boolean(adhesions?.length);
  const compte = libelleCompte(utilisateur.email);

  return (
    <>
      <div>
        <h1 className="text-[1.75rem] text-marque">Bonjour {joueur?.prenom ?? compte}</h1>
        {joueur ? <p className="text-encre-2">{joueur.prenom} {joueur.nom}{compte ? ` · ${compte}` : ""}</p> : null}
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl">Mes prochains départs</h2>
        {departs?.length ? (
          <ul className="flex flex-col gap-3">
            {departs.map((d) => {
              const club = clubs?.find((c) => c.id === d.club_id);
              return (
                <li key={d.id} className="carte flex flex-wrap items-center gap-x-5 gap-y-3 border-l-6 border-l-accent">
                  <p className="text-3xl font-bold text-accent tabular-nums">{d.heure.slice(0, 5)}</p>
                  <div className="min-w-44 flex-1">
                    <p className="font-semibold first-letter:uppercase">{libelleJour(d.jour)}</p>
                    <p className="text-sm text-encre-2">{club?.departs_trou_10 ? `Trou ${d.trou_depart} · ` : ""}{d.nb_trous} trous · {club?.nom}</p>
                  </div>
                  {club && peutAnnulerSoiMeme(d.jour, d.heure, jourCourant, heureCourante, club.annulation_minutes_avant) ? (
                    <FormDepart action={annulerMaReservation} libelle="Annuler" style="danger" className="flex flex-wrap gap-2">
                      <input type="hidden" name="reservation_id" value={d.id} />
                    </FormDepart>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-encre-2">
            {membre ? "Aucun départ réservé pour l'instant." : "La réservation s'ouvre dès que l'accueil de votre club a rattaché votre compte à votre adhésion."}
          </p>
        )}
        {membre ? <Link href="/reserver" className="bouton bouton-principal sm:self-start">Réserver un départ</Link> : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl">Mes clubs</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {(clubs ?? []).map((club) => {
            const mesRoles = rolesDansClub(roles, club.id);
            const adhesion = adhesions?.find((a) => a.club_id === club.id);
            return (
              <li key={club.id} className="carte flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <Embleme club={club.nom} taille={56} />
                  <div className="flex flex-col items-start gap-1">
                    <p className="leading-tight font-bold">{club.nom}</p>
                    {adhesion ? (
                      <Pastille ton={adhesion.statut === "actif" ? "ok" : "refus"}>
                        {LIBELLES_CATEGORIES[adhesion.categorie as LigneMembre["categorie"]]} · {adhesion.statut}
                      </Pastille>
                    ) : <p className="text-sm text-encre-2">Pas d&apos;adhésion enregistrée</p>}
                  </div>
                </div>
                {adhesion ? (
                  <p className="text-sm text-encre-2">
                    Index club <strong className="ml-1 text-xl text-encre">{afficherIndex(adhesion.index_courant)}</strong>
                  </p>
                ) : null}
                {mesRoles.length > 0 ? (
                  <div className="mt-auto flex flex-col gap-2 border-t border-trait pt-3">
                    <p className="text-sm text-encre-2">{mesRoles.map((r) => LIBELLES_ROLES[r]).join(", ")}</p>
                    <Link href={`/club/${club.id}`} className="bouton bouton-clair">Gérer le club</Link>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <AideInstallation />
      <form action={seDeconnecter}>
        <button type="submit" className="bouton bouton-clair">Se déconnecter</button>
      </form>
    </>
  );
}
