import { exigerConnexion, lireMesClubs } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formaterFCFA, saisonCourante } from "@/lib/cotisations";
import { identiteClub } from "@/lib/identite-club";
import { LIBELLES_RUBRIQUES, tarifsAMontrer, type TarifJeu } from "@/lib/tarifs-jeu";
import { Cadre, Embleme, Titre } from "@/app/composants/cadre";

export default function PageTarifs() {
  return <Cadre largeur="moyenne"><Contenu /></Cadre>;
}

async function Contenu() {
  await exigerConnexion("/tarifs");
  const supabase = await createClient();
  const [mesClubs, { data: clubs }, { data: tarifs, error }] = await Promise.all([
    lireMesClubs(),
    supabase.from("clubs").select("id, nom").order("nom"),
    supabase.from("tarifs_jeu").select("club_id, saison, rubrique, libelle, montant").order("ordre").order("libelle"),
  ]);
  if (error) throw new Error(`Lecture des tarifs impossible : ${error.message}`);
  const saison = saisonCourante();
  // Mes clubs seulement ; tous les clubs pour un joueur qui n'en a pas encore.
  const aMontrer = (clubs ?? []).filter((c) => mesClubs.length === 0 || mesClubs.some((m) => m.id === c.id));

  return (
    <>
      <Titre detail="Prix à régler à l'accueil du club">Tarifs</Titre>
      {aMontrer.map((club) => {
        const grille = tarifsAMontrer(((tarifs ?? []) as (TarifJeu & { club_id: string })[]).filter((t) => t.club_id === club.id), saison);
        return (
          <section key={club.id} data-identite={identiteClub(club.nom).couleurs} className="carte flex flex-col gap-5">
            <div className="flex items-center gap-3">
              <Embleme club={club.nom} taille={48} />
              <div>
                <h2 className="text-xl text-marque">{club.nom}</h2>
                {grille ? <p className="text-sm text-encre-2">Tarifs {grille.saison}</p> : null}
              </div>
            </div>
            {grille && grille.saison < saison ? (
              <p className="message bg-alerte-pale text-alerte">Les tarifs {saison} ne sont pas encore publiés. Renseignez-vous à l&apos;accueil.</p>
            ) : null}
            {grille ? grille.parRubrique.map(([rubrique, lignes]) => (
              <div key={rubrique}>
                <h3 className="font-bold">{LIBELLES_RUBRIQUES[rubrique]}</h3>
                <dl>
                  {lignes.map((l) => (
                    <div key={l.libelle} className="flex justify-between gap-3 border-b border-trait py-2.5 last:border-0">
                      <dt>{l.libelle}</dt>
                      <dd className="font-semibold whitespace-nowrap tabular-nums">{formaterFCFA(l.montant)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )) : <p className="text-encre-2">Aucun tarif publié pour l&apos;instant. Renseignez-vous à l&apos;accueil.</p>}
          </section>
        );
      })}
    </>
  );
}
