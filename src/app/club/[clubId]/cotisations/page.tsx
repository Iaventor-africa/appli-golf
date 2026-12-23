import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { LigneMembre } from "@/lib/membres";
import { rolesDansClub } from "@/lib/roles";
import { LIBELLES_ETATS, calculerSolde, formaterFCFA, lireSaison, type EtatCotisation } from "@/lib/cotisations";
import { genererCotisations } from "../actions";
import { Formulaire } from "../formulaire";

export default function PageCotisations({ params, searchParams }: PageProps<"/club/[clubId]/cotisations">) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <Contenu params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Ligne = {
  joueur_id: string; nom: string; categorie: LigneMembre["categorie"]; formule: string | null; titulaire: string | null;
  du: number | null; paye: number; reste: number; etat: EtatCotisation | null;
};

async function Contenu({ params, searchParams }: PageProps<"/club/[clubId]/cotisations">) {
  const { clubId } = await params;
  const saison = lireSaison((await searchParams).saison);
  const { roles } = await exigerRole(clubId, ["accueil", "admin", "comite"]);
  const peutGenerer = rolesDansClub(roles, clubId).some((r) => r === "accueil" || r === "admin");

  const supabase = await createClient();
  const [{ data: club }, { data: adhesions, error }, { data: cotisations }, { data: tarifs }] = await Promise.all([
    supabase.from("clubs").select("nom").eq("id", clubId).maybeSingle(),
    supabase.from("adhesions").select("joueur_id, categorie, statut, formule, titulaire_id, joueurs(prenom, nom)").eq("club_id", clubId),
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

  const total = (f: (l: Ligne) => number) => lignes.reduce((s, l) => s + f(l), 0);
  const sansCotisation = lignes.filter((l) => l.du === null && !l.titulaire).length;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Cotisations {saison} · {club?.nom}</h1>
        <p className="text-sm text-neutral-600">
          Encaissé {formaterFCFA(total((l) => l.paye))} sur {formaterFCFA(total((l) => l.du ?? 0))} dû
          · reste {formaterFCFA(total((l) => l.reste))}
        </p>
      </div>

      <nav className="flex gap-4 text-sm">
        <Link href={`?saison=${saison - 1}`} className="underline">← {saison - 1}</Link>
        <Link href={`?saison=${saison + 1}`} className="underline">{saison + 1} →</Link>
      </nav>

      <section className="flex flex-col gap-2 text-sm">
        <h2 className="font-medium">Tarifs {saison}</h2>
        {tarifs?.length ? (
          <p>{tarifs.map((t) => `${t.libelle} : ${formaterFCFA(t.montant)}`).join(" · ")}</p>
        ) : (
          <p>Aucun tarif fixé pour {saison}. L&apos;administrateur du club les saisit dans la page Administration.</p>
        )}
        {peutGenerer && sansCotisation > 0 && tarifs?.length ? (
          <Formulaire action={genererCotisations} libelle={`Créer les cotisations ${saison} manquantes (${sansCotisation})`}
            libelleEnCours="Création…">
            <input type="hidden" name="club_id" value={clubId} />
            <input type="hidden" name="saison" value={saison} />
          </Formulaire>
        ) : null}
      </section>

      <table className="w-full text-left text-sm">
        <thead className="border-b border-neutral-300">
          <tr>
            <th className="py-2">Membre</th><th>Formule</th><th className="text-right">Dû</th>
            <th className="text-right">Payé</th><th className="text-right">Reste</th><th className="pl-4">État</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.joueur_id} className="border-b border-neutral-100">
              <td className="py-2">
                <Link href={`/club/${clubId}/membres/${l.joueur_id}`} className="font-medium underline">{l.nom}</Link>
              </td>
              <td>{l.titulaire ? `Rattaché à ${l.titulaire}` : l.formule ?? <span className="text-red-700">À préciser</span>}</td>
              <td className="text-right tabular-nums">{l.du === null ? "—" : formaterFCFA(l.du)}</td>
              <td className="text-right tabular-nums">{formaterFCFA(l.paye)}</td>
              <td className="text-right tabular-nums">{formaterFCFA(l.reste)}</td>
              <td className={`pl-4 ${l.etat === "payee" ? "text-green-800" : l.etat ? "text-red-700" : "text-neutral-500"}`}>
                {l.etat ? LIBELLES_ETATS[l.etat] : l.titulaire ? "Couvert" : "Pas de cotisation"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <Link href={`/club/${clubId}`} className="underline">Retour à l&apos;espace du personnel</Link>
    </>
  );
}
