import type { Metadata } from "next";
import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { insecables } from "@/lib/aide";
import type { ReglagesDeparts } from "@/lib/departs";
import {
  A_VENIR, DROITS, PROCEDURES, REGLES, VERSIONS, texteRegle, type Droit, type StatutRegle,
} from "@/lib/guide-admin";
import { NOM_APPLI } from "@/lib/nom-appli";
import { createClient } from "@/lib/supabase/server";
import { Cadre, Pastille, Titre } from "@/app/composants/cadre";

export const metadata: Metadata = { title: `Guide de l'administrateur · ${NOM_APPLI}` };

const VUES = [
  { cle: "procedures", libelle: "Procédures" },
  { cle: "regles", libelle: "Règles" },
  { cle: "versions", libelle: "Versions" },
] as const;

export default function GuideAdministrateur({ params, searchParams }: PageProps<"/club/[clubId]/guide">) {
  return <Cadre params={params} largeur="moyenne"><Contenu params={params} searchParams={searchParams} /></Cadre>;
}

async function Contenu({ params, searchParams }: PageProps<"/club/[clubId]/guide">) {
  const { clubId } = await params;
  await exigerRole(clubId, ["admin"]);
  const demande = (await searchParams).vue;
  const vue = VUES.find((v) => v.cle === demande)?.cle ?? "procedures";
  const supabase = await createClient();
  const { data: club, error } = await supabase.from("clubs")
    .select("nom, heure_premier_depart, heure_dernier_depart, intervalle_departs_min, joueurs_max_par_depart, reservation_jours_avance, annulation_minutes_avant, departs_trou_10, heure_dernier_depart_18")
    .eq("id", clubId).single();
  if (error) throw new Error(`Lecture du club impossible : ${error.message}`);

  return (
    <>
      <Titre detail={`${club.nom} · version ${VERSIONS[0].numero}`}>Guide de l&apos;administrateur</Titre>
      <nav aria-label="Parties du guide" className="grid grid-cols-3 gap-1 rounded-xl bg-marque-pale p-1">
        {VUES.map((v) => (
          <Link key={v.cle} href={`?vue=${v.cle}`} aria-current={v.cle === vue ? "page" : undefined}
            className={`grid min-h-11 place-items-center rounded-lg px-2 text-center font-semibold ${v.cle === vue ? "bg-white text-marque shadow-sm" : "text-encre-2"}`}>
            {v.libelle}
          </Link>
        ))}
      </nav>
      {vue === "procedures" ? <Procedures clubId={clubId} /> : vue === "regles" ? <Regles reglages={club as ReglagesDeparts} /> : <Versions />}
    </>
  );
}

function Procedures({ clubId }: { clubId: string }) {
  return (
    <>
      <div className="carte flex flex-col divide-y divide-trait p-0! sm:p-0!">
        {PROCEDURES.map((p) => (
          <details key={p.id} id={p.id} className="group">
            <summary className="flex list-none items-center gap-3 px-4 py-3 hover:bg-marque-pale [&::-webkit-details-marker]:hidden">
              <span className="flex-1">
                <span className="block text-lg font-bold">{p.titre}</span>
                <span className="block text-sm text-encre-2">{p.quand}</span>
              </span>
              <span aria-hidden className="text-xl leading-none text-marque group-open:rotate-45">+</span>
            </summary>
            <div className="flex flex-col items-start gap-4 px-4 pt-3 pb-5">
              <ol className="flex max-w-[65ch] list-decimal flex-col gap-2 pl-5 marker:font-bold marker:text-marque">
                {p.etapes.map((e) => <li key={e} className="pl-1">{insecables(e)}</li>)}
              </ol>
              {p.attention ? <p className="message bg-alerte-pale text-alerte">{p.attention}</p> : null}
              {p.page ? <Link href={`/club/${clubId}/${p.page.chemin}`} className="bouton bouton-clair">{p.page.libelle}</Link> : null}
            </div>
          </details>
        ))}
      </div>
      <Droits />
    </>
  );
}

const TONS_DROITS = { oui: "ok", voir: "alerte", non: "neutre" } as const;
const LIBELLES_DROITS: Record<Droit, string> = { oui: "Gère", voir: "Consulte", non: "Non" };
const COLONNES = [["accueil", "Accueil"], ["starter", "Starter"], ["sportif", "Secrétariat sportif"], ["comite", "Comité"], ["admin", "Administrateur"]] as const;

function Droits() {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl">Qui peut faire quoi</h2>
      <div className="carte overflow-x-auto p-0! sm:p-0!" tabIndex={0} role="region" aria-label="Droits par rôle">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="border-b border-trait text-encre-2">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Action</th>
              {COLONNES.map(([cle, libelle]) => <th key={cle} className="px-2 py-2.5 font-semibold">{libelle}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-trait">
            {DROITS.map((d) => (
              <tr key={d.action}>
                <th scope="row" className="px-4 py-2.5 font-semibold">{d.action}</th>
                {COLONNES.map(([cle]) => <td key={cle} className="px-2 py-2.5"><Pastille ton={TONS_DROITS[d[cle]]}>{LIBELLES_DROITS[d[cle]]}</Pastille></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-encre-2">Un membre sans rôle réserve ses départs, s&apos;inscrit aux compétitions et suit sa cotisation.</p>
    </section>
  );
}

const TONS_STATUTS: Record<StatutRegle, "ok" | "alerte" | "accent" | "neutre"> = {
  "en vigueur": "ok", "à confirmer": "alerte", "à venir": "accent", "remplacée": "neutre",
};

function Regles({ reglages }: { reglages: ReglagesDeparts }) {
  const domaines = [...new Set(REGLES.map((r) => r.domaine))];
  return (
    <>
      <p className="text-encre-2">Les heures et les délais affichés sont ceux réglés aujourd&apos;hui pour ce club. La date est celle de la décision.</p>
      {domaines.map((domaine) => (
        <section key={domaine} className="flex flex-col gap-3">
          <h2 className="text-xl">{domaine}</h2>
          <ul className="carte flex flex-col divide-y divide-trait p-0! sm:p-0!">
            {REGLES.filter((r) => r.domaine === domaine).map((r) => (
              <li key={r.ref} className="flex flex-col gap-1.5 px-4 py-3">
                <p className="max-w-[65ch]">{insecables(texteRegle(r, reglages))}</p>
                {r.pourquoi ? <p className="text-sm text-encre-2">Pourquoi : {r.pourquoi}</p> : null}
                <p className="flex flex-wrap items-center gap-2 text-sm text-encre-2">
                  <Pastille ton={TONS_STATUTS[r.statut]}>{r.statut}</Pastille>{r.ref} · {dateLongue(r.date)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function Versions() {
  return (
    <>
      {VERSIONS.map((v, i) => (
        <section key={v.numero} className="carte flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-xl text-marque">Version {v.numero} : {v.titre}</h2>
            {i === 0 ? <Pastille ton="ok">Version actuelle</Pastille> : null}
            <p className="w-full text-sm text-encre-2">{dateLongue(v.date)}</p>
          </div>
          <ul className="flex list-disc flex-col gap-1 pl-5">{v.nouveautes.map((n) => <li key={n}>{n}</li>)}</ul>
          {v.corrections ? (
            <>
              <h3>Corrections</h3>
              <ul className="flex list-disc flex-col gap-1 pl-5">{v.corrections.map((n) => <li key={n}>{n}</li>)}</ul>
            </>
          ) : null}
        </section>
      ))}
      <section className="flex flex-col gap-2">
        <h2 className="text-xl">Prévu ensuite</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5">{A_VENIR.map((n) => <li key={n}>{n}</li>)}</ul>
      </section>
    </>
  );
}

function dateLongue(jour: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${jour}T12:00:00Z`));
}
