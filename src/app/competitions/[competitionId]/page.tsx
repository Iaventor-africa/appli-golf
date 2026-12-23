import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { exigerConnexion } from "@/lib/auth";
import { LIBELLES_FORMULES, LIBELLES_STATUTS_COMPETITION } from "@/lib/competitions";
import { formaterFCFA } from "@/lib/cotisations";
import { aujourdhui, heureCourte, libelleJour } from "@/lib/departs";
import { desinscrireCompetition, inscrireCompetition } from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";
import { Classements, FormCarte, ListeDepartsCompetition, chargerCompetition } from "@/app/composants-competition";

export default function Competition({ params }: PageProps<"/competitions/[competitionId]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <Contenu params={params} />
      </Suspense>
    </main>
  );
}

async function Contenu({ params }: Pick<PageProps<"/competitions/[competitionId]">, "params">) {
  const { competitionId } = await params;
  await exigerConnexion(`/competitions/${competitionId}`);
  const donnees = await chargerCompetition(competitionId);
  if (!donnees) notFound();
  const { competition: c, trous, inscrits, cartes } = donnees;
  const moi = inscrits.find((i) => i.est_moi);
  const ouvertes = c.statut === "inscriptions" && aujourdhui() <= c.date_limite_inscription;
  const saisie = c.statut === "tirage_publie";
  // Ma carte, et celles des joueurs de ma partie (je suis leur marqueur).
  const aSaisir = cartes.filter((carte) => inscrits.find((i) => i.inscription_id === carte.inscription_id && (i.est_moi || i.je_marque)));

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{c.nom}</h1>
        <p className="text-sm text-neutral-600">
          {libelleJour(c.jour)} · {c.parcours?.nom} · {LIBELLES_FORMULES[c.formule]} · droit de jeu {formaterFCFA(c.droit_jeu)}, réglé à l&apos;accueil
        </p>
        <p className="text-sm font-medium">
          {LIBELLES_STATUTS_COMPETITION[c.statut]}
          {moi?.heure_depart && c.statut !== "inscriptions" ? ` · votre départ : ${heureCourte(moi.heure_depart)}` : ""}
        </p>
      </div>

      {ouvertes ? (
        moi ? (
          <FormDepart action={desinscrireCompetition} libelle="Me désinscrire" style="danger">
            <input type="hidden" name="inscription_id" value={moi.inscription_id} />
          </FormDepart>
        ) : (
          <FormDepart action={inscrireCompetition} libelle={`M'inscrire (jusqu'au ${libelleJour(c.date_limite_inscription)})`}>
            <input type="hidden" name="competition_id" value={c.id} />
          </FormDepart>
        )
      ) : null}

      {saisie && aSaisir.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Cartes de ma partie</h2>
          <p className="text-sm text-neutral-600">
            Saisissez votre carte et celles des joueurs que vous marquez. Une fois complète, la carte d&apos;un joueur est
            contresignée par un autre joueur de la partie, puis validée par le secrétariat.
          </p>
          {aSaisir.map((carte) => {
            const i = inscrits.find((x) => x.inscription_id === carte.inscription_id)!;
            return (
              <FormCarte key={carte.inscription_id} carte={carte} trous={trous}
                modifiable={carte.statut_carte !== "validee"}
                peutSigner={i.je_marque && carte.statut_carte === "en_saisie" && Object.keys(carte.scores).length === trous.length} />
            );
          })}
        </section>
      ) : null}

      {c.statut !== "inscriptions" && inscrits.some((i) => i.heure_depart) ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Départs</h2>
          <ListeDepartsCompetition inscrits={inscrits} />
        </section>
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Inscrits ({inscrits.length})</h2>
          <p className="text-sm">{inscrits.map((i) => i.nom).join(" · ") || "Personne pour l'instant."}</p>
        </section>
      )}

      {saisie || c.statut === "terminee" ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Classement</h2>
          <Classements cartes={cartes} trous={trous} formule={c.formule} />
        </section>
      ) : null}

      <Link href="/competitions" className="underline">Toutes les compétitions</Link>
    </>
  );
}
