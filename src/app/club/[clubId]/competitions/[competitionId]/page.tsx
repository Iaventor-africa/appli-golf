import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { rolesDansClub } from "@/lib/roles";
import { LIBELLES_FORMULES, LIBELLES_STATUTS_COMPETITION, enEquipe } from "@/lib/competitions";
import { formaterFCFA } from "@/lib/cotisations";
import { heureCourte, libelleJour } from "@/lib/departs";
import {
  basculerDroitPaye, changerStatutCompetition, desinscrireCompetition, inscrireCompetition, modifierDepartCompetition,
  publierTirage, rejoindreEquipe, tirerDeparts, validerCarte,
} from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";
import { Classements, FormCarte, ListeDepartsCompetition, PastilleCarte, chargerCompetition, libelleHandicap } from "@/app/composants-competition";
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
  const { competition: c, trous, inscrits, cartes } = donnees;

  const supabase = await createClient();
  const { data: membres } = encaisse
    ? await supabase.from("adhesions").select("joueur_id, joueurs!adhesions_joueur_id_fkey(prenom, nom)").eq("club_id", clubId)
    : { data: [] };
  const dejaInscrits = new Set(inscrits.flatMap((i) => [i.joueur_id, i.partenaire_id]));
  const choix = (membres ?? []).filter((m) => !dejaInscrits.has(m.joueur_id)).map((m) => {
    const j = m.joueurs as unknown as { prenom: string; nom: string };
    return { id: m.joueur_id, nom: `${j.nom} ${j.prenom}` };
  }).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const prochain = { brouillon: "inscriptions", inscriptions: null, tirage_publie: "terminee", terminee: null }[c.statut];
  const equipe = enEquipe(c.formule);
  const seuls = equipe ? inscrits.filter((i) => !i.partenaire_id) : [];
  const nbJoueurs = inscrits.length + inscrits.filter((i) => i.partenaire_id).length;
  const payes = inscrits.filter((i) => i.droit_paye).length + inscrits.filter((i) => i.droit_paye_partenaire).length;
  // Équipe partie seule (nombre impair) : personne en face pour contresigner, le secrétariat le fait.
  const partieSeule = (id: string) => {
    const moi = inscrits.find((i) => i.inscription_id === id);
    return equipe && Boolean(moi?.heure_depart) && !moi!.est_moi && inscrits.filter((i) => i.heure_depart === moi!.heure_depart).length === 1;
  };

  return (
    <>
      <Titre detail={<>{libelleJour(c.jour)} · {c.parcours?.nom} · {LIBELLES_FORMULES[c.formule]} ({libelleHandicap(c)})</>}
        action={<Pastille ton={c.statut === "brouillon" ? "alerte" : c.statut === "terminee" ? "neutre" : "ok"}>{LIBELLES_STATUTS_COMPETITION[c.statut]}</Pastille>}>
        {c.nom}
      </Titre>
      <Chiffres valeurs={[
        { libelle: equipe ? "équipes" : "inscrits", valeur: inscrits.length - seuls.length },
        { libelle: "droits de jeu payés", valeur: `${payes} / ${nbJoueurs}` },
        { libelle: "cartes validées", valeur: inscrits.filter((i) => i.statut_carte === "validee").length },
        { libelle: "droit de jeu", valeur: formaterFCFA(c.droit_jeu) },
      ]} />
      <p className="text-sm text-encre-2">Inscriptions en ligne jusqu&apos;au {libelleJour(c.date_limite_inscription)}.</p>

      {organise && prochain ? (
        <FormDepart action={changerStatutCompetition}
          libelle={prochain === "inscriptions" ? "Ouvrir les inscriptions" : "Clôturer la compétition"} style="discret">
          <input type="hidden" name="competition_id" value={c.id} />
          <input type="hidden" name="statut" value={prochain} />
        </FormDepart>
      ) : null}

      <section className="carte flex flex-col gap-4">
        <h2 className="text-xl text-marque">Inscrits ({nbJoueurs})</h2>
        {encaisse && c.statut !== "terminee" && choix.length ? (
          <FormDepart action={inscrireCompetition} libelle="Inscrire">
            <input type="hidden" name="competition_id" value={c.id} />
            <select name="joueur_id" className={champ} aria-label="Membre">
              {choix.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
            {equipe ? (
              <select name="partenaire_id" className={champ} aria-label="Partenaire">
                <option value="">Partenaire : plus tard</option>
                {choix.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
              </select>
            ) : null}
          </FormDepart>
        ) : null}
        <div className="-mx-4 overflow-x-auto sm:-mx-5">
        <table className={`w-full text-left text-sm ${equipe ? "min-w-[56rem]" : "min-w-[40rem]"}`}>
          <thead className="border-b border-trait text-encre-2">
            <tr><th className="py-2 pl-4 font-semibold sm:pl-5">{equipe ? "Équipe" : "Joueur"}</th><th className="font-semibold">{equipe ? "Handicap" : "Index de jeu"}</th><th className="font-semibold">Départ</th><th className="font-semibold">Droit payé</th><th className="font-semibold">Carte</th><th /></tr>
          </thead>
          <tbody className="divide-y divide-trait">
            {inscrits.map((i) => (
              <tr key={i.inscription_id} className="align-middle">
                <td className="py-2 pr-3 pl-4 font-semibold sm:pl-5">
                  {i.nom}
                  {equipe && !i.partenaire_id ? (
                    encaisse && c.statut !== "terminee" ? (
                      <FormDepart action={rejoindreEquipe} libelle="Compléter" style="discret" className="mt-1 flex flex-wrap items-center gap-1 font-normal">
                        <input type="hidden" name="inscription_id" value={i.inscription_id} />
                        <select name="joueur_id" required defaultValue="" className={champ} aria-label={`Partenaire de ${i.nom}`}>
                          <option value="" disabled>Partenaire…</option>
                          {seuls.filter((s) => s !== i).map((s) => <option key={s.joueur_id} value={s.joueur_id}>{s.nom} (inscrit seul)</option>)}
                          {choix.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
                        </select>
                      </FormDepart>
                    ) : <span className="block font-normal text-encre-2">Sans partenaire</span>
                  ) : null}
                </td>
                <td>{equipe && !i.partenaire_id ? "—" : i.index_jeu}</td>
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
                  {[
                    { joueur: "joueur", nom: i.nom_joueur, paye: i.droit_paye },
                    ...(i.partenaire_id ? [{ joueur: "partenaire", nom: i.nom_partenaire, paye: i.droit_paye_partenaire }] : []),
                  ].map((d) => (
                    <div key={d.joueur} className="flex items-center gap-2 py-0.5">
                      {encaisse ? (
                        <FormDepart action={basculerDroitPaye} libelle={d.paye ? "Oui" : "Non"} style={d.paye ? "discret" : "danger"} className="flex">
                          <input type="hidden" name="inscription_id" value={i.inscription_id} />
                          <input type="hidden" name="joueur" value={d.joueur} />
                          <input type="hidden" name="droit_paye" value={d.paye ? "non" : "oui"} />
                        </FormDepart>
                      ) : d.paye ? "Oui" : "Non"}
                      {equipe ? <span>{d.nom}</span> : null}
                    </div>
                  ))}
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

      {organise && (c.statut === "inscriptions" || c.statut === "tirage_publie") && inscrits.length ? (
        <section className="carte flex flex-col gap-4">
          <h2 className="text-xl text-marque">Tirage des départs</h2>
          <p className="text-encre-2">
            {equipe ? "Parties de deux équipes" : `Parties de ${c.taille_parties}`} à partir de {heureCourte(c.heure_premier_depart)}, au pas de la feuille de départs du club.
            Ajustez ensuite les heures dans le tableau, puis publiez : les créneaux seront bloqués à la réservation.
          </p>
          {seuls.length ? (
            <p className="message message-refus">Sans partenaire : {seuls.map((i) => i.nom).join(", ")}. Complétez ou retirez avant le tirage.</p>
          ) : equipe && inscrits.length % 2 ? (
            <p className="message message-refus">
              Nombre d&apos;équipes impair : une équipe partira seule. Sa carte sera contresignée par le secrétariat sportif.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <FormDepart action={tirerDeparts} libelle="Tirage par index" style="discret">
              <input type="hidden" name="competition_id" value={c.id} />
              <input type="hidden" name="methode" value="index" />
              <input type="hidden" name="unite" value={equipe ? "équipes" : "joueurs"} />
            </FormDepart>
            <FormDepart action={tirerDeparts} libelle="Tirage au hasard" style="discret">
              <input type="hidden" name="competition_id" value={c.id} />
              <input type="hidden" name="methode" value="hasard" />
              <input type="hidden" name="unite" value={equipe ? "équipes" : "joueurs"} />
            </FormDepart>
            <FormDepart action={publierTirage} libelle={c.statut === "tirage_publie" ? "Republier les départs" : "Publier les départs"}>
              <input type="hidden" name="competition_id" value={c.id} />
            </FormDepart>
          </div>
          {inscrits.some((i) => i.heure_depart) ? <ListeDepartsCompetition inscrits={inscrits} /> : null}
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
                    <FormCarte carte={carte} trous={trous} modifiable={c.statut === "tirage_publie" && carte.statut_carte !== "validee"}
                      peutSigner={c.statut === "tirage_publie" && carte.statut_carte === "en_saisie" && partieSeule(carte.inscription_id) && Object.keys(carte.scores).length === trous.length} />
                    {carte.statut_carte === "signee" ? (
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
          <Classements cartes={cartes} trous={trous} formule={c.formule} />
        </section>
      ) : null}

      <Link href={`/club/${clubId}/competitions`} className="lien">Toutes les compétitions</Link>
    </>
  );
}
