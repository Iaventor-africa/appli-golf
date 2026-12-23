import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_ROLES, type RolePersonnel } from "@/lib/roles";
import { LIBELLES_CATEGORIES } from "@/lib/membres";
import { lireSaison } from "@/lib/cotisations";
import { enregistrerTarifs } from "../actions";
import { Formulaire, champ } from "../formulaire";

export default function AdministrationClub({ params, searchParams }: PageProps<"/club/[clubId]/admin">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <ContenuAdministration params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ContenuAdministration({ params, searchParams }: PageProps<"/club/[clubId]/admin">) {
  const { clubId } = await params;
  const saison = lireSaison((await searchParams).saison);
  await exigerRole(clubId, ["admin"]);
  const supabase = await createClient();
  const [{ data: club }, { data: personnel }, { data: tarifs }] = await Promise.all([
    supabase.from("clubs").select("nom, intervalle_departs_min, joueurs_max_par_depart, reservation_jours_avance")
      .eq("id", clubId).maybeSingle(),
    supabase.from("roles").select("role, joueurs(prenom, nom)").eq("club_id", clubId),
    supabase.from("tarifs_cotisation").select("categorie, montant").eq("club_id", clubId).eq("saison", saison),
  ]);
  const tarif = new Map((tarifs ?? []).map((t) => [t.categorie as string, t.montant]));

  return (
    <>
      <h1 className="text-2xl font-semibold">Administration · {club?.nom}</h1>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Paramètres des départs</h2>
        <p className="text-sm">
          Un départ toutes les {club?.intervalle_departs_min} minutes, {club?.joueurs_max_par_depart} joueurs au
          maximum, réservation ouverte {club?.reservation_jours_avance} jours à l&apos;avance.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Tarifs des cotisations {saison}</h2>
        <p className="text-sm text-neutral-600">
          En FCFA, par catégorie. Laissez vide une catégorie qui ne paie pas de cotisation.{" "}
          <a href={`?saison=${saison + 1}`} className="underline">Préparer {saison + 1}</a>
        </p>
        <Formulaire action={enregistrerTarifs} libelle="Enregistrer les tarifs" className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="club_id" value={clubId} />
          <input type="hidden" name="saison" value={saison} />
          {Object.entries(LIBELLES_CATEGORIES).map(([categorie, libelle]) => (
            <label key={categorie} className="flex flex-col gap-1 text-sm">{libelle}
              <input name={`tarif_${categorie}`} inputMode="numeric" defaultValue={tarif.get(categorie) ?? ""}
                className={champ} />
            </label>
          ))}
        </Formulaire>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Personnel</h2>
        <ul className="list-disc pl-5 text-sm">
          {(personnel ?? []).map((p, i) => {
            const j = p.joueurs as unknown as { prenom: string; nom: string } | null;
            return <li key={i}>{j ? `${j.prenom} ${j.nom}` : "?"} · {LIBELLES_ROLES[p.role as RolePersonnel]}</li>;
          })}
        </ul>
      </section>

      <Link href={`/club/${clubId}`} className="underline">Retour à l&apos;espace du personnel</Link>
    </>
  );
}
