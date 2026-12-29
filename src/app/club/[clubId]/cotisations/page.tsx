import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { LigneMembre } from "@/lib/membres";
import { rolesDansClub } from "@/lib/roles";
import { aujourdhui } from "@/lib/departs";
import { PREMIERE_SAISON, calculerSolde, dateEnLettres, echeanceCotisation, etatAffiche, formaterFCFA, lireSaison, type EtatCotisation } from "@/lib/cotisations";
import { genererCotisations } from "../actions";
import { Cadre, Chiffres, Pastille, Titre } from "@/app/composants/cadre";
import { Formulaire } from "../formulaire";

export default function PageCotisations({ params, searchParams }: PageProps<"/club/[clubId]/cotisations">) {
  return <Cadre params={params}><Contenu params={params} searchParams={searchParams} /></Cadre>;
}

type Ligne = {
  joueur_id: string; nom: string; categorie: LigneMembre["categorie"]; formule: string | null; titulaire: string | null;
  du: number | null; paye: number; reste: number; etat: EtatCotisation | null;
};

async function Contenu({ params, searchParams }: PageProps<"/club/[clubId]/cotisations">) {
  const { clubId } = await params;
  const { roles } = await exigerRole(clubId, ["accueil", "admin", "comite"]);
  const saison = lireSaison((await searchParams).saison);
  const peutGenerer = rolesDansClub(roles, clubId).some((r) => r === "accueil" || r === "admin");

  const supabase = await createClient();
  const [{ data: club }, { data: adhesions, error }, { data: cotisations }, { data: tarifs }] = await Promise.all([
    supabase.from("clubs").select("nom, fin_grace_cotisation").eq("id", clubId).maybeSingle(),
    supabase.from("adhesions").select("joueur_id, categorie, statut, formule, titulaire_id, joueurs!adhesions_joueur_id_fkey(prenom, nom)").eq("club_id", clubId),
    supabase.from("cotisations").select("joueur_id, libelle, montant_du, paiements_cotisation(montant)")
      .eq("club_id", clubId).eq("saison", saison).eq("nature", "cotisation"),
    supabase.from("formules_cotisation").select("libelle, montant")
      .eq("club_id", clubId).eq("saison", saison).eq("nature", "cotisation").order("ordre"),
  ]);
  if (error) throw new Error(`Lecture des cotisations impossible : ${error.message}`);

  const parJoueur = new Map((cotisations ?? []).map((c) => [c.joueur_id, c]));
  const noms = new Map((adhesions ?? []).map((a) => {
    const j = a.joueurs as unknown as { prenom: string; nom: string };
    return [a.joueur_id, `${j.nom} ${j.prenom}`];
  }));
  const lignes: Ligne[] = (adhesions ?? [])
    .filter((a) => a.statut === "actif" || parJoueur.has(a.joueur_id))
    .map((a) => {
      const j = a.joueurs as unknown as { prenom: string; nom: string };
      const c = parJoueur.get(a.joueur_id);
      const solde = c ? calculerSolde(c.montant_du, c.paiements_cotisation.map((p) => p.montant)) : null;
      return {
        joueur_id: a.joueur_id, nom: `${j.nom} ${j.prenom}`, categorie: a.categorie,
        formule: c?.libelle ?? a.formule, titulaire: a.titulaire_id ? noms.get(a.titulaire_id) ?? "?" : null,
        du: c?.montant_du ?? null, paye: solde?.paye ?? 0, reste: solde?.reste ?? 0, etat: solde?.etat ?? null,
      };
    })
    .sort((x, y) => x.nom.localeCompare(y.nom, "fr", { sensitivity: "base" }));

  const jour = aujourdhui();
  const finGrace = club?.fin_grace_cotisation as string | null | undefined;
  const echeance = (l: Ligne) => echeanceCotisation(saison, l.reste, finGrace, jour);
  const enRetard = lignes.filter((l) => echeance(l) === "retard").length;
  const total = (f: (l: Ligne) => number) => lignes.reduce((s, l) => s + f(l), 0);
  const sansCotisation = lignes.filter((l) => l.du === null && !l.titulaire).length;

  const encaisse = total((l) => l.paye);
  const du = total((l) => l.du ?? 0);
  const part = du > 0 ? Math.min(100, Math.round((encaisse / du) * 100)) : 0;

  return (
    <>
      <Titre detail={club?.nom} action={(
        <nav aria-label="Saison" className="flex gap-2">
          {saison > PREMIERE_SAISON ? <Link href={`?saison=${saison - 1}`} className="bouton bouton-clair">{saison - 1}</Link> : null}
          <Link href={`?saison=${saison + 1}`} className="bouton bouton-clair">{saison + 1}</Link>
        </nav>
      )}>Cotisations {saison}</Titre>

      <div className="flex flex-col gap-2">
        <Chiffres valeurs={[
          { libelle: "encaissé", valeur: formaterFCFA(encaisse) },
          { libelle: "reste à encaisser", valeur: formaterFCFA(total((l) => l.reste)) },
          { libelle: "total dû", valeur: formaterFCFA(du) },
        ]} />
        <div role="img" aria-label={`${part} % encaissé`} className="h-2.5 overflow-hidden rounded-full bg-trait">
          <div className="h-full rounded-full bg-marque" style={{ width: `${part}%` }} />
        </div>
      </div>

      {finGrace && Number(finGrace.slice(0, 4)) === saison ? (
        <p className={`message ${enRetard > 0 ? "bg-alerte-pale text-alerte" : "bg-marque-pale text-marque"}`}>
          {jour <= finGrace
            ? `Période de grâce jusqu'au ${dateEnLettres(finGrace)} inclus : personne n'est en retard d'ici là.`
            : `Période de grâce terminée le ${dateEnLettres(finGrace)}. En retard : ${enRetard}.`}
        </p>
      ) : null}

      <section className="flex flex-col items-start gap-3">
        {tarifs?.length ? (
          <details className="carte w-full">
            <summary className="font-semibold text-marque">Tarifs {saison}</summary>
            <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
              {tarifs.map((t) => (
                <div key={t.libelle} className="flex justify-between gap-3 border-b border-trait py-2">
                  <dt>{t.libelle}</dt><dd className="font-semibold whitespace-nowrap tabular-nums">{formaterFCFA(t.montant)}</dd>
                </div>
              ))}
            </dl>
          </details>
        ) : (
          <p className="message bg-alerte-pale text-alerte">
            Aucun tarif fixé pour {saison}. L&apos;administrateur du club les saisit dans les réglages du club.
          </p>
        )}
        {peutGenerer && sansCotisation > 0 && tarifs?.length ? (
          <Formulaire action={genererCotisations} libelle={`Créer les cotisations ${saison} manquantes (${sansCotisation})`}
            libelleEnCours="Création…">
            <input type="hidden" name="club_id" value={clubId} />
            <input type="hidden" name="saison" value={saison} />
          </Formulaire>
        ) : null}
      </section>

      {lignes.length === 0 ? <p className="text-encre-2">Aucun membre actif pour cette saison.</p> : (
        <ul className="carte flex flex-col divide-y divide-trait p-0! sm:p-0!">
          {lignes.map((l) => {
            const etat = l.etat ? etatAffiche(l.etat, echeance(l)) : null;
            return (
            <li key={l.joueur_id}>
              <Link href={`/club/${clubId}/membres/${l.joueur_id}`}
                className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3 hover:bg-marque-pale sm:grid-cols-[1fr_16rem_10rem]">
                <span className="font-semibold">{l.nom}</span>
                <span className="col-start-1 row-start-2 text-sm text-encre-2 sm:col-start-2 sm:row-start-1 sm:text-right">
                  {l.du === null ? "" : l.reste > 0 ? <>Reste <strong className="text-encre tabular-nums">{formaterFCFA(l.reste)}</strong> sur {formaterFCFA(l.du)}</> : formaterFCFA(l.du)}
                </span>
                <span className="col-start-1 row-start-3 text-sm text-encre-2 sm:row-start-2">
                  {l.titulaire ? `Rattaché à ${l.titulaire}` : l.formule ?? <span className="text-refus">Formule à préciser</span>}
                </span>
                <span className="col-start-2 row-span-3 row-start-1 justify-self-end sm:col-start-3 sm:row-span-2">
                  <Pastille ton={etat?.ton ?? "neutre"}>
                    {etat ? etat.libelle : l.titulaire ? "Couvert" : "Pas de cotisation"}
                  </Pastille>
                </span>
              </Link>
            </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
