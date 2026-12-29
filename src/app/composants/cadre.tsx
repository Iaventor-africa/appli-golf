import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { lireMesClubs } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ROLES_DEMANDES, compterDemandes } from "@/lib/demandes-attente";
import { identiteClub } from "@/lib/identite-club";
import { NOM_APPLI } from "@/lib/nom-appli";
import { rolesDansClub } from "@/lib/roles";
import { Icone } from "./icones";
import { Navigation, type Onglet } from "./navigation";

/** Emblème du club dans un rond blanc ; initiale du club s'il n'a pas de logo, icône de l'appli sans club. */
export function Embleme({ club, taille = 40 }: { club?: string | null; taille?: number }) {
  const identite = club ? identiteClub(club) : null;
  if (!identite) return <Image src="/icone-192.png" alt="" width={taille} height={taille} className="shrink-0 rounded-lg" />;
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-full border border-trait bg-white font-bold text-[#2b4a55]"
      style={{ width: taille, height: taille, fontSize: taille * 0.45 }}>
      {identite.embleme
        ? <Image src={identite.embleme} alt="" width={taille} height={taille} className="size-[84%] object-contain" />
        : identite.initiale}
    </span>
  );
}

function BarreEntete({ club, accueil, aide = "/aide", children }: { club?: string | null; accueil: string; aide?: string; children?: ReactNode }) {
  return (
    <header data-identite={club ? identiteClub(club).couleurs : undefined}
      className="sur-marque sticky top-0 z-40 bg-marque pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto flex min-h-16 w-full max-w-5xl items-center gap-3 px-4 sm:px-6">
        <Link href={accueil} className="flex min-w-0 items-center gap-3 py-2 md:mr-auto">
          <Embleme club={club} />
          <span className="truncate text-[1.0625rem] font-bold">{club ?? NOM_APPLI}</span>
        </Link>
        {children}
        <Link href={aide} className="ml-auto flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 font-semibold text-white/85 hover:text-white md:ml-0">
          <Icone nom="aide" className="size-6 md:size-5" /><span className="md:sr-only">Aide</span>
        </Link>
      </div>
    </header>
  );
}

const ONGLETS_JOUEUR: Onglet[] = [
  { href: "/compte", libelle: "Mon golf", icone: "accueil" },
  { href: "/reserver", libelle: "Réserver", icone: "drapeau" },
  { href: "/competitions", libelle: "Compétitions", icone: "trophee" },
];

async function EnteteJoueur() {
  const clubs = await lireMesClubs();
  // Un seul club : l'appli prend son emblème et ses couleurs. Deux clubs : elle reste commune.
  const club = clubs.length === 1 ? clubs[0].nom : null;
  const personnel = clubs.filter((c) => c.personnel);
  const aTraiter = personnel.length === 1
    ? await compterDemandes(personnel[0].id, personnel[0].roles.some((r) => ROLES_DEMANDES.includes(r))) : 0;
  const onglets: Onglet[] = personnel.length === 1
    ? [...ONGLETS_JOUEUR, { href: `/club/${personnel[0].id}`, libelle: "Gérer le club", icone: "reglages", aTraiter }]
    : ONGLETS_JOUEUR;
  return <BarreEntete club={club} accueil="/compte"><Navigation onglets={onglets} /></BarreEntete>;
}

async function EnteteClub({ params }: { params: Promise<{ clubId: string }> }) {
  const { clubId } = await params;
  const supabase = await createClient();
  const [clubs, { data: club }] = await Promise.all([
    lireMesClubs(),
    supabase.from("clubs").select("nom").eq("id", clubId).maybeSingle(),
  ]);
  const roles = rolesDansClub(clubs.flatMap((c) => c.roles.map((role) => ({ club_id: c.id, role }))), clubId);
  const aTraiter = await compterDemandes(clubId, roles.some((r) => ROLES_DEMANDES.includes(r)));
  const base = `/club/${clubId}`;
  const onglets: Onglet[] = [{ href: `${base}/departs`, libelle: "Départs", icone: "drapeau" },
    { href: `${base}/competitions`, libelle: "Compétitions", icone: "trophee" },
    { href: `${base}/membres`, libelle: "Membres", icone: "membres", aTraiter }];
  if (roles.some((r) => r === "accueil" || r === "admin" || r === "comite")) {
    onglets.push({ href: `${base}/cotisations`, libelle: "Cotisations", icone: "cotisations" });
  }
  if (roles.includes("admin")) onglets.push({ href: `${base}/admin`, libelle: "Réglages", icone: "reglages" });
  onglets.push({ href: "/compte", libelle: "Mon golf", icone: "compte" });
  return (
    <BarreEntete club={club?.nom} accueil={base} aide={`/aide?club=${clubId}`}>
      {roles.length ? <Navigation onglets={onglets} /> : null}
    </BarreEntete>
  );
}

const LARGEURS = { etroite: "max-w-2xl", moyenne: "max-w-3xl", large: "max-w-5xl" };

/** Cadre commun des écrans connectés : en-tête, contenu, place pour la barre du bas sur téléphone. */
export function Cadre({ params, largeur = "large", children }: {
  /** Paramètres de la page pour l'espace d'un club ; absents pour les écrans du joueur. */
  params?: Promise<{ clubId: string }>;
  largeur?: keyof typeof LARGEURS;
  children: ReactNode;
}) {
  return (
    <>
      <Suspense fallback={<BarreEntete accueil="/compte" />}>
        {params ? <EnteteClub params={params} /> : <EnteteJoueur />}
      </Suspense>
      <main className={`mx-auto flex w-full flex-1 flex-col gap-6 px-4 pt-6 pb-28 sm:px-6 md:pb-12 ${LARGEURS[largeur]}`}>
        <Suspense fallback={<p role="status" className="py-12 text-center text-encre-2">Chargement…</p>}>
          {children}
        </Suspense>
      </main>
    </>
  );
}

/** Titre de page, avec une ligne de contexte et une action facultative. */
export function Titre({ children, detail, action }: { children: ReactNode; detail?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="text-[1.75rem] text-marque">{children}</h1>
        {detail ? <p className="text-encre-2">{detail}</p> : null}
      </div>
      {action}
    </div>
  );
}

const TONS = {
  ok: "bg-ok-pale text-ok", alerte: "bg-alerte-pale text-alerte", refus: "bg-refus-pale text-refus",
  accent: "bg-accent-pale text-accent", neutre: "bg-[#e9eeea] text-encre-2",
};

export function Pastille({ ton = "neutre", children }: { ton?: keyof typeof TONS; children: ReactNode }) {
  return <span className={`pastille ${TONS[ton]}`}>{children}</span>;
}

/** Chiffres clés, côte à côte même sur téléphone. */
export function Chiffres({ valeurs }: { valeurs: { libelle: string; valeur: ReactNode }[] }) {
  return (
    <dl className="carte flex flex-wrap gap-x-8 gap-y-3">
      {valeurs.map((v) => (
        <div key={v.libelle} className="flex flex-col-reverse">
          <dt className="text-sm text-encre-2">{v.libelle}</dt>
          <dd className="text-2xl font-bold text-marque tabular-nums">{v.valeur}</dd>
        </div>
      ))}
    </dl>
  );
}
