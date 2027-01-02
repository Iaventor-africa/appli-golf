import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerConnexion } from "@/lib/auth";
import { LIBELLES_STATUTS_COMPETITION, coupsRecusCarte, libelleFormule } from "@/lib/competitions";
import { formaterFCFA } from "@/lib/cotisations";
import { aujourdhui, heureCourte, libelleJour } from "@/lib/departs";
import { desinscrireCompetition, inscrireCompetition, signerCarte } from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";
import { Cadre, Pastille, Titre } from "@/app/composants/cadre";
import { Classements, ListeDepartsCompetition, PastilleCarte, chargerCompetition } from "@/app/composants-competition";
import { SaisieCarte, type JoueurPartie } from "./saisie-carte";

export default function Competition({ params }: PageProps<"/competitions/[competitionId]">) {
  return <Cadre largeur="moyenne"><Contenu params={params} /></Cadre>;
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
  // Ma partie : ma carte et celles des joueurs que je marque.
  const partie = inscrits.filter((i) => i.est_moi || i.je_marque);
  const joueurs: JoueurPartie[] = partie.map((i) => {
    const carte = cartes.find((x) => x.inscription_id === i.inscription_id)!;
    return {
      inscription_id: i.inscription_id, nom: i.nom, index_jeu: i.index_jeu, est_moi: i.est_moi,
      validee: i.statut_carte === "validee", scores: carte.scores, recus: coupsRecusCarte(i.index_jeu, trous, c.formule),
    };
  }).sort((a, b) => Number(b.est_moi) - Number(a.est_moi));

  return (
    <>
      <Titre detail={<>{libelleJour(c.jour)} · {c.parcours?.nom} · {libelleFormule(c.formule, c.pourcentage_index)}</>}>{c.nom}</Titre>

      <div className="flex flex-wrap items-center gap-2">
        <Pastille ton={c.statut === "inscriptions" ? "ok" : c.statut === "tirage_publie" ? "accent" : "neutre"}>
          {c.statut === "tirage_publie" && !inscrits.some((i) => i.heure_depart) ? "Saisie ouverte" : LIBELLES_STATUTS_COMPETITION[c.statut]}
        </Pastille>
        {moi ? <Pastille ton="accent">Vous êtes inscrit</Pastille> : null}
        {c.droit_jeu ? <span className="text-sm text-encre-2">Droit de jeu {formaterFCFA(c.droit_jeu)}, réglé à l&apos;accueil</span> : null}
      </div>

      {moi?.heure_depart && c.statut !== "inscriptions" ? (
        <div className="carte flex items-center gap-5 border-l-6 border-l-accent">
          <p className="text-3xl font-bold text-accent tabular-nums">{heureCourte(moi.heure_depart)}</p>
          <div>
            <p className="font-semibold">Votre départ</p>
            <p className="text-sm text-encre-2">
              Avec {partie.filter((i) => !i.est_moi).map((i) => i.nom).join(", ") || "personne pour l'instant"}{c.pourcentage_index ? ` · index de jeu ${moi.index_jeu}` : ""}
            </p>
          </div>
        </div>
      ) : null}

      {ouvertes ? (
        moi ? (
          <FormDepart action={desinscrireCompetition} libelle="Me désinscrire" style="danger">
            <input type="hidden" name="inscription_id" value={moi.inscription_id} />
          </FormDepart>
        ) : (
          <FormDepart action={inscrireCompetition} libelle={`M'inscrire (jusqu'au ${libelleJour(c.date_limite_inscription)})`} className="flex flex-col gap-2 sm:items-start">
            <input type="hidden" name="competition_id" value={c.id} />
          </FormDepart>
        )
      ) : null}

      {saisie && joueurs.length && trous.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Carte de score</h2>
          <p className="text-encre-2">
            Notez les coups de chaque joueur de votre partie, trou par trou. À la fin, chaque carte est contresignée par
            un autre joueur de la partie, puis validée par le secrétariat sportif.
          </p>
          <SaisieCarte joueurs={joueurs} trous={trous} formule={c.formule} />
          <ul className="flex flex-col gap-2">
            {partie.map((i) => {
              const carte = cartes.find((x) => x.inscription_id === i.inscription_id)!;
              const saisis = Object.keys(carte.scores).length;
              const complete = saisis === trous.length;
              return (
                <li key={i.inscription_id} className="carte flex flex-wrap items-center gap-3">
                  <div className="min-w-40 flex-1">
                    <p className="font-semibold">{i.nom}{i.est_moi ? " (moi)" : ""}</p>
                    <p className="text-sm text-encre-2">{complete ? "Carte complète" : `${saisis} trou${saisis > 1 ? "s" : ""} sur ${trous.length}`}</p>
                  </div>
                  <PastilleCarte statut={i.statut_carte} />
                  {i.je_marque && complete && i.statut_carte === "en_saisie" ? (
                    <FormDepart action={signerCarte} libelle="Contresigner" className="flex flex-wrap gap-2">
                      <input type="hidden" name="inscription_id" value={i.inscription_id} />
                    </FormDepart>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {c.statut !== "inscriptions" && inscrits.some((i) => i.heure_depart) ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Départs</h2>
          <ListeDepartsCompetition inscrits={inscrits} sansIndex={c.pourcentage_index === 0} />
        </section>
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl">Inscrits ({inscrits.length})</h2>
          <p className="text-encre-2">{inscrits.map((i) => i.nom).join(" · ") || "Personne pour l'instant."}</p>
        </section>
      )}

      {saisie || c.statut === "terminee" ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Classement{c.statut === "terminee" ? "" : " en direct"}</h2>
          <Classements cartes={cartes} trous={trous} formule={c.formule} sansIndex={c.pourcentage_index === 0} />
        </section>
      ) : null}

      <Link href="/competitions" className="lien">Toutes les compétitions</Link>
    </>
  );
}
