import Link from "next/link";
import { exigerConnexion, lireMaFiche } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_STATUTS_COMPETITION, libelleFormule, type Formule } from "@/lib/competitions";
import { aujourdhui, libelleJour } from "@/lib/departs";
import { Cadre, Pastille, Titre } from "@/app/composants/cadre";
import { Icone } from "@/app/composants/icones";

export default function MesCompetitions() {
  return <Cadre largeur="moyenne"><Contenu /></Cadre>;
}

async function Contenu() {
  const utilisateur = await exigerConnexion("/competitions");
  const fiche = await lireMaFiche(utilisateur);
  const supabase = await createClient();
  // La sécurité de la base ne renvoie que les compétitions publiées des clubs dont on est membre.
  const [{ data: competitions }, { data: inscriptions }] = await Promise.all([
    supabase.from("competitions").select("id, nom, jour, formule, pourcentage_index, statut, date_limite_inscription, clubs(nom)")
      .neq("statut", "brouillon").order("jour", { ascending: false }),
    fiche ? supabase.from("inscriptions_competition").select("competition_id").eq("joueur_id", fiche.id) : Promise.resolve({ data: [] }),
  ]);
  const inscrit = new Set((inscriptions ?? []).map((i) => i.competition_id));
  const jour = aujourdhui();

  return (
    <>
      <Titre detail="Inscrivez-vous, retrouvez votre départ et tenez votre carte de score sur votre téléphone.">Compétitions</Titre>
      {competitions?.length ? (
        <ul className="flex flex-col gap-3">
          {competitions.map((c) => {
            const ouvertes = c.statut === "inscriptions" && jour <= c.date_limite_inscription;
            return (
              <li key={c.id}>
                <Link href={`/competitions/${c.id}`} className="carte flex items-center gap-4 hover:border-marque">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-marque-pale text-marque"><Icone nom="trophee" className="size-6" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-bold">{c.nom}</span>
                    <span className="block text-sm text-encre-2 first-letter:uppercase">
                      {libelleJour(c.jour)} · {libelleFormule(c.formule as Formule, c.pourcentage_index)} · {(c.clubs as unknown as { nom: string }).nom}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-2">
                      {inscrit.has(c.id) ? <Pastille ton="accent">Inscrit</Pastille> : null}
                      <Pastille ton={ouvertes ? "ok" : "neutre"}>
                        {ouvertes ? `Inscriptions jusqu'au ${libelleJour(c.date_limite_inscription)}`
                          : LIBELLES_STATUTS_COMPETITION[c.statut as keyof typeof LIBELLES_STATUTS_COMPETITION]}
                      </Pastille>
                    </span>
                  </span>
                  <Icone nom="droite" className="size-5 text-marque" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-encre-2">Aucune compétition publiée dans vos clubs pour l&apos;instant.</p>}
    </>
  );
}
