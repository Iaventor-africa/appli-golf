import Link from "next/link";
import { exigerConnexion, lireMaFiche, lireMesRoles } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_ROLES, libelleCompte, rolesDansClub } from "@/lib/roles";
import { LIBELLES_CATEGORIES, afficherIndex, type LigneMembre } from "@/lib/membres";
import {
  LIBELLES_MODES, LIBELLES_NATURES, calculerSolde, cotisationsAMontrer, dateEnLettres, echeanceCotisation, etatAffiche, formaterFCFA, saisonCourante,
  type ModePaiement, type NatureSomme,
} from "@/lib/cotisations";
import { seDeconnecter } from "@/app/connexion/actions";
import { aujourdhui, heureActuelle, libelleJour, peutAnnulerSoiMeme } from "@/lib/departs";
import { demandeAMontrer, dateCourte, type StatutDemande } from "@/lib/demandes";
import { demanderAdhesion, retirerDemande } from "@/app/actions-adhesions";
import { annulerMaReservation } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";
import { AideInstallation } from "@/app/installer";
import { Cadre, Embleme, Pastille } from "@/app/composants/cadre";

export default function PageCompte() {
  return <Cadre largeur="moyenne"><ContenuCompte /></Cadre>;
}

type MaCotisation = {
  id: string; club_id: string; saison: number; nature: NatureSomme; libelle: string | null; montant_du: number;
  paiements_cotisation: { id: number; montant: number; mode: ModePaiement; recu_le: string; annule_paiement_id: number | null }[];
};

/** Ce que le membre doit et a payé, en lecture seule : les paiements se font à l'accueil. */
function CarteCotisation({ cotisation: c, club, finGrace, jour }: { cotisation: MaCotisation; club?: string; finGrace?: string | null; jour: string }) {
  const solde = calculerSolde(c.montant_du, c.paiements_cotisation.map((p) => p.montant));
  const echeance = c.nature === "cotisation" ? echeanceCotisation(c.saison, solde.reste, finGrace, jour) : null;
  const etat = etatAffiche(solde.etat, echeance);
  const annules = new Set(c.paiements_cotisation.map((p) => p.annule_paiement_id));
  const recus = c.paiements_cotisation.filter((p) => p.montant > 0 && !annules.has(p.id)).sort((a, b) => a.id - b.id);
  return (
    <div className="carte flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg">{LIBELLES_NATURES[c.nature]} {c.saison}</h3>
          <p className="text-sm text-encre-2">{club}{c.libelle ? ` · ${c.libelle}` : ""}</p>
        </div>
        <Pastille ton={etat.ton}>{etat.libelle}</Pastille>
      </div>
      <p>
        <strong className="text-xl tabular-nums">{formaterFCFA(solde.reste > 0 ? solde.reste : solde.paye)}</strong>{" "}
        <span className="text-encre-2">{solde.reste > 0 ? `à payer sur ${formaterFCFA(c.montant_du)}` : "payés"}</span>
      </p>
      {recus.length ? (
        <ul className="flex flex-col divide-y divide-trait border-t border-trait text-sm">
          {recus.map((p) => (
            <li key={p.id} className="py-2">
              Reçu le {new Date(p.recu_le).toLocaleDateString("fr-FR")} : {formaterFCFA(p.montant)}, {LIBELLES_MODES[p.mode]}
            </li>
          ))}
        </ul>
      ) : null}
      {solde.reste > 0 ? (
        <p className="text-sm text-encre-2">
          {echeance === "grace" ? `À régler au plus tard le ${dateEnLettres(finGrace!)}. ` : ""}
          Le paiement se fait à l&apos;accueil du club.
        </p>
      ) : null}
    </div>
  );
}

type MaDemande = { id: string; club_id: string; statut: StatutDemande; cree_le: string; motif_refus: string | null };

/** Rejoindre un club : demander, suivre la réponse de l'accueil, redemander après un refus. */
function DemandeAdhesion({ clubId, demande }: { clubId: string; demande: MaDemande | null }) {
  if (demande?.statut === "en_attente") {
    return (
      <div className="flex flex-col items-start gap-3">
        <Pastille ton="alerte">Demande en attente</Pastille>
        <p className="text-sm text-encre-2">Envoyée le {dateCourte(demande.cree_le)}. L&apos;accueil du club va l&apos;examiner ; la réponse s&apos;affichera ici.</p>
        <FormDepart action={retirerDemande} libelle="Retirer ma demande" style="discret">
          <input type="hidden" name="demande_id" value={demande.id} />
        </FormDepart>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {demande ? (
        <p className="message message-refus">Votre demande du {dateCourte(demande.cree_le)} a été refusée : {demande.motif_refus}</p>
      ) : null}
      <details>
        <summary className="bouton bouton-clair w-full">
          {demande ? "Refaire une demande" : "Demander mon adhésion"}
        </summary>
        <FormDepart action={demanderAdhesion} libelle="Envoyer la demande" className="flex flex-col gap-3 pt-3">
          <input type="hidden" name="club_id" value={clubId} />
          <label className="etiquette">Message pour l&apos;accueil (facultatif)
            <textarea name="message" rows={3} maxLength={500} placeholder="Ex. : je suis déjà membre depuis 2019" className="champ" />
          </label>
        </FormDepart>
      </details>
    </div>
  );
}

async function ContenuCompte() {
  const utilisateur = await exigerConnexion("/compte");
  const supabase = await createClient();
  const joueur = await lireMaFiche(utilisateur);
  const jourCourant = aujourdhui();
  const heureCourante = heureActuelle();
  const [roles, { data: clubs }, { data: adhesions }, { data: departs }, { data: sommes, error: erreurCotisations }, { data: demandes, error: erreurDemandes }] = await Promise.all([
    lireMesRoles(utilisateur),
    supabase.from("clubs").select("id, nom, annulation_minutes_avant, departs_trou_10, fin_grace_cotisation").order("nom"),
    joueur
      ? supabase.from("adhesions").select("club_id, categorie, statut, index_courant, titulaire_id").eq("joueur_id", joueur.id)
      : Promise.resolve({ data: [] as { club_id: string; categorie: string; statut: string; index_courant: number | null; titulaire_id: string | null }[] }),
    joueur
      ? supabase.from("reservations_depart").select("id, club_id, jour, heure, trou_depart, nb_trous, green_fee_du, green_fee_paye").eq("joueur_id", joueur.id)
        .neq("statut", "annulee").gte("jour", jourCourant).order("jour").order("heure")
      : Promise.resolve({ data: [] as { id: string; club_id: string; jour: string; heure: string; trou_depart: number; nb_trous: number; green_fee_du: number | null; green_fee_paye: boolean }[] }),
    joueur
      ? supabase.from("cotisations")
        .select("id, club_id, saison, nature, libelle, montant_du, paiements_cotisation(id, montant, mode, recu_le, annule_paiement_id)")
        .eq("joueur_id", joueur.id).order("saison", { ascending: false }).order("nature")
      : Promise.resolve({ data: [] as MaCotisation[], error: null }),
    joueur
      ? supabase.from("demandes_adhesion").select("id, club_id, statut, cree_le, motif_refus").eq("joueur_id", joueur.id)
      : Promise.resolve({ data: [] as MaDemande[], error: null }),
  ]);
  if (erreurCotisations) throw new Error(`Lecture des cotisations impossible : ${erreurCotisations.message}`);
  if (erreurDemandes) throw new Error(`Lecture des demandes d'adhésion impossible : ${erreurDemandes.message}`);
  const saison = saisonCourante();
  const mesCotisations = cotisationsAMontrer((sommes ?? []) as MaCotisation[], saison);
  const membre = Boolean(adhesions?.length);
  const compte = libelleCompte(utilisateur.email);

  return (
    <>
      <div>
        <h1 className="text-[1.75rem] text-marque">Bonjour {joueur?.prenom ?? compte}</h1>
        {joueur ? <p className="text-encre-2">{joueur.prenom} {joueur.nom}{compte ? ` · ${compte}` : ""}</p> : null}
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl">Mes prochains départs</h2>
        {departs?.length ? (
          <ul className="flex flex-col gap-3">
            {departs.map((d) => {
              const club = clubs?.find((c) => c.id === d.club_id);
              return (
                <li key={d.id} className="carte flex flex-wrap items-center gap-x-5 gap-y-3 border-l-6 border-l-accent">
                  <p className="text-3xl font-bold text-accent tabular-nums">{d.heure.slice(0, 5)}</p>
                  <div className="min-w-44 flex-1">
                    <p className="font-semibold first-letter:uppercase">{libelleJour(d.jour)}</p>
                    <p className="text-sm text-encre-2">{club?.departs_trou_10 ? `Trou ${d.trou_depart} · ` : ""}{d.nb_trous} trous · {club?.nom}</p>
                    {d.green_fee_du ? (
                      <p className="text-sm font-semibold">Green fee {formaterFCFA(d.green_fee_du)} {d.green_fee_paye ? "payé" : "à régler à l'accueil"}</p>
                    ) : null}
                  </div>
                  {club && peutAnnulerSoiMeme(d.jour, d.heure, jourCourant, heureCourante, club.annulation_minutes_avant) ? (
                    <FormDepart action={annulerMaReservation} libelle="Annuler" style="danger" className="flex flex-wrap gap-2">
                      <input type="hidden" name="reservation_id" value={d.id} />
                    </FormDepart>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-encre-2">
            {membre ? "Aucun départ réservé pour l'instant." : "Aucun départ réservé. Vous pouvez réserver en visiteur et régler votre green fee à l'accueil. Si vous êtes membre d'un club, demandez d'abord votre adhésion ci-dessous."}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href="/reserver" className="bouton bouton-principal">Réserver un départ</Link>
          <Link href="/tarifs" className="bouton bouton-clair">Voir les tarifs</Link>
        </div>
      </section>

      {membre ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Ma cotisation</h2>
          {adhesions?.map((a) => {
            const sonClub = clubs?.find((c) => c.id === a.club_id);
            const club = sonClub?.nom;
            const duClub = mesCotisations.filter((c) => c.club_id === a.club_id);
            const aCetteSaison = duClub.some((c) => c.saison === saison && c.nature === "cotisation");
            return (
              <div key={a.club_id} className="flex flex-col gap-3">
                {duClub.map((c) => <CarteCotisation key={c.id} cotisation={c} club={club} finGrace={sonClub?.fin_grace_cotisation} jour={jourCourant} />)}
                {aCetteSaison ? null : (
                  <p className="text-encre-2">
                    {a.titulaire_id
                      ? `${club} : votre cotisation est comprise dans celle du titulaire de votre formule couple ou famille.`
                      : `${club} : votre cotisation ${saison} n'est pas encore enregistrée. Renseignez-vous à l'accueil.`}
                  </p>
                )}
              </div>
            );
          })}
        </section>
      ) : null}

      <section id="mes-clubs" className="flex scroll-mt-20 flex-col gap-3">
        <h2 className="text-xl">Mes clubs</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {(clubs ?? []).map((club) => {
            const mesRoles = rolesDansClub(roles, club.id);
            const adhesion = adhesions?.find((a) => a.club_id === club.id);
            return (
              <li key={club.id} className="carte flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <Embleme club={club.nom} taille={56} />
                  <div className="flex flex-col items-start gap-1">
                    <p className="leading-tight font-bold">{club.nom}</p>
                    {adhesion ? (
                      <Pastille ton={adhesion.statut === "actif" ? "ok" : "refus"}>
                        {LIBELLES_CATEGORIES[adhesion.categorie as LigneMembre["categorie"]]} · {adhesion.statut}
                      </Pastille>
                    ) : <Pastille>Visiteur</Pastille>}
                  </div>
                </div>
                {adhesion ? (
                  <p className="text-sm text-encre-2">
                    Index club <strong className="ml-1 text-xl text-encre">{afficherIndex(adhesion.index_courant)}</strong>
                  </p>
                ) : joueur ? (
                  <DemandeAdhesion clubId={club.id} demande={demandeAMontrer((demandes ?? []) as MaDemande[], club.id)} />
                ) : null}
                {mesRoles.length > 0 ? (
                  <div className="mt-auto flex flex-col gap-2 border-t border-trait pt-3">
                    <p className="text-sm text-encre-2">{mesRoles.map((r) => LIBELLES_ROLES[r]).join(", ")}</p>
                    <Link href={`/club/${club.id}`} className="bouton bouton-clair">Gérer le club</Link>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="carte flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="min-w-52 flex-1">
          <h2 className="text-lg">Green Legacy, le jeu</h2>
          <p className="text-sm text-encre-2">Ramassez les déchets sur les 18 trous du parcours de Yaoundé.</p>
        </div>
        <Link href="/jeu" className="bouton bouton-clair">Jouer</Link>
      </section>

      <AideInstallation />
      <div className="flex flex-wrap gap-3">
        <Link href="/compte/mot-de-passe" className="bouton bouton-clair">Changer mon mot de passe</Link>
        <form action={seDeconnecter}>
          <button type="submit" className="bouton bouton-clair">Se déconnecter</button>
        </form>
      </div>
    </>
  );
}
