import Link from "next/link";
import { Suspense } from "react";
import { exigerConnexion, lireMaFiche } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_FORMULES, LIBELLES_STATUTS_COMPETITION } from "@/lib/competitions";
import { aujourdhui, libelleJour } from "@/lib/departs";

export default function MesCompetitions() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-4 sm:p-8">
      <h1 className="text-2xl font-semibold">Compétitions</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <Contenu />
      </Suspense>
    </main>
  );
}

async function Contenu() {
  const utilisateur = await exigerConnexion("/competitions");
  const fiche = await lireMaFiche(utilisateur);
  const supabase = await createClient();
  // La sécurité de la base ne renvoie que les compétitions publiées des clubs dont on est membre.
  const [{ data: competitions }, { data: inscriptions }] = await Promise.all([
    supabase.from("competitions").select("id, nom, jour, formule, statut, date_limite_inscription, clubs(nom)")
      .neq("statut", "brouillon").order("jour", { ascending: false }),
    fiche ? supabase.from("inscriptions_competition").select("competition_id").eq("joueur_id", fiche.id) : Promise.resolve({ data: [] }),
  ]);
  const inscrit = new Set((inscriptions ?? []).map((i) => i.competition_id));
  const jour = aujourdhui();
  if (!competitions?.length) return <p>Aucune compétition publiée dans vos clubs pour l&apos;instant.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {competitions.map((c) => (
        <li key={c.id} className="rounded border border-neutral-200 p-3">
          <Link href={`/competitions/${c.id}`} className="font-medium underline">{c.nom}</Link>
          <p className="text-sm text-neutral-600">
            {(c.clubs as unknown as { nom: string }).nom} · {libelleJour(c.jour)} · {LIBELLES_FORMULES[c.formule as keyof typeof LIBELLES_FORMULES]}
          </p>
          <p className="text-sm">
            {inscrit.has(c.id) ? "Vous êtes inscrit · " : ""}
            {c.statut === "inscriptions" && jour <= c.date_limite_inscription
              ? `Inscriptions jusqu'au ${libelleJour(c.date_limite_inscription)}`
              : LIBELLES_STATUTS_COMPETITION[c.statut as keyof typeof LIBELLES_STATUTS_COMPETITION]}
          </p>
        </li>
      ))}
    </ul>
  );
}
