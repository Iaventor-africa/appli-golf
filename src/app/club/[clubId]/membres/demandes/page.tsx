import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLES_DEMANDES } from "@/lib/demandes-attente";
import { dateCourte, fichesProbables, type FicheSansCompte, type LigneDemande } from "@/lib/demandes";
import { accepterDemande, rattacherDemande, refuserDemande } from "@/app/actions-adhesions";
import { FormDepart } from "@/app/formulaire-depart";
import { Cadre, Pastille, Titre } from "@/app/composants/cadre";
import { ChampsAdhesion, lireChoixFiche, type ChoixFiche } from "../champs-fiche";

export default function PageDemandes({ params }: PageProps<"/club/[clubId]/membres/demandes">) {
  return <Cadre params={params} largeur="moyenne"><Contenu params={params} /></Cadre>;
}

async function Contenu({ params }: Pick<PageProps<"/club/[clubId]/membres/demandes">, "params">) {
  const { clubId } = await params;
  await exigerRole(clubId, ROLES_DEMANDES);
  const supabase = await createClient();
  const [{ data, error }, { data: sansCompte, error: e2 }, choix] = await Promise.all([
    supabase.rpc("demandes_du_club", { club: clubId }),
    supabase.from("adhesions").select("joueur_id, joueurs!adhesions_joueur_id_fkey!inner(prenom, nom, telephone)")
      .eq("club_id", clubId).is("joueurs.compte_id", null),
    lireChoixFiche(clubId),
  ]);
  if (error || e2) throw new Error(`Lecture des demandes d'adhésion impossible : ${(error ?? e2)!.message}`);

  const demandes = (data ?? []) as LigneDemande[];
  const enAttente = demandes.filter((d) => d.statut === "en_attente");
  const traitees = demandes.filter((d) => d.statut !== "en_attente")
    .sort((a, b) => (b.traitee_le ?? "").localeCompare(a.traitee_le ?? ""));
  const fiches: FicheSansCompte[] = (sansCompte ?? [])
    .map((a) => ({ id: a.joueur_id, ...(a.joueurs as unknown as Omit<FicheSansCompte, "id">) }))
    .sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, "fr", { sensitivity: "base" }));

  return (
    <>
      <div>
        <Link href={`/club/${clubId}/membres`} className="lien">Membres</Link>
        <Titre detail="Des joueurs ont créé leur compte et demandent à rejoindre le club.">Demandes d&apos;adhésion</Titre>
      </div>

      {enAttente.length ? (
        <ul className="flex flex-col gap-4">
          {enAttente.map((d) => <CarteDemande key={d.id} clubId={clubId} demande={d} fiches={fiches} choix={choix} />)}
        </ul>
      ) : <p className="carte">Aucune demande en attente.</p>}

      {traitees.length ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Traitées ces 90 derniers jours</h2>
          <ul className="carte flex flex-col divide-y divide-trait p-0! sm:p-0!">
            {traitees.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{d.nom} {d.prenom}</span>
                  <span className="block text-sm text-encre-2">
                    {d.traitee_le ? `Le ${dateCourte(d.traitee_le)}` : ""}{d.traitee_par_nom ? ` par ${d.traitee_par_nom}` : ""}
                    {d.motif_refus ? ` · ${d.motif_refus}` : ""}
                  </span>
                </span>
                <Pastille ton={d.statut === "acceptee" ? "ok" : "refus"}>{d.statut === "acceptee" ? "Acceptée" : "Refusée"}</Pastille>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function CarteDemande({ clubId, demande: d, fiches, choix }: {
  clubId: string; demande: LigneDemande; fiches: FicheSansCompte[]; choix: ChoixFiche;
}) {
  const probables = fichesProbables(d, fiches);
  const autres = fiches.filter((f) => !probables.includes(f));
  const caches = (
    <>
      <input type="hidden" name="club_id" value={clubId} />
      <input type="hidden" name="demande_id" value={d.id} />
    </>
  );
  const option = (f: FicheSansCompte) => <option key={f.id} value={f.id}>{f.nom} {f.prenom}{f.telephone ? ` · ${f.telephone}` : ""}</option>;
  return (
    <li className="carte flex flex-col gap-4">
      <div>
        <h2 className="text-lg">{d.prenom} {d.nom}</h2>
        <p className="text-sm break-words text-encre-2">
          Demande du {dateCourte(d.cree_le)} · {d.telephone ?? "pas de téléphone"}{d.email ? ` · ${d.email}` : ""}
        </p>
        {d.message ? <p className="mt-2 break-words whitespace-pre-line">« {d.message} »</p> : null}
      </div>

      {probables.length ? (
        <p className="message bg-alerte-pale text-alerte">
          Le club a déjà une fiche qui ressemble : {probables.map((f) => `${f.prenom} ${f.nom}`).join(", ")}.
          Si c&apos;est la même personne, reliez son compte à cette fiche pour éviter un doublon.
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        {fiches.length ? (
          <details open={probables.length > 0}>
            <summary className="bouton bouton-clair w-full">Déjà membre : relier à sa fiche</summary>
            <FormDepart action={rattacherDemande} libelle="Relier le compte" className="flex flex-col gap-3 py-3">
              {caches}
              <label className="etiquette">Fiche du membre (sans compte)
                <select name="fiche_id" required defaultValue={probables.length === 1 ? probables[0].id : ""} className="champ">
                  <option value="">— Choisir —</option>
                  {probables.map(option)}
                  {autres.map(option)}
                </select>
              </label>
            </FormDepart>
          </details>
        ) : null}
        <details>
          <summary className={`bouton w-full ${probables.length ? "bouton-clair" : "bouton-principal"}`}>Accepter comme nouveau membre</summary>
          <FormDepart action={accepterDemande} libelle="Confirmer l'adhésion" className="flex flex-col gap-3 py-3">
            {caches}
            <div className="grid gap-4 sm:grid-cols-2"><ChampsAdhesion choix={choix} /></div>
          </FormDepart>
        </details>
        <details>
          <summary className="bouton bouton-danger w-full">Refuser</summary>
          <FormDepart action={refuserDemande} libelle="Confirmer le refus" style="danger" className="flex flex-col gap-3 py-3">
            {caches}
            <label className="etiquette">Motif (le joueur le verra)
              <input name="motif" required maxLength={300} className="champ" />
            </label>
          </FormDepart>
        </details>
      </div>
    </li>
  );
}
