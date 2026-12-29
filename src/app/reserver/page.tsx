import Link from "next/link";
import { exigerConnexion, lireMaFiche } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  aujourdhui, genererCreneaux, grouperParCreneau, heureActuelle, joursReservables, libelleJour, lireJour,
  libelleDelai, limite18Trous, motifBlocage, peutAnnulerSoiMeme, trousDepart, type Blocage, type LigneFeuille,
} from "@/lib/departs";
import { formaterFCFA } from "@/lib/cotisations";
import { identiteClub } from "@/lib/identite-club";
import { annulerMaReservation } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";
import { Cadre, Embleme, Titre } from "@/app/composants/cadre";
import { ChoixDepart } from "./choix-depart";

export default function Reserver({ searchParams }: PageProps<"/reserver">) {
  return <Cadre><Contenu searchParams={searchParams} /></Cadre>;
}

/** « lun. », « 28 », « déc. » pour les cases du calendrier. */
function morceauxJour(jour: string) {
  const d = new Date(`${jour}T12:00:00Z`);
  const partie = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(d);
  return { semaine: partie({ weekday: "short" }), numero: partie({ day: "numeric" }), mois: partie({ month: "short" }) };
}

async function Contenu({ searchParams }: Pick<PageProps<"/reserver">, "searchParams">) {
  const utilisateur = await exigerConnexion("/reserver");
  const fiche = await lireMaFiche(utilisateur);
  const supabase = await createClient();
  const jourCourant = aujourdhui();
  const [{ data: adhesions, error: erreurAdhesions }, { data: clubs }] = await Promise.all([
    fiche
      ? supabase.from("adhesions").select("club_id, statut").eq("joueur_id", fiche.id)
      : Promise.resolve({ data: [] as { club_id: string; statut: string }[], error: null }),
    supabase.from("clubs").select("id, nom").order("nom"),
  ]);
  // Sans cette lecture, un membre passerait pour un visiteur.
  if (erreurAdhesions) throw new Error(`Lecture des adhésions impossible : ${erreurAdhesions.message}`);
  // Ses clubs d'abord, puis ceux qui reçoivent des visiteurs.
  const tous = await Promise.all((clubs ?? []).map(async (c) => {
    const adhesion = adhesions?.find((a) => a.club_id === c.id);
    const { data: ouvert } = adhesion || !fiche ? { data: false } : await supabase.rpc("ouvert_aux_visiteurs", { club: c.id, p_jour: jourCourant });
    return { id: c.id as string, nom: c.nom as string, statut: adhesion?.statut ?? null, visiteur: !adhesion, ouvert: Boolean(adhesion ?? ouvert) };
  }));
  const mesClubs = [...tous.filter((c) => !c.visiteur), ...tous.filter((c) => c.visiteur && c.ouvert)];
  if (mesClubs.length === 0) {
    return (
      <>
        <Titre>Réserver un départ</Titre>
        <p className="carte max-w-2xl">
          Aucun club n&apos;ouvre la réservation en ligne aux visiteurs pour l&apos;instant. Si vous êtes membre d&apos;un club,{" "}
          <Link href="/compte#mes-clubs" className="lien">demandez votre adhésion</Link> : dès que l&apos;accueil l&apos;accepte, vous pouvez réserver.
        </p>
      </>
    );
  }

  const sp = await searchParams;
  const club = mesClubs.find((c) => c.id === sp.club) ?? mesClubs[0];
  const { data: reglages } = await supabase.from("clubs")
    .select("heure_premier_depart, heure_dernier_depart, intervalle_departs_min, joueurs_max_par_depart, reservation_jours_avance, annulation_minutes_avant, departs_trou_10, heure_dernier_depart_18")
    .eq("id", club.id).single();
  if (!reglages) throw new Error("Club introuvable");

  const jours = joursReservables(jourCourant, reglages.reservation_jours_avance);
  const jour = jours.includes(lireJour(sp.jour, jourCourant)) ? lireJour(sp.jour, jourCourant) : jourCourant;
  const [{ data: lignes, error }, { data: blocages }, { data: montant, error: erreurGreenFee }] = await Promise.all([
    supabase.rpc("feuille_departs", { club: club.id, p_jour: jour }),
    supabase.from("blocages_departs").select("heure_debut, heure_fin, motif").eq("club_id", club.id).eq("jour", jour),
    supabase.rpc("green_fee_du_jour", { club: club.id, p_jour: jour }),
  ]);
  if (error) throw new Error(`Lecture des départs impossible : ${error.message}`);
  if (erreurGreenFee) throw new Error(`Lecture du green fee impossible : ${erreurGreenFee.message}`);
  const greenFee = montant ? formaterFCFA(montant) : null;
  const feuille = (lignes ?? []) as LigneFeuille[];
  const trous = trousDepart(reglages.departs_trou_10);
  const maintenant = heureActuelle();
  // Les heures déjà passées ne sont plus proposées.
  const departs = [...grouperParCreneau(genererCreneaux(reglages), feuille).entries()]
    .filter(([heure]) => jour !== jourCourant || heure > maintenant)
    .flatMap(([heure, joueurs]) => trous.map((trou) => ({
      heure, trou, joueurs: joueurs.filter((j) => j.trou_depart === trou).map((j) => (j.nb_trous === 9 ? `${j.nom} (9 trous)` : j.nom)),
      blocage: motifBlocage(heure, (blocages ?? []) as Blocage[]),
    })));
  const motifs = [...new Set(departs.map((d) => d.blocage).filter((m) => m !== null))];
  const maPlace = feuille.find((l) => l.est_moi);
  const lien = (j: string, c = club.id) => `/reserver?club=${c}&jour=${j}`;
  const suspendu = club.statut === "suspendu";

  return (
    <div data-identite={identiteClub(club.nom).couleurs} className="flex flex-col gap-6">
      <Titre detail={mesClubs.length === 1 ? club.nom : undefined}
        action={<Link href="/tarifs" className="bouton bouton-clair">Tarifs</Link>}>Réserver un départ</Titre>

      {mesClubs.length > 1 ? (
        <nav aria-label="Club" className="flex flex-wrap gap-2">
          {mesClubs.map((c) => (
            <Link key={c.id} href={lien(jour, c.id)} aria-current={c.id === club.id ? "true" : undefined}
              className={`bouton bouton-clair justify-start pl-2 ${c.id === club.id ? "border-marque bg-marque-pale" : ""}`}>
              <Embleme club={c.nom} taille={32} />{c.nom}{c.visiteur ? " · visiteur" : ""}
            </Link>
          ))}
        </nav>
      ) : null}

      {club.visiteur ? (
        <p className="message bg-marque-pale text-marque">
          Vous réservez en visiteur{greenFee ? <> : le green fee du {libelleJour(jour)} est de <strong>{greenFee}</strong>, à régler à l&apos;accueil</> : null}.{" "}
          Déjà membre de ce club ? <Link href="/compte#mes-clubs" className="lien">Demandez votre adhésion</Link> avant de réserver.
        </p>
      ) : null}

      {suspendu ? (
        <p className="message message-refus">Votre adhésion est suspendue : la réservation en ligne n&apos;est pas possible. Contactez l&apos;accueil.</p>
      ) : null}

      {maPlace ? (
        <section className="sur-marque flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-accent p-5 text-white">
          <p className="text-4xl font-bold tabular-nums">{maPlace.heure.slice(0, 5)}</p>
          <div className="min-w-48 flex-1">
            <h2 className="text-lg">Votre départ est réservé</h2>
            <p className="first-letter:uppercase">{libelleJour(jour)}{trous.length > 1 ? `, trou ${maPlace.trou_depart}` : ""}, {maPlace.nb_trous} trous</p>
            {maPlace.green_fee_du ? <p>Green fee : {formaterFCFA(maPlace.green_fee_du)}, {maPlace.green_fee_paye ? "payé" : "à régler à l'accueil"}</p> : null}
          </div>
          {peutAnnulerSoiMeme(jour, maPlace.heure, jourCourant, maintenant, reglages.annulation_minutes_avant) ? (
            <FormDepart action={annulerMaReservation} libelle="Annuler (avec mes invités)" style="discret">
              <input type="hidden" name="reservation_id" value={maPlace.reservation_id} />
            </FormDepart>
          ) : (
            <p className="w-full text-sm">
              L&apos;annulation en ligne se fait jusqu&apos;à {libelleDelai(reglages.annulation_minutes_avant)} avant le départ :
              adressez-vous à l&apos;accueil.
            </p>
          )}
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="flex items-center gap-3 text-xl"><span className="etape">1</span>Jour</h2>
        <nav aria-label="Jour" className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-1 pb-2 sm:mx-0 sm:px-0">
          {jours.map((j) => {
            const m = morceauxJour(j);
            const actif = j === jour;
            return (
              <Link key={j} href={lien(j)} scroll={false} aria-label={libelleJour(j)} aria-current={actif ? "date" : undefined}
                className={`flex w-[4.25rem] shrink-0 flex-col items-center rounded-xl border-[1.5px] py-2 leading-tight ${
                  actif ? "border-accent bg-accent text-white" : "border-trait bg-white hover:border-marque"}`}>
                <span className="text-sm">{j === jourCourant ? "auj." : m.semaine}</span>
                <span className="text-2xl font-bold">{m.numero}</span>
                <span className="text-sm">{m.mois}</span>
              </Link>
            );
          })}
        </nav>
      </section>

      {motifs.length ? <p className="message bg-alerte-pale text-alerte">Heures bloquées ce jour : {motifs.join(", ")}.</p> : null}

      <ChoixDepart key={`${club.id}-${jour}-${maPlace?.reservation_id ?? ""}`} clubId={club.id} jour={jour}
        libelleDuJour={libelleJour(jour)} departs={departs} trous={trous} joueursMax={reglages.joueurs_max_par_depart} limite18={limite18Trous(reglages)}
        visiteur={club.visiteur} greenFee={greenFee}
        empechement={suspendu ? "Votre adhésion est suspendue." : maPlace ? "Vous avez déjà un départ ce jour-là. Annulez-le pour en choisir un autre." : null} />
    </div>
  );
}
