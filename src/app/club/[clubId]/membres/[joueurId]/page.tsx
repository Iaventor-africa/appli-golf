import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_CATEGORIES, afficherIndex, type LigneMembre } from "@/lib/membres";
import { rolesDansClub } from "@/lib/roles";
import { aujourdhui } from "@/lib/departs";
import {
  LIBELLES_MODES, LIBELLES_NATURES, PREMIERE_SAISON, calculerSolde, echeanceCotisation, etatAffiche, formaterFCFA, saisonCourante,
  type ModePaiement, type NatureSomme,
} from "@/lib/cotisations";
import { ajouterDroitEntree, annulerPaiement, enregistrerPaiement, modifierMembre } from "../../actions";
import { Cadre, Pastille } from "@/app/composants/cadre";
import { Formulaire } from "../../formulaire";
import { ChampsFiche, lireChoixFiche } from "../champs-fiche";

type Paiement = {
  id: number; montant: number; mode: ModePaiement; recu_le: string;
  annule_paiement_id: number | null; motif: string | null;
};
type Cotisation = {
  id: string; saison: number; nature: NatureSomme; libelle: string | null; montant_du: number;
  paiements_cotisation: Paiement[];
};

export default function FicheMembre({ params }: PageProps<"/club/[clubId]/membres/[joueurId]">) {
  return <Cadre params={params} largeur="moyenne"><Contenu params={params} /></Cadre>;
}

async function Contenu({ params }: Pick<PageProps<"/club/[clubId]/membres/[joueurId]">, "params">) {
  const { clubId, joueurId } = await params;
  const { roles } = await exigerRole(clubId);
  const mesRoles = rolesDansClub(roles, clubId);
  const peutModifier = mesRoles.some((r) => r === "accueil" || r === "admin");
  const voitCotisations = peutModifier || mesRoles.includes("comite");

  const supabase = await createClient();
  const saison = saisonCourante();
  const [{ data: adhesion }, { data: cotisations }, choix, { data: droitsEntree }, { data: rattaches }, { data: club }] = await Promise.all([
    supabase.from("adhesions")
      .select("categorie, statut, index_courant, formule, titulaire_id, joueurs!adhesions_joueur_id_fkey(prenom, nom, telephone, email, date_naissance, compte_id)")
      .eq("club_id", clubId).eq("joueur_id", joueurId).maybeSingle(),
    voitCotisations
      ? supabase.from("cotisations")
        .select("id, saison, nature, libelle, montant_du, paiements_cotisation(id, montant, mode, recu_le, annule_paiement_id, motif)")
        .eq("club_id", clubId).eq("joueur_id", joueurId).gte("saison", PREMIERE_SAISON).order("saison", { ascending: false }).order("nature")
      : Promise.resolve({ data: [] as Cotisation[] }),
    lireChoixFiche(clubId, joueurId),
    supabase.from("formules_cotisation").select("id, libelle, montant")
      .eq("club_id", clubId).eq("saison", saison).eq("nature", "droit_entree").order("ordre"),
    supabase.from("adhesions").select("joueur_id, joueurs!adhesions_joueur_id_fkey(prenom, nom)").eq("club_id", clubId).eq("titulaire_id", joueurId),
    supabase.from("clubs").select("fin_grace_cotisation").eq("id", clubId).maybeSingle(),
  ]);
  if (!adhesion) notFound();
  const j = adhesion.joueurs as unknown as {
    prenom: string; nom: string; telephone: string | null; email: string | null;
    date_naissance: string | null; compte_id: string | null;
  };
  const liste = (cotisations ?? []) as Cotisation[];
  const titulaire = choix.titulaires.find((t) => t.id === adhesion.titulaire_id);
  const aDroitEntree = liste.some((c) => c.nature === "droit_entree");

  return (
    <>
      <div className="flex flex-col gap-2">
        <Link href={`/club/${clubId}/membres`} className="lien self-start">Membres</Link>
        <h1 className="text-[1.75rem] text-marque">{j.prenom} {j.nom}</h1>
        <p className="flex flex-wrap gap-2">
          <Pastille ton={adhesion.statut === "actif" ? "ok" : "refus"}>
            {LIBELLES_CATEGORIES[adhesion.categorie as LigneMembre["categorie"]]} · {adhesion.statut}
          </Pastille>
          <Pastille ton="accent">Index {afficherIndex(adhesion.index_courant)}</Pastille>
          <Pastille>{j.compte_id ? "A un compte" : "Sans compte"}</Pastille>
        </p>
        <p className="text-sm text-encre-2">
          Formule : {adhesion.formule ?? "à préciser"}
          {titulaire ? <> · rattaché à <Link href={`/club/${clubId}/membres/${titulaire.id}`} className="lien">{titulaire.nom}</Link></> : null}
          {rattaches?.length ? <> · couvre aussi {rattaches.map((r) => {
            const rj = r.joueurs as unknown as { prenom: string; nom: string };
            return `${rj.prenom} ${rj.nom}`;
          }).join(", ")}</> : null}
        </p>
      </div>

      {peutModifier ? (
        <section className="carte order-last flex flex-col gap-4">
          <h2 className="text-xl text-marque">Fiche</h2>
          <Formulaire action={modifierMembre} libelle="Enregistrer la fiche">
            <input type="hidden" name="club_id" value={clubId} />
            <input type="hidden" name="joueur_id" value={joueurId} />
            <ChampsFiche valeurs={{ ...j, categorie: adhesion.categorie, formule: adhesion.formule, titulaire_id: adhesion.titulaire_id }} choix={choix} />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="etiquette">Statut
                <select name="statut" defaultValue={adhesion.statut} className="champ">
                  <option value="actif">Actif</option>
                  <option value="suspendu">Suspendu</option>
                </select>
              </label>
              <label className="etiquette">Motif (si le statut change)
                <input name="motif" placeholder="Ex. : cotisation non réglée" className="champ" />
              </label>
            </div>
          </Formulaire>
        </section>
      ) : (
        <p className="carte">Téléphone : {j.telephone ?? "—"} · E-mail : {j.email ?? "—"}</p>
      )}

      {voitCotisations ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-xl">Cotisations</h2>
          {titulaire ? (
            <p className="text-sm text-encre-2">Sa cotisation est comprise dans celle de {titulaire.nom}.</p>
          ) : liste.every((c) => c.saison !== saison || c.nature !== "cotisation") ? (
            <p className="text-sm text-encre-2">
              Pas encore de cotisation {saison} pour ce membre. Elle se crée depuis la page{" "}
              <Link href={`/club/${clubId}/cotisations?saison=${saison}`} className="lien">Cotisations</Link>.
            </p>
          ) : null}
          {peutModifier && !aDroitEntree && !titulaire && droitsEntree?.length ? (
            <Formulaire action={ajouterDroitEntree} libelle="Ajouter le droit d'entrée" className="carte flex flex-wrap items-end gap-3 [&>button]:self-end">
              <input type="hidden" name="club_id" value={clubId} />
              <input type="hidden" name="joueur_id" value={joueurId} />
              <label className="etiquette">Droit d&apos;entrée {saison}
                <select name="formule_id" className="champ">
                  {droitsEntree.map((d) => <option key={d.id} value={d.id}>{d.libelle} · {formaterFCFA(d.montant)}</option>)}
                </select>
              </label>
            </Formulaire>
          ) : null}
          {liste.map((c) => (
            <CarteCotisation key={c.id} cotisation={c} clubId={clubId} peutEncaisser={peutModifier} finGrace={club?.fin_grace_cotisation} />
          ))}
        </section>
      ) : null}
    </>
  );
}

function CarteCotisation({ cotisation: c, clubId, peutEncaisser, finGrace }: {
  cotisation: Cotisation; clubId: string; peutEncaisser: boolean; finGrace?: string | null;
}) {
  const paiements = [...c.paiements_cotisation].sort((a, b) => a.id - b.id);
  const solde = calculerSolde(c.montant_du, paiements.map((p) => p.montant));
  const etat = etatAffiche(solde.etat, c.nature === "cotisation" ? echeanceCotisation(c.saison, solde.reste, finGrace, aujourdhui()) : null);
  const annules = new Set(paiements.map((p) => p.annule_paiement_id).filter((x) => x !== null));

  return (
    <div className="carte flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg">
          {LIBELLES_NATURES[c.nature]} {c.saison}
          {c.libelle ? <span className="block text-sm font-normal text-encre-2">{c.libelle}</span> : null}
        </h3>
        <Pastille ton={etat.ton}>{etat.libelle}</Pastille>
        <p className="w-full">
          <strong className="text-xl tabular-nums">{formaterFCFA(solde.reste > 0 ? solde.reste : solde.paye)}</strong>{" "}
          <span className="text-encre-2">{solde.reste > 0 ? `à payer sur ${formaterFCFA(c.montant_du)}` : "payés"}</span>
        </p>
      </div>

      {paiements.length > 0 ? (
        <ul className="flex flex-col divide-y divide-trait border-y border-trait">
          {paiements.map((p) => (
            <li key={p.id} className="flex flex-col gap-1 py-2.5">
              <span className={annules.has(p.id) ? "text-encre-2 line-through" : ""}>
                {new Date(p.recu_le).toLocaleDateString("fr-FR")} · {formaterFCFA(p.montant)} · {LIBELLES_MODES[p.mode]}
                {p.montant < 0 ? ` · annulation : ${p.motif}` : ""}
              </span>
              {peutEncaisser && p.montant > 0 && !annules.has(p.id) ? (
                <details>
                  <summary className="py-1 text-sm font-semibold text-refus">Annuler ce paiement</summary>
                  <Formulaire action={annulerPaiement} libelle="Confirmer l'annulation" className="mt-2 flex flex-col gap-2">
                    <input type="hidden" name="club_id" value={clubId} />
                    <input type="hidden" name="paiement_id" value={p.id} />
                    <input name="motif" required placeholder="Motif (obligatoire)" className="champ" />
                  </Formulaire>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {peutEncaisser && solde.reste > 0 ? (
        <Formulaire action={enregistrerPaiement} libelle="Enregistrer le paiement" className="grid items-end gap-3 sm:grid-cols-3">
          <input type="hidden" name="club_id" value={clubId} />
          <input type="hidden" name="cotisation_id" value={c.id} />
          <label className="etiquette">Montant (FCFA)
            <input name="montant" inputMode="numeric" required defaultValue={solde.reste} className="champ" />
          </label>
          <label className="etiquette">Mode
            <select name="mode" defaultValue="especes" className="champ">
              {Object.entries(LIBELLES_MODES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="etiquette">Reçu le
            <input name="recu_le" type="date" className="champ" />
          </label>
        </Formulaire>
      ) : null}
    </div>
  );
}
