import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { rolesDansClub } from "@/lib/roles";
import { LIBELLES_FORMULES, LIBELLES_STATUTS_COMPETITION } from "@/lib/competitions";
import { ajouterJours, aujourdhui, libelleJour } from "@/lib/departs";
import { creerCompetition } from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";

const champ = "w-full rounded border border-neutral-300 px-3 py-2";

export default function Competitions({ params }: PageProps<"/club/[clubId]/competitions">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <Contenu params={params} />
      </Suspense>
    </main>
  );
}

async function Contenu({ params }: Pick<PageProps<"/club/[clubId]/competitions">, "params">) {
  const { clubId } = await params;
  const { roles } = await exigerRole(clubId);
  const mesRoles = rolesDansClub(roles, clubId);
  const organise = mesRoles.some((r) => r === "sportif" || r === "admin");
  const supabase = await createClient();
  const [{ data: club }, { data: competitions }, { data: parcours }] = await Promise.all([
    supabase.from("clubs").select("nom").eq("id", clubId).single(),
    supabase.from("competitions").select("id, nom, jour, formule, statut").eq("club_id", clubId).order("jour", { ascending: false }),
    supabase.from("parcours").select("id, nom, nb_trous").eq("club_id", clubId).order("nom"),
  ]);
  const jour = ajouterJours(aujourdhui(), 14);

  return (
    <>
      <h1 className="text-2xl font-semibold">Compétitions · {club?.nom}</h1>
      {competitions?.length ? (
        <ul className="flex flex-col divide-y divide-neutral-200 rounded border border-neutral-200">
          {competitions.map((c) => (
            <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-2 p-3">
              <Link href={`/club/${clubId}/competitions/${c.id}`} className="font-medium underline">{c.nom}</Link>
              <span className="text-sm text-neutral-600">
                {libelleJour(c.jour)} · {LIBELLES_FORMULES[c.formule as keyof typeof LIBELLES_FORMULES]} · {LIBELLES_STATUTS_COMPETITION[c.statut as keyof typeof LIBELLES_STATUTS_COMPETITION]}
              </span>
            </li>
          ))}
        </ul>
      ) : <p>Aucune compétition pour l&apos;instant.</p>}

      {organise ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Nouvelle compétition</h2>
          {!parcours?.length ? (
            <p className="text-sm text-red-700">
              Il faut d&apos;abord saisir le parcours (pars et difficulté des trous) :{" "}
              <Link href={`/club/${clubId}/parcours`} className="underline">page Parcours</Link>.
            </p>
          ) : (
            <FormDepart action={creerCompetition} libelle="Créer la compétition" className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="club_id" value={clubId} />
              <label className="flex flex-col gap-1 sm:col-span-2">Nom
                <input name="nom" required placeholder="Ex. : President's Cup" className={champ} />
              </label>
              <label className="flex flex-col gap-1">Date
                <input name="jour" type="date" required defaultValue={jour} className={champ} />
              </label>
              <label className="flex flex-col gap-1">Inscriptions jusqu&apos;au
                <input name="date_limite_inscription" type="date" required defaultValue={ajouterJours(jour, -2)} className={champ} />
              </label>
              <label className="flex flex-col gap-1">Parcours
                <select name="parcours_id" className={champ}>
                  {parcours.map((p) => <option key={p.id} value={p.id}>{p.nom} ({p.nb_trous} trous)</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">Formule
                <select name="formule" className={champ}>
                  {Object.entries(LIBELLES_FORMULES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">Pourcentage de l&apos;index
                <input name="pourcentage_index" type="number" min={0} max={100} defaultValue={100} className={champ} />
              </label>
              <label className="flex flex-col gap-1">Droit de jeu (FCFA, réglé à l&apos;accueil)
                <input name="droit_jeu" inputMode="numeric" defaultValue={0} className={champ} />
              </label>
              <label className="flex flex-col gap-1">Premier départ
                <input name="heure_premier_depart" type="time" defaultValue="08:00" className={champ} />
              </label>
              <label className="flex flex-col gap-1">Joueurs par partie
                <select name="taille_parties" defaultValue="4" className={champ}>
                  <option value="2">2</option><option value="3">3</option><option value="4">4</option>
                </select>
              </label>
            </FormDepart>
          )}
        </section>
      ) : null}

      <Link href={`/club/${clubId}`} className="underline">Retour à l&apos;espace du personnel</Link>
    </>
  );
}
