import { exigerRole, lireMaFiche } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DESCRIPTIONS_ROLES, LIBELLES_ROLES, grouperEquipe, libelleCompte, type LigneEquipe, type RolePersonnel } from "@/lib/roles";
import { LIBELLES_NATURES, lireSaison, type NatureSomme } from "@/lib/cotisations";
import { LIBELLES_RUBRIQUES, type RubriqueTarif } from "@/lib/tarifs-jeu";
import { copierFormules, copierTarifsJeu, enregistrerFormules, enregistrerTarifsJeu } from "../actions";
import { attribuerRole, retirerRole } from "../actions-equipe";
import { enregistrerReglagesDeparts } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";
import { Cadre, Pastille, Titre } from "@/app/composants/cadre";
import { Formulaire } from "../formulaire";

export default function AdministrationClub({ params, searchParams }: PageProps<"/club/[clubId]/admin">) {
  return <Cadre params={params} largeur="moyenne"><ContenuAdministration params={params} searchParams={searchParams} /></Cadre>;
}

async function ContenuAdministration({ params, searchParams }: PageProps<"/club/[clubId]/admin">) {
  const { clubId } = await params;
  const { utilisateur } = await exigerRole(clubId, ["admin"]);
  const saison = lireSaison((await searchParams).saison);
  const supabase = await createClient();
  const [moi, { data: club }, { data: lignesEquipe, error: erreurEquipe }, { data: tarifs }, { data: tarifsJeu }] = await Promise.all([
    lireMaFiche(utilisateur),
    supabase.from("clubs").select("nom, intervalle_departs_min, joueurs_max_par_depart, reservation_jours_avance, heure_premier_depart, heure_dernier_depart, annulation_minutes_avant, departs_trou_10, heure_dernier_depart_18")
      .eq("id", clubId).maybeSingle(),
    supabase.rpc("lister_equipe", { club: clubId }),
    supabase.from("formules_cotisation").select("id, nature, libelle, montant")
      .eq("club_id", clubId).eq("saison", saison).order("nature").order("ordre"),
    supabase.from("tarifs_jeu").select("id, rubrique, libelle, montant")
      .eq("club_id", clubId).eq("saison", saison).order("rubrique").order("ordre"),
  ]);
  if (erreurEquipe) throw new Error(`Lecture de l'équipe impossible : ${erreurEquipe.message}`);
  const equipe = grouperEquipe((lignesEquipe ?? []) as LigneEquipe[]);
  type Ligne = { id: string; nature: NatureSomme; libelle: string; montant: number | "" };
  const lignes: Ligne[] = [
    ...((tarifs ?? []) as Ligne[]),
    ...Array.from({ length: 3 }, () => ({ id: "", nature: "cotisation" as const, libelle: "", montant: "" as const })),
  ];

  type LigneJeu = { id: string; rubrique: RubriqueTarif; libelle: string; montant: number | "" };
  const lignesJeu: LigneJeu[] = [
    ...((tarifsJeu ?? []) as LigneJeu[]),
    ...Array.from({ length: 3 }, () => ({ id: "", rubrique: "green_fee" as const, libelle: "", montant: "" as const })),
  ];

  return (
    <>
      <Titre detail={club?.nom}>Réglages du club</Titre>

      <section className="carte flex flex-col gap-4">
        <h2 className="text-xl text-marque">Réglages des départs</h2>
        <FormDepart action={enregistrerReglagesDeparts} libelle="Enregistrer les réglages" className="grid items-end gap-4 sm:grid-cols-2">
          <input type="hidden" name="club_id" value={clubId} />
          <label className="etiquette">Premier départ
            <input name="heure_premier_depart" type="time" required defaultValue={club?.heure_premier_depart?.slice(0, 5)} className="champ" />
          </label>
          <label className="etiquette">Dernier départ
            <input name="heure_dernier_depart" type="time" required defaultValue={club?.heure_dernier_depart?.slice(0, 5)} className="champ" />
          </label>
          <label className="etiquette">Dernier départ pour 18 trous (vide = même heure)
            <input name="heure_dernier_depart_18" type="time" defaultValue={club?.heure_dernier_depart_18?.slice(0, 5) ?? ""} className="champ" />
          </label>
          <p className="self-center text-sm text-encre-2">Après cette heure, seuls les départs 9 trous sont proposés.</p>
          <label className="etiquette">Intervalle (minutes)
            <input name="intervalle_departs_min" type="number" min={5} max={30} required defaultValue={club?.intervalle_departs_min} className="champ" />
          </label>
          <label className="etiquette">Joueurs par départ
            <input name="joueurs_max_par_depart" type="number" min={1} max={4} required defaultValue={club?.joueurs_max_par_depart} className="champ" />
          </label>
          <label className="etiquette">Réservation ouverte (jours à l&apos;avance)
            <input name="reservation_jours_avance" type="number" min={0} max={60} required defaultValue={club?.reservation_jours_avance} className="champ" />
          </label>
          <label className="etiquette">Annulation par le joueur jusqu&apos;à (minutes avant le départ)
            <input name="annulation_minutes_avant" type="number" min={0} max={2880} step={5} required defaultValue={club?.annulation_minutes_avant} className="champ" />
          </label>
          <label className="flex min-h-11 items-center gap-3 font-semibold sm:col-span-2">
            <input name="departs_trou_10" type="checkbox" value="oui" defaultChecked={club?.departs_trou_10} className="size-5 accent-marque" />
            Départs possibles du trou 10 (en plus du trou 1)
          </label>
        </FormDepart>
      </section>

      <section className="carte flex flex-col gap-4">
        <h2 className="text-xl text-marque">Tarifs des cotisations {saison}</h2>
        <p className="text-sm text-encre-2">
          Une ligne par formule, montants en FCFA. Les trois lignes vides servent à en ajouter ; videz le libellé
          d&apos;une ligne pour la supprimer. Le libellé est celui choisi sur la fiche du membre : gardez-le identique
          d&apos;une saison à l&apos;autre.
        </p>
        <nav aria-label="Saison" className="flex gap-2">
          <a href={`?saison=${saison - 1}`} className="bouton bouton-clair">{saison - 1}</a>
          <a href={`?saison=${saison + 1}`} className="bouton bouton-clair">{saison + 1}</a>
        </nav>
        {!tarifs?.length ? (
          <Formulaire action={copierFormules} libelle={`Recopier les tarifs ${saison - 1}`} libelleEnCours="Copie…">
            <input type="hidden" name="club_id" value={clubId} />
            <input type="hidden" name="saison" value={saison} />
          </Formulaire>
        ) : null}
        <Formulaire action={enregistrerFormules} libelle="Enregistrer les tarifs" className="flex flex-col gap-3">
          <input type="hidden" name="club_id" value={clubId} />
          <input type="hidden" name="saison" value={saison} />
          <input type="hidden" name="nombre_lignes" value={lignes.length} />
          {lignes.map((l, i) => (
            <div key={l.id || `nouvelle-${i}`} className="grid grid-cols-2 gap-2 border-b border-trait pb-3 sm:grid-cols-[12rem_1fr_9rem] sm:border-0 sm:pb-0">
              <input type="hidden" name={`formule_id_${i}`} value={l.id} />
              <select name={`nature_${i}`} defaultValue={l.nature} aria-label="Nature" className="champ">
                {Object.entries(LIBELLES_NATURES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
              <input name={`libelle_${i}`} defaultValue={l.libelle} placeholder="Ex. : National · seul" aria-label="Libellé"
                className="champ order-first col-span-2 sm:order-none sm:col-span-1" />
              <input name={`montant_${i}`} defaultValue={l.montant} inputMode="numeric" placeholder="FCFA" aria-label="Montant"
                className="champ" />
            </div>
          ))}
        </Formulaire>
      </section>

      <section className="carte flex flex-col gap-4">
        <h2 className="text-xl text-marque">Tarifs de jeu {saison}</h2>
        <p className="text-sm text-encre-2">
          Green fees, practice et caddies, affichés aux joueurs dans la page Tarifs. Montants en FCFA ; videz le
          libellé d&apos;une ligne pour la supprimer. L&apos;année se choisit au-dessus, avec les cotisations.
        </p>
        {!tarifsJeu?.length ? (
          <Formulaire action={copierTarifsJeu} libelle={`Recopier les tarifs de jeu ${saison - 1}`} libelleEnCours="Copie…">
            <input type="hidden" name="club_id" value={clubId} />
            <input type="hidden" name="saison" value={saison} />
          </Formulaire>
        ) : null}
        <Formulaire action={enregistrerTarifsJeu} libelle="Enregistrer les tarifs de jeu" className="flex flex-col gap-3">
          <input type="hidden" name="club_id" value={clubId} />
          <input type="hidden" name="saison" value={saison} />
          <input type="hidden" name="nombre_lignes" value={lignesJeu.length} />
          {lignesJeu.map((l, i) => (
            <div key={l.id || `nouveau-${i}`} className="grid grid-cols-2 gap-2 border-b border-trait pb-3 sm:grid-cols-[12rem_1fr_9rem] sm:border-0 sm:pb-0">
              <input type="hidden" name={`tarif_id_${i}`} value={l.id} />
              <select name={`rubrique_${i}`} defaultValue={l.rubrique} aria-label="Rubrique" className="champ">
                {Object.entries(LIBELLES_RUBRIQUES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
              <input name={`libelle_${i}`} defaultValue={l.libelle} placeholder="Ex. : Semaine" aria-label="Libellé"
                className="champ order-first col-span-2 sm:order-none sm:col-span-1" />
              <input name={`montant_${i}`} defaultValue={l.montant} inputMode="numeric" placeholder="FCFA" aria-label="Montant"
                className="champ" />
            </div>
          ))}
        </Formulaire>
      </section>

      <section id="equipe" className="carte flex flex-col gap-4">
        <h2 className="text-xl text-marque">Équipe et rôles</h2>
        <ul className="flex flex-col divide-y divide-trait">
          {equipe.map((p) => (
            <li key={p.joueur_id} className="flex flex-col gap-2 py-3">
              <p><span className="font-semibold">{p.prenom} {p.nom}</span>{" "}
                <span className="text-sm break-all text-encre-2">{libelleCompte(p.compte) ?? "sans compte"}</span></p>
              {p.roles.map((role) => (
                <div key={role} className="flex flex-wrap items-center justify-between gap-2">
                  <Pastille ton="accent">{LIBELLES_ROLES[role]}</Pastille>
                  {role === "admin" && p.joueur_id === moi?.id ? <span className="text-sm text-encre-2">C&apos;est vous</span> : (
                    <FormDepart action={retirerRole} libelle="Retirer" style="danger" className="flex flex-wrap justify-end gap-2">
                      <input type="hidden" name="club_id" value={clubId} />
                      <input type="hidden" name="joueur_id" value={p.joueur_id} />
                      <input type="hidden" name="role" value={role} />
                    </FormDepart>
                  )}
                </div>
              ))}
            </li>
          ))}
        </ul>
        <h3 className="text-lg">Donner un rôle</h3>
        <p className="text-sm text-encre-2">
          La personne crée d&apos;abord son compte, puis vous indiquez ici l&apos;e-mail avec lequel elle se connecte.
        </p>
        <Formulaire action={attribuerRole} libelle="Donner ce rôle">
          <input type="hidden" name="club_id" value={clubId} />
          <label className="etiquette">E-mail ou identifiant du compte
            <input name="compte" type="text" inputMode="email" autoCapitalize="none" autoComplete="off" required className="champ" />
          </label>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-semibold">Rôle</legend>
            {(Object.keys(LIBELLES_ROLES) as RolePersonnel[]).map((role) => (
              <label key={role} className="flex min-h-11 items-center gap-3">
                <input type="radio" name="role" value={role} required className="size-5 shrink-0 accent-marque" />
                <span><strong>{LIBELLES_ROLES[role]}</strong> <span className="text-sm text-encre-2">: {DESCRIPTIONS_ROLES[role]}</span></span>
              </label>
            ))}
          </fieldset>
        </Formulaire>
      </section>
    </>
  );
}
