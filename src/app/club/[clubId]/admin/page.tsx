import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_ROLES, type RolePersonnel } from "@/lib/roles";

export default function AdministrationClub({ params }: PageProps<"/club/[clubId]/admin">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <ContenuAdministration params={params} />
      </Suspense>
    </main>
  );
}

async function ContenuAdministration({ params }: Pick<PageProps<"/club/[clubId]/admin">, "params">) {
  const { clubId } = await params;
  await exigerRole(clubId, ["admin"]);
  const supabase = await createClient();
  const [{ data: club }, { data: personnel }] = await Promise.all([
    supabase.from("clubs").select("nom, intervalle_departs_min, joueurs_max_par_depart, reservation_jours_avance")
      .eq("id", clubId).maybeSingle(),
    supabase.from("roles").select("role, joueurs(prenom, nom)").eq("club_id", clubId),
  ]);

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
