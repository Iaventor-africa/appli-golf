import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { rolesDansClub } from "@/lib/roles";
import { LIBELLES_CARTES, LIBELLES_FORMULES, LIBELLES_STATUTS_COMPETITION } from "@/lib/competitions";
import { formaterFCFA } from "@/lib/cotisations";
import { heureCourte, libelleJour } from "@/lib/departs";
import {
  basculerDroitPaye, changerStatutCompetition, desinscrireCompetition, inscrireCompetition, modifierDepartCompetition,
  publierTirage, tirerDeparts, validerCarte,
} from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";
import { Classements, FormCarte, ListeDepartsCompetition, chargerCompetition } from "@/app/composants-competition";

const champ = "rounded border border-neutral-300 px-2 py-1 text-sm";

export default function GererCompetition({ params }: PageProps<"/club/[clubId]/competitions/[competitionId]">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 p-4 sm:p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <Contenu params={params} />
      </Suspense>
    </main>
  );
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
    ? await supabase.from("adhesions").select("joueur_id, joueurs(prenom, nom)").eq("club_id", clubId)
    : { data: [] };
  const dejaInscrits = new Set(inscrits.map((i) => i.joueur_id));
  const choix = (membres ?? []).filter((m) => !dejaInscrits.has(m.joueur_id)).map((m) => {
    const j = m.joueurs as unknown as { prenom: string; nom: string };
    return { id: m.joueur_id, nom: `${j.nom} ${j.prenom}` };
  }).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const prochain = { brouillon: "inscriptions", inscriptions: null, tirage_publie: "terminee", terminee: null }[c.statut];
  const payes = inscrits.filter((i) => i.droit_paye).length;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{c.nom}</h1>
        <p className="text-sm text-neutral-600">
          {libelleJour(c.jour)} · {c.parcours?.nom} · {LIBELLES_FORMULES[c.formule]} ({c.pourcentage_index} % de l&apos;index) ·
          inscriptions jusqu&apos;au {libelleJour(c.date_limite_inscription)} · droit de jeu {formaterFCFA(c.droit_jeu)}
        </p>
        <p className="text-sm font-medium">{LIBELLES_STATUTS_COMPETITION[c.statut]}</p>
      </div>

      {organise && prochain ? (
        <FormDepart action={changerStatutCompetition}
          libelle={prochain === "inscriptions" ? "Ouvrir les inscriptions" : "Clôturer la compétition"} style="discret">
          <input type="hidden" name="competition_id" value={c.id} />
          <input type="hidden" name="statut" value={prochain} />
        </FormDepart>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Inscrits ({inscrits.length}) · droit de jeu payé : {payes}</h2>
        {encaisse && c.statut !== "terminee" && choix.length ? (
          <FormDepart action={inscrireCompetition} libelle="Inscrire">
            <input type="hidden" name="competition_id" value={c.id} />
            <select name="joueur_id" className={champ} aria-label="Membre">
              {choix.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
          </FormDepart>
        ) : null}
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-300">
            <tr><th className="py-1">Joueur</th><th>Index de jeu</th><th>Départ</th><th>Droit payé</th><th>Carte</th><th /></tr>
          </thead>
          <tbody>
            {inscrits.map((i) => (
              <tr key={i.inscription_id} className="border-b border-neutral-100 align-top">
                <td className="py-1">{i.nom}</td>
                <td>{i.index_jeu}</td>
                <td>
                  {organise && c.statut !== "terminee" ? (
                    <FormDepart action={modifierDepartCompetition} libelle="OK" style="discret" className="flex gap-1">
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
                <td>{LIBELLES_CARTES[i.statut_carte]}</td>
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
      </section>

      {organise && (c.statut === "inscriptions" || c.statut === "tirage_publie") && inscrits.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Tirage des départs</h2>
          <p className="text-sm text-neutral-600">
            Parties de {c.taille_parties} à partir de {heureCourte(c.heure_premier_depart)}, au pas de la feuille de départs du club.
            Ajustez ensuite les heures dans le tableau, puis publiez : les créneaux seront bloqués à la réservation.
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
            <FormDepart action={publierTirage} libelle={c.statut === "tirage_publie" ? "Republier les départs" : "Publier les départs"}>
              <input type="hidden" name="competition_id" value={c.id} />
            </FormDepart>
          </div>
          {inscrits.some((i) => i.heure_depart) ? <ListeDepartsCompetition inscrits={inscrits} /> : null}
        </section>
      ) : null}

      {c.statut === "tirage_publie" || c.statut === "terminee" ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Cartes</h2>
          {organise ? (
            <details>
              <summary className="cursor-pointer text-sm text-green-800">Saisir ou corriger une carte</summary>
              <div className="mt-2 flex flex-col gap-3">
                {cartes.map((carte) => (
                  <div key={carte.inscription_id} className="flex flex-col gap-1">
                    <FormCarte carte={carte} trous={trous} modifiable={c.statut === "tirage_publie" && carte.statut_carte !== "validee"} peutSigner={false} />
                    {carte.statut_carte === "signee" ? (
                      <FormDepart action={validerCarte} libelle="Valider la carte">
                        <input type="hidden" name="inscription_id" value={carte.inscription_id} />
                        <input type="hidden" name="valider" value="oui" />
                      </FormDepart>
                    ) : null}
                    {carte.statut_carte !== "en_saisie" ? (
                      <FormDepart action={validerCarte} libelle="Renvoyer en saisie" style="danger">
                        <input type="hidden" name="inscription_id" value={carte.inscription_id} />
                        <input type="hidden" name="valider" value="non" />
                        <input name="motif" required placeholder="Motif (obligatoire)" className={champ} />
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

      <Link href={`/club/${clubId}/competitions`} className="underline">Toutes les compétitions</Link>
    </>
  );
}
