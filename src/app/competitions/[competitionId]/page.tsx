import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerConnexion } from "@/lib/auth";
import { LIBELLES_FORMULES, LIBELLES_STATUTS_COMPETITION, REGLES_SCRAMBLE, coupsRecusCarte, enEquipe } from "@/lib/competitions";
import { formaterFCFA } from "@/lib/cotisations";
import { aujourdhui, heureCourte, libelleJour } from "@/lib/departs";
import { desinscrireCompetition, inscrireCompetition, quitterEquipe, rejoindreEquipe, signerCarte } from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";
import { Cadre, Pastille, Titre } from "@/app/composants/cadre";
import { Classements, ListeDepartsCompetition, PastilleCarte, chargerCompetition, libelleHandicap } from "@/app/composants-competition";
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
  const equipe = enEquipe(c.formule);
  // Joueurs à rejoindre : impossible quand mon équipe est déjà complète.
  const libres = equipe && !moi?.partenaire_id ? inscrits.filter((i) => !i.partenaire_id && !i.est_moi) : [];
  const nbJoueurs = inscrits.length + inscrits.filter((i) => i.partenaire_id).length;
  const saisie = c.statut === "tirage_publie";
  // Ma partie : ma carte et celles des joueurs que je marque.
  const partie = inscrits.filter((i) => i.est_moi || i.je_marque);
  const joueurs: JoueurPartie[] = partie.map((i) => {
    const carte = cartes.find((x) => x.inscription_id === i.inscription_id)!;
    return {
      inscription_id: i.inscription_id, nom: i.nom, index_jeu: i.index_jeu, est_moi: i.est_moi,
      validee: i.statut_carte === "validee", scores: carte.scores, recus: equipe ? {} : coupsRecusCarte(i.index_jeu, trous),
    };
  }).sort((a, b) => Number(b.est_moi) - Number(a.est_moi));

  return (
    <>
      <Titre detail={<>{libelleJour(c.jour)} · {c.parcours?.nom} · {LIBELLES_FORMULES[c.formule]}</>}>{c.nom}</Titre>

      <div className="flex flex-wrap items-center gap-2">
        <Pastille ton={c.statut === "inscriptions" ? "ok" : c.statut === "tirage_publie" ? "accent" : "neutre"}>
          {LIBELLES_STATUTS_COMPETITION[c.statut]}
        </Pastille>
        {moi ? <Pastille ton="accent">Vous êtes inscrit</Pastille> : null}
        {c.droit_jeu ? <span className="text-sm text-encre-2">Droit de jeu {formaterFCFA(c.droit_jeu)}, réglé à l&apos;accueil</span> : null}
      </div>

      {equipe ? (
        <details className="carte">
          <summary className="lien">Règles du scramble à 2</summary>
          <dl className="mt-3 flex flex-col gap-3">
            {[...REGLES_SCRAMBLE, {
              titre: "Score net",
              texte: `Handicap d'équipe : ${libelleHandicap(c)}, arrondi à l'entier le plus proche. Il est retiré du total des coups joués.`,
            }].map((r) => (
              <div key={r.titre}><dt className="font-semibold">{r.titre}</dt><dd className="text-encre-2">{r.texte}</dd></div>
            ))}
          </dl>
        </details>
      ) : null}

      {moi?.heure_depart && c.statut !== "inscriptions" ? (
        <div className="carte flex items-center gap-5 border-l-6 border-l-accent">
          <p className="text-3xl font-bold text-accent tabular-nums">{heureCourte(moi.heure_depart)}</p>
          <div>
            <p className="font-semibold">Votre départ{moi.nom_partenaire ? ` · ${moi.nom}` : ""}</p>
            <p className="text-sm text-encre-2">
              {equipe ? "Contre" : "Avec"} {partie.filter((i) => !i.est_moi).map((i) => i.nom).join(", ") || "personne pour l'instant"} · {equipe ? "handicap d'équipe" : "index de jeu"} {moi.index_jeu}
            </p>
          </div>
        </div>
      ) : null}

      {ouvertes ? (
        moi?.partenaire_id ? (
          <div className="carte flex flex-col gap-3">
            <p><strong>Votre équipe :</strong> {moi.nom} · handicap d&apos;équipe {moi.index_jeu}</p>
            <FormDepart action={quitterEquipe} libelle="Quitter l'équipe" style="danger">
              <input type="hidden" name="inscription_id" value={moi.inscription_id} />
            </FormDepart>
            <p className="text-sm text-encre-2">Votre partenaire reste inscrit et pourra faire équipe avec un autre joueur.</p>
          </div>
        ) : moi ? (
          <FormDepart action={desinscrireCompetition} libelle="Me désinscrire" style="danger">
            <input type="hidden" name="inscription_id" value={moi.inscription_id} />
          </FormDepart>
        ) : (
          <FormDepart action={inscrireCompetition} libelle={`M'inscrire${equipe ? " sans partenaire" : ""} (jusqu'au ${libelleJour(c.date_limite_inscription)})`} className="flex flex-col gap-2 sm:items-start">
            <input type="hidden" name="competition_id" value={c.id} />
          </FormDepart>
        )
      ) : null}

      {ouvertes && equipe && !moi?.partenaire_id ? (
        <section className="carte flex flex-col gap-3">
          <h2 className="text-xl">{moi ? "Il vous manque un partenaire" : "Faire équipe"}</h2>
          <p className="text-encre-2">
            {libres.length ? "Choisissez un joueur qui cherche un partenaire."
              : moi ? "Demandez à votre partenaire d'ouvrir cette page et de choisir votre nom."
              : "Personne n'attend de partenaire. Inscrivez-vous : l'autre joueur choisira ensuite votre nom ici."}
          </p>
          {libres.map((i) => (
            <FormDepart key={i.inscription_id} action={rejoindreEquipe} libelle={`Faire équipe avec ${i.nom}`} style="discret">
              <input type="hidden" name="inscription_id" value={i.inscription_id} />
            </FormDepart>
          ))}
        </section>
      ) : null}

      {saisie && joueurs.length && trous.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Carte de score</h2>
          <p className="text-encre-2">
            {equipe
              ? "Notez les coups de chaque équipe, trou par trou. À la fin, la carte est contresignée par un joueur de l'autre équipe, puis validée par le secrétariat sportif."
              : "Notez les coups de chaque joueur de votre partie, trou par trou. À la fin, chaque carte est contresignée par un autre joueur de la partie, puis validée par le secrétariat sportif."}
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
                    <p className="font-semibold">{i.nom}{i.est_moi ? (equipe ? " (nous)" : " (moi)") : ""}</p>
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
          <ListeDepartsCompetition inscrits={inscrits} />
        </section>
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl">Inscrits ({nbJoueurs})</h2>
          <p className="text-encre-2">{inscrits.map((i) => (equipe && !i.partenaire_id ? `${i.nom} (cherche un partenaire)` : i.nom)).join(" · ") || "Personne pour l'instant."}</p>
        </section>
      )}

      {saisie || c.statut === "terminee" ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Classement{c.statut === "terminee" ? "" : " en direct"}</h2>
          <Classements cartes={cartes} trous={trous} formule={c.formule} />
        </section>
      ) : null}

      <Link href="/competitions" className="lien">Toutes les compétitions</Link>
    </>
  );
}
