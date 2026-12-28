import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { rolesDansClub } from "@/lib/roles";
import {
  ajouterJours, aujourdhui, genererCreneaux, grouperParCreneau, libelleJour, lireJour, motifBlocage, trousDepart,
  type Blocage, type LigneFeuille,
} from "@/lib/departs";
import { ajouterAuDepart, annulerReservation, marquerAbsents, pointerDepart } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";

const champ = "rounded border border-neutral-300 px-2 py-1 text-sm";
const LIBELLES_STATUTS = { reservee: "Réservé", arrivee: "Arrivé", absente: "Absent", annulee: "Annulé" } as const;

export default function FeuilleDeparts({ params, searchParams }: PageProps<"/club/[clubId]/departs">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <Contenu params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Contenu({ params, searchParams }: PageProps<"/club/[clubId]/departs">) {
  const { clubId } = await params;
  const jourCourant = aujourdhui();
  const jour = lireJour((await searchParams).jour, jourCourant);
  const { roles } = await exigerRole(clubId);
  const gere = rolesDansClub(roles, clubId).some((r) => r === "accueil" || r === "starter" || r === "admin");

  const supabase = await createClient();
  const [{ data: club }, { data: lignes, error }, { data: blocages }, { data: membres }] = await Promise.all([
    supabase.from("clubs")
      .select("nom, heure_premier_depart, heure_dernier_depart, intervalle_departs_min, joueurs_max_par_depart, departs_trou_10")
      .eq("id", clubId).single(),
    supabase.rpc("feuille_departs", { club: clubId, p_jour: jour }),
    supabase.from("blocages_departs").select("heure_debut, heure_fin, motif").eq("club_id", clubId).eq("jour", jour),
    gere
      ? supabase.from("adhesions").select("joueur_id, statut, joueurs(prenom, nom)").eq("club_id", clubId)
      : Promise.resolve({ data: [] }),
  ]);
  if (error || !club) throw new Error(`Lecture de la feuille impossible : ${error?.message ?? "club introuvable"}`);

  const trous = trousDepart(club.departs_trou_10);
  const departs = [...grouperParCreneau(genererCreneaux(club), (lignes ?? []) as LigneFeuille[]).entries()]
    .flatMap(([heure, joueurs]) => trous.map((trou) => ({ heure, trou, joueurs: joueurs.filter((j) => j.trou_depart === trou) })));
  const choixMembres = (membres ?? [])
    .map((m) => {
      const j = m.joueurs as unknown as { prenom: string; nom: string };
      return { id: m.joueur_id, nom: `${j.nom} ${j.prenom}${m.statut === "suspendu" ? " (suspendu)" : ""}` };
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
  const total = (lignes ?? []).length;
  const arrives = (lignes ?? []).filter((l: LigneFeuille) => l.statut === "arrivee").length;
  const restants = (lignes ?? []).filter((l: LigneFeuille) => l.statut === "reservee").length;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Départs · {club.nom}</h1>
        <p className="text-sm text-neutral-600">
          {libelleJour(jour)} · {total} joueur{total > 1 ? "s" : ""} · {arrives} arrivé{arrives > 1 ? "s" : ""}
        </p>
      </div>

      <nav className="flex flex-wrap items-center gap-3 text-sm">
        <Link href={`?jour=${ajouterJours(jour, -1)}`} className="underline">← Veille</Link>
        {jour !== jourCourant ? <Link href="?" className="underline">Aujourd&apos;hui</Link> : null}
        <Link href={`?jour=${ajouterJours(jour, 1)}`} className="underline">Lendemain →</Link>
        <form className="flex gap-1">
          <input type="date" name="jour" defaultValue={jour} className={champ} />
          <button type="submit" className="underline">Aller</button>
        </form>
      </nav>

      {gere && jour <= jourCourant && restants > 0 ? (
        <FormDepart action={marquerAbsents} libelle={`Marquer les ${restants} non-arrivés comme absents`} style="discret">
          <input type="hidden" name="club_id" value={clubId} />
          <input type="hidden" name="jour" value={jour} />
        </FormDepart>
      ) : null}

      <ol className="flex flex-col divide-y divide-neutral-200 rounded border border-neutral-200">
        {departs.map(({ heure, trou, joueurs }) => {
          const blocage = motifBlocage(heure, (blocages ?? []) as Blocage[]);
          const libres = club.joueurs_max_par_depart - joueurs.length;
          return (
            <li key={`${heure}-${trou}`} className={`flex flex-col gap-2 p-3 sm:flex-row sm:items-start ${blocage ? "bg-amber-50" : ""}`}>
              <div className="w-24 shrink-0">
                <span className="font-mono text-lg font-semibold">{heure}</span>
                {trous.length > 1 ? <span className="block text-sm text-neutral-600">trou {trou}</span> : null}
              </div>
              <div className="flex flex-1 flex-col gap-2">
                {blocage ? <p className="text-sm text-amber-800">Bloqué : {blocage}</p> : null}
                {joueurs.map((j) => (
                  <div key={j.reservation_id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={`min-w-48 ${j.statut === "absente" ? "text-red-700 line-through" : ""}`}>{j.nom}</span>
                    <span className={j.statut === "arrivee" ? "text-green-800" : j.statut === "absente" ? "text-red-700" : "text-neutral-500"}>
                      {LIBELLES_STATUTS[j.statut]}
                    </span>
                    {gere ? (
                      <>
                        {j.statut !== "arrivee" ? (
                          <FormDepart action={pointerDepart} libelle="Arrivé" style="discret" className="flex">
                            <input type="hidden" name="reservation_id" value={j.reservation_id} />
                            <input type="hidden" name="statut" value="arrivee" />
                          </FormDepart>
                        ) : (
                          <FormDepart action={pointerDepart} libelle="Annuler l'arrivée" style="discret" className="flex">
                            <input type="hidden" name="reservation_id" value={j.reservation_id} />
                            <input type="hidden" name="statut" value="reservee" />
                          </FormDepart>
                        )}
                        <details>
                          <summary className="cursor-pointer text-red-700">Retirer</summary>
                          <FormDepart action={annulerReservation} libelle="Confirmer" style="danger" className="mt-1 flex flex-wrap gap-1">
                            <input type="hidden" name="reservation_id" value={j.reservation_id} />
                            <input name="motif" required placeholder="Motif (obligatoire)" className={champ} />
                          </FormDepart>
                        </details>
                      </>
                    ) : null}
                  </div>
                ))}
                {!blocage && libres > 0 ? (
                  gere ? (
                    <details>
                      <summary className="cursor-pointer text-sm text-green-800">
                        + Ajouter ({libres} place{libres > 1 ? "s" : ""} libre{libres > 1 ? "s" : ""})
                      </summary>
                      <FormDepart action={ajouterAuDepart} libelle="Ajouter" className="mt-2 flex flex-wrap items-end gap-2">
                        <input type="hidden" name="club_id" value={clubId} />
                        <input type="hidden" name="jour" value={jour} />
                        <input type="hidden" name="heure" value={heure} />
                        <input type="hidden" name="trou_depart" value={trou} />
                        <select name="joueur_id" defaultValue="" className={champ} aria-label="Membre">
                          <option value="">— Membre —</option>
                          {choixMembres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
                        </select>
                        <span className="text-sm">ou</span>
                        <input name="nom_invite" placeholder="Nom de l'invité" className={champ} />
                      </FormDepart>
                    </details>
                  ) : (
                    <p className="text-sm text-neutral-500">{libres} place{libres > 1 ? "s" : ""} libre{libres > 1 ? "s" : ""}</p>
                  )
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <Link href={`/club/${clubId}`} className="underline">Retour à l&apos;espace du personnel</Link>
    </>
  );
}
