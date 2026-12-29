import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLES_DEMANDES, compterDemandes } from "@/lib/demandes-attente";
import { LIBELLES_ROLES, rolesDansClub } from "@/lib/roles";
import { aujourdhui, libelleJour, type LigneFeuille } from "@/lib/departs";
import { Cadre, Chiffres, Titre } from "@/app/composants/cadre";
import { Icone, type NomIcone } from "@/app/composants/icones";

export default function EspacePersonnel({ params }: PageProps<"/club/[clubId]">) {
  return <Cadre params={params}><ContenuEspace params={params} /></Cadre>;
}

async function ContenuEspace({ params }: Pick<PageProps<"/club/[clubId]">, "params">) {
  const { clubId } = await params;
  // Tout rôle du personnel dans ce club ouvre cette page.
  const { roles } = await exigerRole(clubId);
  const supabase = await createClient();
  const jour = aujourdhui();
  const mesRoles = rolesDansClub(roles, clubId);
  const [{ data: club }, { data: lignes }, demandes] = await Promise.all([
    supabase.from("clubs").select("nom").eq("id", clubId).maybeSingle(),
    supabase.rpc("feuille_departs", { club: clubId, p_jour: jour }),
    compterDemandes(clubId, mesRoles.some((r) => ROLES_DEMANDES.includes(r))),
  ]);
  const feuille = lignes as LigneFeuille[] | null;
  const compter = (statut: LigneFeuille["statut"]) => (feuille ?? []).filter((l) => l.statut === statut).length;

  const acces: { href: string; icone: NomIcone; titre: string; texte: string }[] = [
    { href: "departs", icone: "drapeau", titre: "Feuille de départs", texte: "Ajouter des joueurs, pointer les arrivées" },
    { href: "competitions", icone: "trophee", titre: "Compétitions", texte: "Inscriptions, tirage des départs, cartes et classements" },
    { href: "membres", icone: "membres", titre: "Membres du club", texte: "Retrouver une fiche, un téléphone, un index" },
  ];
  if (mesRoles.some((r) => r === "accueil" || r === "admin" || r === "comite")) {
    acces.push({ href: "cotisations", icone: "cotisations", titre: "Cotisations", texte: "Suivre ce qui est payé et ce qui reste dû" });
  }
  acces.push({ href: "/tarifs", icone: "cotisations", titre: "Tarifs de jeu", texte: "Green fees, practice et caddies" });
  if (mesRoles.includes("admin")) {
    acces.push({ href: "admin", icone: "reglages", titre: "Réglages du club", texte: "Horaires des départs, tarifs, équipe" });
    acces.push({ href: "guide", icone: "guide", titre: "Guide de l'administrateur", texte: "Procédures, règles de gestion et versions" });
  }

  return (
    <>
      <Titre detail={mesRoles.map((r) => LIBELLES_ROLES[r]).join(", ")}>{club?.nom ?? "Club"}</Titre>
      {demandes ? (
        <Link href={`/club/${clubId}/membres/demandes`} className="message flex items-center gap-3 bg-alerte-pale font-semibold text-alerte">
          <span className="flex-1">{demandes === 1 ? "1 demande d'adhésion à traiter" : `${demandes} demandes d'adhésion à traiter`}</span>
          <Icone nom="droite" className="size-5" />
        </Link>
      ) : null}
      {feuille ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl first-letter:uppercase">{libelleJour(jour)}</h2>
          <Chiffres valeurs={[
            { libelle: "joueurs inscrits", valeur: feuille.length },
            { libelle: "arrivés", valeur: compter("arrivee") },
            { libelle: "attendus", valeur: compter("reservee") },
          ]} />
        </section>
      ) : null}
      <ul className="grid gap-3 sm:grid-cols-2">
        {acces.map((a) => (
          <li key={a.href}>
            <Link href={a.href.startsWith("/") ? a.href : `/club/${clubId}/${a.href}`} className="carte flex h-full items-center gap-4 hover:border-marque">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-marque-pale text-marque"><Icone nom={a.icone} className="size-6" /></span>
              <span className="flex-1">
                <span className="block text-lg font-bold">{a.titre}</span>
                <span className="block text-sm text-encre-2">{a.texte}</span>
              </span>
              <Icone nom="droite" className="size-5 text-marque" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
