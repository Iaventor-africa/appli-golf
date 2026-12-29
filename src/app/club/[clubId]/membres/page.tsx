import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { rolesDansClub } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { compterDemandes } from "@/lib/demandes-attente";
import { LIBELLES_CATEGORIES, afficherIndex, filtrerMembres, trierMembres, type LigneMembre } from "@/lib/membres";
import { Cadre, Pastille, Titre } from "@/app/composants/cadre";

export default function PageMembres({ params, searchParams }: PageProps<"/club/[clubId]/membres">) {
  return <Cadre params={params}><ListeMembres params={params} searchParams={searchParams} /></Cadre>;
}

async function ListeMembres({ params, searchParams }: PageProps<"/club/[clubId]/membres">) {
  const { clubId } = await params;
  const { q } = await searchParams;
  const recherche = typeof q === "string" ? q : "";
  // Tout le personnel du club consulte la liste ; la RLS ne renvoie que les adhérents de ce club.
  const { roles } = await exigerRole(clubId);
  const peutAjouter = rolesDansClub(roles, clubId).some((r) => r === "accueil" || r === "admin");
  const supabase = await createClient();
  const [{ data: club }, { data, error }, demandes] = await Promise.all([
    supabase.from("clubs").select("nom").eq("id", clubId).maybeSingle(),
    supabase
      .from("adhesions")
      .select("joueur_id, categorie, statut, index_courant, joueurs!adhesions_joueur_id_fkey(prenom, nom, telephone, compte_id)")
      .eq("club_id", clubId),
    compterDemandes(clubId, peutAjouter),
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
      <Titre detail={`${club?.nom} · ${membres.length} membres, dont ${actifs} actifs`} action={peutAjouter ? (
        <Link href={`/club/${clubId}/membres/nouveau`} className="bouton bouton-principal">Ajouter un membre</Link>
      ) : null}>Membres</Titre>

      {peutAjouter ? (
        <Link href={`/club/${clubId}/membres/demandes`} className="carte flex items-center gap-3 hover:border-marque">
          <span className="flex-1 font-semibold">Demandes d&apos;adhésion</span>
          <Pastille ton={demandes ? "alerte" : "neutre"}>{demandes ? `${demandes} à traiter` : "Aucune en attente"}</Pastille>
        </Link>
      ) : null}

      <form role="search" className="flex gap-2">
        <input name="q" type="search" defaultValue={recherche} placeholder="Nom, prénom ou téléphone" aria-label="Rechercher un membre" className="champ" />
        <button type="submit" className="bouton bouton-clair">Rechercher</button>
      </form>

      {affiches.length === 0 ? (
        <p>Aucun membre {recherche ? "ne correspond à cette recherche" : "enregistré"}.</p>
      ) : (
        <ul className="carte flex flex-col divide-y divide-trait p-0! sm:p-0!">
          {affiches.map((x) => (
            <li key={x.joueur_id}>
              <Link href={`/club/${clubId}/membres/${x.joueur_id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-marque-pale">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-marque-pale font-bold text-marque">
                  {x.prenom.charAt(0)}{x.nom.charAt(0)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{x.nom} {x.prenom}</span>
                  <span className="block text-sm text-encre-2">
                    {LIBELLES_CATEGORIES[x.categorie]} · {x.telephone ?? "pas de téléphone"}{x.a_un_compte ? "" : " · sans compte"}
                  </span>
                </span>
                {x.statut === "suspendu" ? <Pastille ton="refus">Suspendu</Pastille> : null}
                <span className="w-12 text-right">
                  <span className="block text-lg leading-tight font-bold text-marque tabular-nums">{afficherIndex(x.index_courant)}</span>
                  <span className="block text-xs text-encre-2">index</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
