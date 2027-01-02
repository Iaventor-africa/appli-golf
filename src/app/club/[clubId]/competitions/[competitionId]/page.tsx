import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { rolesDansClub } from "@/lib/roles";
import { LIBELLES_STATUTS_COMPETITION, libelleFormule } from "@/lib/competitions";
import { formaterFCFA } from "@/lib/cotisations";
import { heureCourte, libelleJour } from "@/lib/departs";
import {
  basculerCartesEnLigne, basculerDroitPaye, changerStatutCompetition, desinscrireCompetition, fixerIndexJeu, inscrireCompetition, inscrireNomCompetition, modifierDepartCompetition,
  publierTirage, renommerInscrit, tirerDeparts, validerCarte,
} from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";
import { Classements, FormCarte, ListeDepartsCompetition, PastilleCarte, chargerCompetition } from "@/app/composants-competition";
import { JoueursEquipes } from "./joueurs-equipes";
import { Cadre, Chiffres, Pastille, Titre } from "@/app/composants/cadre";

const champ = "champ min-h-10 w-auto py-1";

export default function GererCompetition({ params }: PageProps<"/club/[clubId]/competitions/[competitionId]">) {
  return <Cadre params={params} largeur="large"><Contenu params={params} /></Cadre>;
}

async function Contenu({ params }: Pick<PageProps<"/club/[clubId]/competitions/[competitionId]">, "params">) {
  const { clubId, competitionId } = await params;
  const { roles } = await exigerRole(clubId);
  const mesRoles = rolesDansClub(roles, clubId);
  const organise = mesRoles.some((r) => r === "sportif" || r === "admin");
  const encaisse = organise || mesRoles.includes("accueil");
  const donnees = await chargerCompetition(competitionId);
  if (!donnees || donnees.competition.club_id !== clubId) notFound();
  const { competition: c, trous, inscrits, cartes, joueurs } = donnees;

  const supabase = await createClient();
  const { data: membres } = encaisse
    ? await supabase.from("adhesions").select("joueur_id, joueurs!adhesions_joueur_id_fkey(prenom, nom)").eq("club_id", clubId)
    : { data: [] };
  const { data: acces } = organise
    ? await supabase.from("acces_cartes").select("adresse, ouvert").eq("competition_id", c.id).maybeSingle() : { data: null };
  const dejaInscrits = new Set(inscrits.map((i) => i.joueur_id));
  const choix = (membres ?? []).filter((m) => !dejaInscrits.has(m.joueur_id)).map((m) => {
    const j = m.joueurs as unknown as { prenom: string; nom: string };
    return { id: m.joueur_id, nom: `${j.nom} ${j.prenom}` };
  }).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const prochain = { brouillon: "inscriptions", inscriptions: null, tirage_publie: "terminee", terminee: null }[c.statut];
  // Inscrits par leur nom (équipe, joueur sans fiche) : personne ne contresigne dans l'appli, le secrétariat valide directement.
  const sansFiche = new Set(inscrits.filter((i) => !i.joueur_id).map((i) => i.inscription_id));
  const payes = inscrits.filter((i) => i.droit_paye).length;

  return (
    <>
      <Titre detail={<>{libelleJour(c.jour)} · {c.parcours?.nom} · {libelleFormule(c.formule, c.pourcentage_index)} ({c.pourcentage_index ? `${c.pourcentage_index} % de l'index` : "sans index"})</>}
        action={<Pastille ton={c.statut === "brouillon" ? "alerte" : c.statut === "terminee" ? "neutre" : "ok"}>{c.statut === "tirage_publie" && !inscrits.some((i) => i.heure_depart) ? "Saisie ouverte" : LIBELLES_STATUTS_COMPETITION[c.statut]}</Pastille>}>
        {c.nom}
      </Titre>
      <Chiffres valeurs={[
        { libelle: "inscrits", valeur: inscrits.length },
        { libelle: "droits de jeu payés", valeur: `${payes} / ${inscrits.length}` },
        { libelle: "cartes validées", valeur: inscrits.filter((i) => i.statut_carte === "validee").length },
        { libelle: "droit de jeu", valeur: formaterFCFA(c.droit_jeu) },
      ]} />
      <p className="text-sm text-encre-2">Inscriptions en ligne jusqu&apos;au {libelleJour(c.date_limite_inscription)}.</p>

      {organise && c.statut !== "terminee" && (joueurs.length || sansFiche.size) ? (
        <section className="carte flex flex-col gap-3">
          <h2 className="text-xl text-marque">Joueurs et équipes ({joueurs.length})</h2>
          <p className="text-encre-2">Notez le handicap de chacun, puis choisissez son équipe. Le handicap sert à former les équipes : il ne change pas l&apos;index de jeu de l&apos;équipe.</p>
          <JoueursEquipes competitionId={c.id} joueurs={joueurs} equipes={inscrits.filter((i) => !i.joueur_id).map((i) => ({ id: i.inscription_id, nom: i.nom }))} />
        </section>
      ) : null}

      {organise && prochain ? (
        <FormDepart action={changerStatutCompetition}
          libelle={prochain === "inscriptions" ? "Ouvrir les inscriptions" : "Clôturer la compétition"} style="discret">
          <input type="hidden" name="competition_id" value={c.id} />
          <input type="hidden" name="statut" value={prochain} />
        </FormDepart>
      ) : null}

      <section className="carte flex flex-col gap-4">
        <h2 className="text-xl text-marque">Inscrits ({inscrits.length})</h2>
        {encaisse && c.statut !== "terminee" && choix.length ? (
          <FormDepart action={inscrireCompetition} libelle="Inscrire">
            <input type="hidden" name="competition_id" value={c.id} />
            <select name="joueur_id" className={champ} aria-label="Membre">
              {choix.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
          </FormDepart>
        ) : null}
        {encaisse && c.statut !== "terminee" ? (
          <FormDepart action={inscrireNomCompetition} libelle="Inscrire ce nom">
            <input type="hidden" name="competition_id" value={c.id} />
            <input name="nom" required maxLength={60} placeholder="Équipe, ou joueur sans fiche" className={champ} aria-label="Équipe ou joueur sans fiche" />
          </FormDepart>
        ) : null}
        <div className="-mx-4 overflow-x-auto sm:-mx-5">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-trait text-encre-2">
            <tr><th className="py-2 pl-4 font-semibold sm:pl-5">Joueur</th><th className="font-semibold">Index de jeu</th><th className="font-semibold">Départ</th><th className="font-semibold">Droit payé</th><th className="font-semibold">Carte</th><th /></tr>
          </thead>
          <tbody className="divide-y divide-trait">
            {inscrits.map((i) => (
              <tr key={i.inscription_id} className="align-middle">
                <td className="py-2 pl-4 font-semibold sm:pl-5">
                  {encaisse && !i.joueur_id && c.statut !== "terminee" ? (
                    <FormDepart action={renommerInscrit} libelle="OK" style="discret" className="flex flex-nowrap items-center gap-1 pr-2">
                      <input type="hidden" name="inscription_id" value={i.inscription_id} />
                      <input key={i.nom} name="nom" required maxLength={60} defaultValue={i.nom} className={`${champ} w-64`} aria-label={`Nom de ${i.nom}`} />
                    </FormDepart>
                  ) : i.nom}
                </td>
                <td>
                  {organise && c.statut !== "terminee" ? (
                    <FormDepart action={fixerIndexJeu} libelle="OK" style="discret" className="flex flex-nowrap items-center gap-1 pr-2">
                      <input type="hidden" name="inscription_id" value={i.inscription_id} />
                      <input key={i.index_jeu} name="index_jeu" type="number" min={0} max={54} required defaultValue={i.index_jeu} className={`${champ} w-20`} aria-label={`Index de jeu de ${i.nom}`} />
                    </FormDepart>
                  ) : i.index_jeu}
                </td>
                <td>
                  {organise && c.statut !== "terminee" ? (
                    <FormDepart action={modifierDepartCompetition} libelle="OK" style="discret" className="flex flex-nowrap items-center gap-1">
                      <input type="hidden" name="inscription_id" value={i.inscription_id} />
                      <input name="heure_depart" type="time" defaultValue={i.heure_depart ? heureCourte(i.heure_depart) : ""} className={champ} aria-label="Heure" />
                      <input name="ordre" type="number" min={1} max={4} defaultValue={i.ordre ?? ""} className={`${champ} w-14`} aria-label="Ordre" />
                    </FormDepart>
                  ) : i.heure_depart ? heureCourte(i.heure_depart) : "—"}
                </td>
                <td>
                  {encaisse ? (
                    <FormDepart action={basculerDroitPaye} libelle={i.droit_paye ? "Oui" : "Non"} style={i.droit_paye ? "discret" : "danger"} className="flex">
                      <input type="hidden" name="inscription_id" value={i.inscription_id} />
                      <input type="hidden" name="droit_paye" value={i.droit_paye ? "non" : "oui"} />
                    </FormDepart>
                  ) : i.droit_paye ? "Oui" : "Non"}
                </td>
                <td><PastilleCarte statut={i.statut_carte} /></td>
                <td>
                  {encaisse && c.statut !== "terminee" ? (
                    <FormDepart action={desinscrireCompetition} libelle="Retirer" style="danger" className="flex">
                      <input type="hidden" name="inscription_id" value={i.inscription_id} />
                    </FormDepart>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </section>

      {acces ? (
        <section className="carte flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl text-marque">Carte en ligne des équipes</h2>
            <Pastille ton={acces.ouvert && c.statut === "tirage_publie" ? "ok" : "neutre"}>{acces.ouvert && c.statut === "tirage_publie" ? "Ouverte" : "Fermée"}</Pastille>
          </div>
          <p className="text-encre-2">Chaque équipe ouvre <Link href={`/carte/${acces.adresse}`} className="lien">/carte/{acces.adresse}</Link> et remplit sa propre carte, sans compte. Clôturer la compétition ferme aussi cet accès.</p>
          <FormDepart action={basculerCartesEnLigne} libelle={acces.ouvert ? "Fermer la carte en ligne" : "Rouvrir la carte en ligne"} style={acces.ouvert ? "danger" : "discret"}>
            <input type="hidden" name="competition_id" value={c.id} />
            <input type="hidden" name="ouvert" value={acces.ouvert ? "non" : "oui"} />
          </FormDepart>
        </section>
      ) : null}

      {organise && (c.statut === "inscriptions" || c.statut === "tirage_publie") && inscrits.length ? (
        <section className="carte flex flex-col gap-4">
          <h2 className="text-xl text-marque">Tirage des départs</h2>
          <p className="text-encre-2">
            Parties de {c.taille_parties} à partir de {heureCourte(c.heure_premier_depart)}, au pas de la feuille de départs du club.
            Ajustez ensuite les heures dans le tableau, puis publiez : les créneaux seront bloqués à la réservation.
            Les heures ne sont pas obligatoires : sans elles, ouvrez directement la saisie ; le secrétariat saisit alors les cartes.
          </p>
          <div className="flex flex-wrap gap-2">
            <FormDepart action={tirerDeparts} libelle="Tirage par index" style="discret">
              <input type="hidden" name="competition_id" value={c.id} />
              <input type="hidden" name="methode" value="index" />
            </FormDepart>
            <FormDepart action={tirerDeparts} libelle="Tirage au hasard" style="discret">
              <input type="hidden" name="competition_id" value={c.id} />
              <input type="hidden" name="methode" value="hasard" />
            </FormDepart>
            {c.statut === "inscriptions" && !inscrits.some((i) => i.heure_depart) ? (
              <FormDepart action={changerStatutCompetition} libelle="Ouvrir la saisie sans heures" style="discret">
                <input type="hidden" name="competition_id" value={c.id} />
                <input type="hidden" name="statut" value="tirage_publie" />
              </FormDepart>
            ) : null}
            <FormDepart action={publierTirage} libelle={c.statut === "tirage_publie" ? "Republier les départs" : "Publier les départs"}>
              <input type="hidden" name="competition_id" value={c.id} />
            </FormDepart>
          </div>
          {inscrits.some((i) => i.heure_depart) ? <ListeDepartsCompetition inscrits={inscrits} sansIndex={c.pourcentage_index === 0} /> : null}
        </section>
      ) : null}

      {c.statut === "tirage_publie" || c.statut === "terminee" ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Cartes et classement</h2>
          {organise ? (
            <details>
              <summary className="bouton bouton-clair">Saisir, corriger ou valider les cartes</summary>
              <div className="mt-2 flex flex-col gap-3">
                {cartes.map((carte) => (
                  <div key={carte.inscription_id} className="flex flex-col gap-2">
                    <FormCarte carte={carte} trous={trous} formule={c.formule} modifiable={c.statut === "tirage_publie" && carte.statut_carte !== "validee"} peutSigner={false} />
                    {carte.statut_carte === "signee" || (carte.statut_carte === "en_saisie" && sansFiche.has(carte.inscription_id)
                      && trous.length > 0 && Object.keys(carte.scores).length === trous.length) ? (
                      <FormDepart action={validerCarte} libelle="Valider la carte">
                        <input type="hidden" name="inscription_id" value={carte.inscription_id} />
                        <input type="hidden" name="valider" value="oui" />
                      </FormDepart>
                    ) : null}
                    {carte.statut_carte !== "en_saisie" ? (
                      <FormDepart action={validerCarte} libelle="Renvoyer en saisie" style="danger" className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="inscription_id" value={carte.inscription_id} />
                        <input type="hidden" name="valider" value="non" />
                        <input name="motif" required placeholder="Motif (obligatoire)" className="champ min-h-10 w-auto flex-1 py-1" />
                      </FormDepart>
                    ) : null}
                  </div>
                ))}
              </div>
            </details>
          ) : null}
          <Classements cartes={cartes} trous={trous} formule={c.formule} sansIndex={c.pourcentage_index === 0} />
        </section>
      ) : null}

      <Link href={`/club/${clubId}/competitions`} className="lien">Toutes les compétitions</Link>
    </>
  );
}
