import Link from "next/link";
import { Suspense } from "react";
import { exigerConnexion, lireMaFiche } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  aujourdhui, genererCreneaux, grouperParCreneau, heureActuelle, joursReservables, libelleJour, lireJour,
  libelleDelai, motifBlocage, peutAnnulerSoiMeme, trousDepart, type Blocage, type LigneFeuille,
} from "@/lib/departs";
import { annulerReservation, reserverDepart } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";

const champ = "rounded border border-neutral-300 px-2 py-1 text-sm";

export default function Reserver({ searchParams }: PageProps<"/reserver">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <h1 className="text-2xl font-semibold">Réserver un départ</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <Contenu searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Contenu({ searchParams }: Pick<PageProps<"/reserver">, "searchParams">) {
  const utilisateur = await exigerConnexion("/reserver");
  const fiche = await lireMaFiche(utilisateur);
  const supabase = await createClient();
  const { data: adhesions } = fiche
    ? await supabase.from("adhesions").select("club_id, statut, clubs(nom)").eq("joueur_id", fiche.id)
    : { data: [] };
  const mesClubs = (adhesions ?? []).map((a) => ({
    id: a.club_id, statut: a.statut, nom: (a.clubs as unknown as { nom: string }).nom,
  }));
  if (mesClubs.length === 0) {
    return (
      <p>
        La réservation est ouverte aux membres des clubs. Votre compte n&apos;est rattaché à aucun club pour l&apos;instant :
        présentez-vous à l&apos;accueil de votre club.
      </p>
    );
  }

  const sp = await searchParams;
  const club = mesClubs.find((c) => c.id === sp.club) ?? mesClubs[0];
  const { data: reglages } = await supabase.from("clubs")
    .select("heure_premier_depart, heure_dernier_depart, intervalle_departs_min, joueurs_max_par_depart, reservation_jours_avance, annulation_minutes_avant, departs_trou_10")
    .eq("id", club.id).single();
  if (!reglages) throw new Error("Club introuvable");

  const jourCourant = aujourdhui();
  const jours = joursReservables(jourCourant, reglages.reservation_jours_avance);
  const jour = jours.includes(lireJour(sp.jour, jourCourant)) ? lireJour(sp.jour, jourCourant) : jourCourant;
  const [{ data: lignes, error }, { data: blocages }] = await Promise.all([
    supabase.rpc("feuille_departs", { club: club.id, p_jour: jour }),
    supabase.from("blocages_departs").select("heure_debut, heure_fin, motif").eq("club_id", club.id).eq("jour", jour),
  ]);
  if (error) throw new Error(`Lecture des départs impossible : ${error.message}`);
  const feuille = (lignes ?? []) as LigneFeuille[];
  const trous = trousDepart(reglages.departs_trou_10);
  const departs = [...grouperParCreneau(genererCreneaux(reglages), feuille).entries()]
    .flatMap(([heure, joueurs]) => trous.map((trou) => ({ heure, trou, joueurs: joueurs.filter((j) => j.trou_depart === trou) })));
  const maPlace = feuille.find((l) => l.est_moi);
  const maintenant = heureActuelle();
  const lien = (j: string, c = club.id) => `/reserver?club=${c}&jour=${j}`;

  return (
    <>
      {mesClubs.length > 1 ? (
        <nav className="flex gap-3 text-sm">
          {mesClubs.map((c) => (
            <Link key={c.id} href={lien(jour, c.id)} className={c.id === club.id ? "font-semibold underline" : "underline"}>{c.nom}</Link>
          ))}
        </nav>
      ) : <p className="text-sm text-neutral-600">{club.nom}</p>}

      {club.statut !== "actif" ? (
        <p className="text-red-700">Votre adhésion est suspendue : la réservation en ligne n&apos;est pas possible. Contactez l&apos;accueil.</p>
      ) : null}

      <nav className="flex gap-2 overflow-x-auto pb-1 text-sm">
        {jours.map((j) => (
          <Link key={j} href={lien(j)}
            className={`shrink-0 rounded border px-3 py-1.5 ${j === jour ? "border-green-800 bg-green-800 text-white" : "border-neutral-300"}`}>
            {j === jourCourant ? "Aujourd'hui" : libelleJour(j)}
          </Link>
        ))}
      </nav>

      {maPlace ? (
        <div className="flex flex-col gap-2 rounded border border-green-800 bg-green-50 p-3 text-sm">
          <p>
            Votre départ {libelleJour(jour)} : <strong>{maPlace.heure.slice(0, 5)}</strong>
            {trous.length > 1 ? <>, trou <strong>{maPlace.trou_depart}</strong></> : null}
          </p>
          {peutAnnulerSoiMeme(jour, maPlace.heure, jourCourant, maintenant, reglages.annulation_minutes_avant) ? (
            <FormDepart action={annulerReservation} libelle="Annuler ma réservation (et mes invités)" style="danger">
              <input type="hidden" name="reservation_id" value={maPlace.reservation_id} />
            </FormDepart>
          ) : (
            <p className="text-neutral-600">
              L&apos;annulation en ligne se fait jusqu&apos;à {libelleDelai(reglages.annulation_minutes_avant)} avant le départ :
              adressez-vous à l&apos;accueil.
            </p>
          )}
        </div>
      ) : null}

      <ol className="flex flex-col divide-y divide-neutral-200 rounded border border-neutral-200">
        {departs.map(({ heure, trou, joueurs }) => {
          const blocage = motifBlocage(heure, (blocages ?? []) as Blocage[]);
          const libres = reglages.joueurs_max_par_depart - joueurs.length;
          const passe = jour === jourCourant && heure <= maintenant;
          const reservable = !blocage && !passe && libres > 0 && !maPlace && club.statut === "actif";
          return (
            <li key={`${heure}-${trou}`} className={`flex flex-col gap-1 p-3 ${passe || blocage ? "text-neutral-400" : ""}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span>
                  <span className="font-mono text-lg font-semibold">{heure}</span>
                  {trous.length > 1 ? <span className="ml-2 text-sm">trou {trou}</span> : null}
                </span>
                <span className="text-sm">
                  {blocage ? `Bloqué · ${blocage}` : passe ? "Passé" : libres > 0 ? `${libres} place${libres > 1 ? "s" : ""}` : "Complet"}
                </span>
              </div>
              {joueurs.length ? <p className="text-sm text-neutral-600">{joueurs.map((j) => j.nom).join(" · ")}</p> : null}
              {reservable ? (
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-green-800">Réserver ce départ</summary>
                  <FormDepart action={reserverDepart} libelle={`Réserver ${heure}${trous.length > 1 ? `, trou ${trou}` : ""}`}
                    className="mt-2 flex flex-col items-start gap-2">
                    <input type="hidden" name="club_id" value={club.id} />
                    <input type="hidden" name="trou_depart" value={trou} />
                    <input type="hidden" name="jour" value={jour} />
                    <input type="hidden" name="heure" value={heure} />
                    {Array.from({ length: Math.min(libres - 1, 3) }, (_, i) => (
                      <input key={i} name={`invite_${i + 1}`} placeholder={`Invité ${i + 1} (facultatif)`} className={champ} />
                    ))}
                  </FormDepart>
                </details>
              ) : null}
            </li>
          );
        })}
      </ol>

      <Link href="/compte" className="underline">Mon compte</Link>
    </>
  );
}
