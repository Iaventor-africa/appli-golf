import type { Metadata } from "next";
import Link from "next/link";
import { lireMesClubs } from "@/lib/auth";
import { faqPour, insecables, texteReponse } from "@/lib/aide";
import type { ReglagesDeparts } from "@/lib/departs";
import { NOM_APPLI } from "@/lib/nom-appli";
import { LIBELLES_ROLES, rolesDansClub } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { Cadre, Titre } from "@/app/composants/cadre";

export const metadata: Metadata = { title: `Aide · ${NOM_APPLI}` };

export default function PageAide({ searchParams }: PageProps<"/aide">) {
  return <Cadre largeur="moyenne"><Contenu searchParams={searchParams} /></Cadre>;
}

/** Foire aux questions : ouverte à tous, mais son contenu dépend du compte et de ses droits dans le club choisi. */
async function Contenu({ searchParams }: Pick<PageProps<"/aide">, "searchParams">) {
  const demande = (await searchParams).club;
  const supabase = await createClient();
  const [{ data: session }, clubs] = await Promise.all([supabase.auth.getClaims(), lireMesClubs()]);
  const connecte = Boolean(session?.claims?.sub);
  const club = clubs.find((c) => c.id === demande) ?? clubs[0];
  const roles = club ? rolesDansClub(club.roles.map((role) => ({ club_id: club.id, role })), club.id) : [];
  const { data: reglages, error } = club
    ? await supabase.from("clubs")
      .select("heure_premier_depart, heure_dernier_depart, intervalle_departs_min, joueurs_max_par_depart, reservation_jours_avance, annulation_minutes_avant, departs_trou_10, heure_dernier_depart_18")
      .eq("id", club.id).maybeSingle()
    : { data: null, error: null };
  if (error) throw new Error(`Lecture des réglages impossible : ${error.message}`);
  const themes = faqPour({ connecte, adherent: Boolean(club?.adherent), roles });
  const qualites = [...roles.map((r) => LIBELLES_ROLES[r]), ...(club?.adherent ? ["Membre"] : [])];

  return (
    <>
      <Titre detail={club ? `${club.nom} · ${qualites.join(", ")}` : undefined}>Questions fréquentes</Titre>

      {clubs.length > 1 ? (
        <nav aria-label="Club" className="flex flex-wrap gap-2">
          {clubs.map((c) => (
            <Link key={c.id} href={`/aide?club=${c.id}`} aria-current={c.id === club?.id ? "true" : undefined}
              className={`bouton bouton-clair ${c.id === club?.id ? "border-marque bg-marque-pale" : ""}`}>{c.nom}</Link>
          ))}
        </nav>
      ) : null}

      {club && roles.includes("admin") ? (
        <p className="message bg-marque-pale text-marque">
          Les procédures pas à pas sont dans le{" "}
          <Link href={`/club/${club.id}/guide`} className="lien">Guide de l&apos;administrateur</Link>.
        </p>
      ) : null}

      {themes.map((t) => (
        <section key={t.titre} className="flex flex-col gap-3">
          <h2 className="text-xl">{t.titre}</h2>
          <div className="carte flex flex-col divide-y divide-trait p-0! sm:p-0!">
            {t.questions.map((q) => (
              <details key={q.question} className="group">
                <summary className="flex min-h-12 list-none items-center gap-3 px-4 py-3 font-semibold hover:bg-marque-pale [&::-webkit-details-marker]:hidden">
                  <span className="flex-1">{insecables(q.question)}</span>
                  <span aria-hidden className="text-xl leading-none text-marque group-open:rotate-45">+</span>
                </summary>
                <p className="max-w-[65ch] px-4 pt-2 pb-4">{texteReponse(q, (reglages as ReglagesDeparts | null) ?? null)}</p>
              </details>
            ))}
          </div>
        </section>
      ))}

      {connecte ? null : <Link href="/connexion" className="bouton bouton-principal sm:self-start">Se connecter</Link>}
    </>
  );
}
