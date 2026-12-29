import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formaterFCFA } from "@/lib/cotisations";
import { rolesDansClub } from "@/lib/roles";
import {
  ajouterJours, aujourdhui, genererCreneaux, greenFeesARegler, grouperParCreneau, libelleJour, lireJour, motifBlocage, trousDepart, limite18Trous,
  type Blocage, type LigneFeuille,
} from "@/lib/departs";
import { ajouterAuDepart, annulerReservation, marquerAbsents, noterGreenFee, pointerDepart } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";
import { Cadre, Chiffres, Pastille, Titre } from "@/app/composants/cadre";
import { Icone } from "@/app/composants/icones";

const TONS_STATUTS = { reservee: "neutre", arrivee: "ok", absente: "refus", annulee: "neutre" } as const;
const LIBELLES_STATUTS = { reservee: "Réservé", arrivee: "Arrivé", absente: "Absent", annulee: "Annulé" } as const;

export default function FeuilleDeparts({ params, searchParams }: PageProps<"/club/[clubId]/departs">) {
  return <Cadre params={params}><Contenu params={params} searchParams={searchParams} /></Cadre>;
}

async function Contenu({ params, searchParams }: PageProps<"/club/[clubId]/departs">) {
  const { clubId } = await params;
  const { roles } = await exigerRole(clubId);
  const jourCourant = aujourdhui();
  const sp = await searchParams;
  const jour = lireJour(sp.jour, jourCourant);
  const occupesSeuls = sp.vue === "occupes";
  const gere = rolesDansClub(roles, clubId).some((r) => r === "accueil" || r === "starter" || r === "admin");
  const encaisse = rolesDansClub(roles, clubId).some((r) => r === "accueil" || r === "admin");

  const supabase = await createClient();
  const [{ data: club }, { data: lignes, error }, { data: blocages }, { data: membres }] = await Promise.all([
    supabase.from("clubs")
      .select("nom, heure_premier_depart, heure_dernier_depart, intervalle_departs_min, joueurs_max_par_depart, departs_trou_10, heure_dernier_depart_18")
      .eq("id", clubId).single(),
    supabase.rpc("feuille_departs", { club: clubId, p_jour: jour }),
    supabase.from("blocages_departs").select("heure_debut, heure_fin, motif").eq("club_id", clubId).eq("jour", jour),
    gere
      ? supabase.from("adhesions").select("joueur_id, statut, joueurs!adhesions_joueur_id_fkey(prenom, nom)").eq("club_id", clubId)
      : Promise.resolve({ data: [] }),
  ]);
  if (error || !club) throw new Error(`Lecture de la feuille impossible : ${error?.message ?? "club introuvable"}`);

  const trous = trousDepart(club.departs_trou_10);
  const limite18 = limite18Trous(club);
  const departs = [...grouperParCreneau(genererCreneaux(club), (lignes ?? []) as LigneFeuille[]).entries()]
    .flatMap(([heure, joueurs]) => trous.map((trou) => ({ heure, trou, joueurs: joueurs.filter((j) => j.trou_depart === trou) })));
  const affiches = occupesSeuls ? departs.filter((d) => d.joueurs.length) : departs;
  const choixMembres = (membres ?? [])
    .map((m) => {
      const j = m.joueurs as unknown as { prenom: string; nom: string };
      return { id: m.joueur_id, nom: `${j.nom} ${j.prenom}${m.statut === "suspendu" ? " (suspendu)" : ""}` };
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
  const total = (lignes ?? []).length;
  const arrives = (lignes ?? []).filter((l: LigneFeuille) => l.statut === "arrivee").length;
  const restants = (lignes ?? []).filter((l: LigneFeuille) => l.statut === "reservee").length;

  const aRegler = greenFeesARegler((lignes ?? []) as LigneFeuille[]);

  const lien = (j: string) => `?jour=${j}${occupesSeuls ? "&vue=occupes" : ""}`;

  return (
    <>
      <Titre detail={club.nom}>Départs</Titre>

      <div className="carte flex flex-wrap items-center gap-2">
        <Link href={lien(ajouterJours(jour, -1))} aria-label="Jour précédent" className="bouton bouton-clair px-3"><Icone nom="gauche" /></Link>
        <h2 className="min-w-44 flex-1 text-center text-lg first-letter:uppercase">{libelleJour(jour)}</h2>
        <Link href={lien(ajouterJours(jour, 1))} aria-label="Jour suivant" className="bouton bouton-clair px-3"><Icone nom="droite" /></Link>
        <form className="flex flex-1 gap-2 sm:flex-none">
          {occupesSeuls ? <input type="hidden" name="vue" value="occupes" /> : null}
          <input type="date" name="jour" defaultValue={jour} key={jour} aria-label="Choisir une date" className="champ" />
          <button type="submit" className="bouton bouton-clair">Aller</button>
        </form>
        {jour !== jourCourant ? <Link href={lien(jourCourant)} className="bouton bouton-clair">Aujourd&apos;hui</Link> : null}
      </div>

      <Chiffres valeurs={[
        { libelle: "joueurs inscrits", valeur: total },
        { libelle: "arrivés", valeur: arrives },
        { libelle: "attendus", valeur: restants },
        ...(aRegler > 0 ? [{ libelle: "green fees à régler", valeur: formaterFCFA(aRegler) }] : []),
      ]} />

      <nav aria-label="Affichage" className="grid grid-cols-2 gap-1 rounded-xl bg-marque-pale p-1 sm:w-96">
        {[{ vue: "", libelle: "Toutes les heures" }, { vue: "occupes", libelle: "Avec joueurs" }].map((v) => {
          const actif = occupesSeuls === (v.vue === "occupes");
          return (
            <Link key={v.vue} href={`?jour=${jour}${v.vue ? `&vue=${v.vue}` : ""}`} aria-current={actif ? "true" : undefined}
              className={`grid min-h-11 place-items-center rounded-lg px-2 text-center font-semibold ${actif ? "bg-white text-marque shadow-sm" : "text-encre-2"}`}>
              {v.libelle}
            </Link>
          );
        })}
      </nav>

      {gere && jour <= jourCourant && restants > 0 ? (
        <FormDepart action={marquerAbsents} libelle={`Marquer les ${restants} non-arrivés comme absents`} style="discret">
          <input type="hidden" name="club_id" value={clubId} />
          <input type="hidden" name="jour" value={jour} />
        </FormDepart>
      ) : null}

      {affiches.length === 0 ? <p className="text-encre-2">Aucun joueur inscrit ce jour-là.</p> : null}
      <ol className="flex flex-col gap-2">
        {affiches.map(({ heure, trou, joueurs }) => {
          const blocage = motifBlocage(heure, (blocages ?? []) as Blocage[]);
          const libres = club.joueurs_max_par_depart - joueurs.length;
          const placesLibres = `${libres} place${libres > 1 ? "s" : ""} libre${libres > 1 ? "s" : ""}`;
          return (
            <li key={`${heure}-${trou}`}
              className={`flex gap-4 rounded-2xl border border-trait px-4 py-2.5 ${blocage ? "hachure" : joueurs.length ? "border-l-6 border-l-accent bg-white" : "bg-white"}`}>
              <div className="w-16 shrink-0 pt-1.5">
                <span className="block text-xl leading-tight font-bold tabular-nums">{heure}</span>
                {trous.length > 1 ? <span className="block text-sm text-encre-2">trou {trou}</span> : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
                {blocage ? <p className="font-semibold text-encre-2">Bloqué : {blocage}</p> : null}
                {joueurs.length ? (
                  <ul className="flex flex-col divide-y divide-trait">
                    {joueurs.map((j) => (
                      <li key={j.reservation_id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
                        <span className={`min-w-32 flex-1 font-semibold ${j.statut === "absente" ? "text-refus line-through" : ""}`}>{j.nom}</span>
                        {j.nb_trous === 9 ? <span className="text-sm font-semibold text-accent">9 trous</span> : null}
                        <Pastille ton={TONS_STATUTS[j.statut]}>{LIBELLES_STATUTS[j.statut]}</Pastille>
                        {j.visiteur ? <Pastille ton="accent">Visiteur</Pastille> : null}
                        {j.green_fee_du ? <GreenFee ligne={j} encaisse={encaisse} /> : null}
                        {gere ? (
                          <div className="flex w-full flex-wrap items-start gap-2 sm:w-auto [&_.bouton]:px-3">
                            <FormDepart key={j.statut} action={pointerDepart} libelle={j.statut === "arrivee" ? "Annuler l'arrivée" : "Pointer l'arrivée"}
                              style={j.statut === "arrivee" ? "discret" : "principal"} className="flex">
                              <input type="hidden" name="reservation_id" value={j.reservation_id} />
                              <input type="hidden" name="statut" value={j.statut === "arrivee" ? "reservee" : "arrivee"} />
                            </FormDepart>
                            <details className="open:w-full sm:open:w-72">
                              <summary className="bouton bouton-danger">Retirer</summary>
                              <FormDepart action={annulerReservation} libelle="Confirmer le retrait" style="danger" className="mt-2 flex flex-wrap gap-2">
                                <input type="hidden" name="reservation_id" value={j.reservation_id} />
                                <input name="motif" required placeholder="Motif (obligatoire)" aria-label="Motif du retrait" className="champ" />
                              </FormDepart>
                            </details>
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {!blocage && libres > 0 ? (
                  gere ? (
                    <details>
                      <summary className="flex min-h-11 list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                        <span className="font-semibold text-marque">+ Ajouter un joueur</span>
                        <span className="text-sm text-encre-2">{placesLibres}</span>
                      </summary>
                      <FormDepart action={ajouterAuDepart} libelle="Ajouter" className="mt-1 mb-2 grid items-end gap-3 sm:grid-cols-[1fr_1fr_8rem_auto]">
                        <input type="hidden" name="club_id" value={clubId} />
                        <input type="hidden" name="jour" value={jour} />
                        <input type="hidden" name="heure" value={heure} />
                        <input type="hidden" name="trou_depart" value={trou} />
                        <label className="etiquette">Un membre
                          <select name="joueur_id" defaultValue="" className="champ">
                            <option value="">Choisir…</option>
                            {choixMembres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
                          </select>
                        </label>
                        <label className="etiquette">ou un invité
                          <input name="nom_invite" placeholder="Nom de l'invité" className="champ" />
                        </label>
                        <label className="etiquette">Parcours
                          <select name="nb_trous" defaultValue={heure <= limite18 ? "18" : "9"} className="champ">
                            {heure <= limite18 ? <option value="18">18 trous</option> : null}
                            <option value="9">9 trous</option>
                          </select>
                        </label>
                      </FormDepart>
                    </details>
                  ) : <p className="text-sm text-encre-2">{placesLibres}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Ce que doit un visiteur ou un invité ; l'accueil et l'administrateur notent la somme reçue. */
function GreenFee({ ligne: j, encaisse }: { ligne: LigneFeuille; encaisse: boolean }) {
  const montant = formaterFCFA(j.green_fee_du ?? 0);
  const etat = <Pastille ton={j.green_fee_paye ? "ok" : "alerte"}>Green fee {montant} {j.green_fee_paye ? "payé" : "à régler"}</Pastille>;
  if (!encaisse) return etat;
  return (
    <details key={String(j.green_fee_paye)} className="open:w-full">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
        {etat}<Icone nom="droite" className="size-4 text-encre-2" />
      </summary>
      <div className="flex flex-col gap-3 pb-2">
        {j.green_fee_paye ? null : (
          <FormDepart action={noterGreenFee} libelle={`${montant} reçus`} className="flex flex-wrap gap-2">
            <input type="hidden" name="reservation_id" value={j.reservation_id} />
            <input type="hidden" name="etat" value="paye" />
          </FormDepart>
        )}
        <FormDepart action={noterGreenFee} libelle={j.green_fee_paye ? "Remettre à régler" : "Ne doit rien"} style="discret" className="flex flex-wrap gap-2 sm:max-w-md sm:flex-nowrap [&_.bouton]:shrink-0">
          <input type="hidden" name="reservation_id" value={j.reservation_id} />
          <input type="hidden" name="etat" value={j.green_fee_paye ? "a_regler" : "non_du"} />
          <input name="motif" required placeholder={j.green_fee_paye ? "Motif de la correction" : "Motif, ex. : déjà membre"} aria-label="Motif" className="champ" />
        </FormDepart>
      </div>
    </details>
  );
}
