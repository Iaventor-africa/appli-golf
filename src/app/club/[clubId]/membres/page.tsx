import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { rolesDansClub } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_CATEGORIES, afficherIndex, filtrerMembres, trierMembres, type LigneMembre } from "@/lib/membres";

export default function PageMembres({ params, searchParams }: PageProps<"/club/[clubId]/membres">) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <ListeMembres params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ListeMembres({ params, searchParams }: PageProps<"/club/[clubId]/membres">) {
  const { clubId } = await params;
  const { q } = await searchParams;
  const recherche = typeof q === "string" ? q : "";
  // Tout le personnel du club consulte la liste ; la RLS ne renvoie que les adhérents de ce club.
  const { roles } = await exigerRole(clubId);
  const peutAjouter = rolesDansClub(roles, clubId).some((r) => r === "accueil" || r === "admin");
  const supabase = await createClient();
  const [{ data: club }, { data, error }] = await Promise.all([
    supabase.from("clubs").select("nom").eq("id", clubId).maybeSingle(),
    supabase
      .from("adhesions")
      .select("joueur_id, categorie, statut, index_courant, joueurs(prenom, nom, telephone, compte_id)")
      .eq("club_id", clubId),
  ]);
  if (error) throw new Error(`Lecture des membres impossible : ${error.message}`);

  const membres: LigneMembre[] = (data ?? []).map((a) => {
    const j = a.joueurs as unknown as { prenom: string; nom: string; telephone: string | null; compte_id: string | null };
    return {
      joueur_id: a.joueur_id,
      categorie: a.categorie,
      statut: a.statut,
      index_courant: a.index_courant,
      prenom: j?.prenom ?? "",
      nom: j?.nom ?? "",
      telephone: j?.telephone ?? null,
      a_un_compte: Boolean(j?.compte_id),
    };
  });
  const affiches = trierMembres(filtrerMembres(membres, recherche));
  const actifs = membres.filter((x) => x.statut === "actif").length;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Membres · {club?.nom}</h1>
        <p className="text-sm text-neutral-600">{membres.length} membres, dont {actifs} actifs</p>
      </div>

      {peutAjouter ? (
        <Link href={`/club/${clubId}/membres/nouveau`}
          className="self-start rounded bg-green-800 px-4 py-2 font-medium text-white">Ajouter un membre</Link>
      ) : null}

      <form className="flex gap-2">
        <input name="q" defaultValue={recherche} placeholder="Nom, prénom ou téléphone"
          className="flex-1 rounded border border-neutral-300 px-3 py-2" />
        <button type="submit" className="rounded bg-green-800 px-4 py-2 font-medium text-white">Rechercher</button>
      </form>

      {affiches.length === 0 ? (
        <p>Aucun membre {recherche ? "ne correspond à cette recherche" : "enregistré"}.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-300">
            <tr>
              <th className="py-2">Nom</th><th>Catégorie</th><th>Statut</th><th className="text-right">Index</th>
              <th className="pl-4">Téléphone</th><th>Compte</th>
            </tr>
          </thead>
          <tbody>
            {affiches.map((x) => (
              <tr key={x.joueur_id} className="border-b border-neutral-100">
                <td className="py-2 font-medium">
                  <Link href={`/club/${clubId}/membres/${x.joueur_id}`} className="underline">{x.nom} {x.prenom}</Link>
                </td>
                <td>{LIBELLES_CATEGORIES[x.categorie]}</td>
                <td className={x.statut === "suspendu" ? "text-red-700" : ""}>{x.statut === "actif" ? "Actif" : "Suspendu"}</td>
                <td className="text-right tabular-nums">{afficherIndex(x.index_courant)}</td>
                <td className="pl-4">{x.telephone ?? "—"}</td>
                <td>{x.a_un_compte ? "Oui" : "Non"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Link href={`/club/${clubId}`} className="underline">Retour à l&apos;espace du personnel</Link>
    </>
  );
}
