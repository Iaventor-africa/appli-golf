import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { rolesDansClub } from "@/lib/roles";
import { LIBELLES_FORMULES, LIBELLES_STATUTS_COMPETITION, libelleFormule, type Formule } from "@/lib/competitions";
import { ajouterJours, aujourdhui, libelleJour } from "@/lib/departs";
import { creerCompetition } from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";
import { Cadre, Pastille, Titre } from "@/app/composants/cadre";
import { Icone } from "@/app/composants/icones";

export default function Competitions({ params }: PageProps<"/club/[clubId]/competitions">) {
  return <Cadre params={params} largeur="moyenne"><Contenu params={params} /></Cadre>;
}

async function Contenu({ params }: Pick<PageProps<"/club/[clubId]/competitions">, "params">) {
  const { clubId } = await params;
  const { roles } = await exigerRole(clubId);
  const mesRoles = rolesDansClub(roles, clubId);
  const organise = mesRoles.some((r) => r === "sportif" || r === "admin");
  const supabase = await createClient();
  const [{ data: club }, { data: competitions }, { data: parcours }] = await Promise.all([
    supabase.from("clubs").select("nom").eq("id", clubId).single(),
    supabase.from("competitions").select("id, nom, jour, formule, pourcentage_index, statut").eq("club_id", clubId).order("jour", { ascending: false }),
    supabase.from("parcours").select("id, nom, nb_trous").eq("club_id", clubId).order("nom"),
  ]);
  const jour = ajouterJours(aujourdhui(), 14);

  return (
    <>
      <Titre detail={club?.nom}>Compétitions</Titre>
      {competitions?.length ? (
        <ul className="flex flex-col gap-3">
          {competitions.map((c) => (
            <li key={c.id}>
              <Link href={`/club/${clubId}/competitions/${c.id}`} className="carte flex items-center gap-4 hover:border-marque">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-marque-pale text-marque"><Icone nom="trophee" className="size-6" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold">{c.nom}</span>
                  <span className="block text-sm text-encre-2 first-letter:uppercase">
                    {libelleJour(c.jour)} · {libelleFormule(c.formule as Formule, c.pourcentage_index)}
                  </span>
                </span>
                <Pastille ton={c.statut === "brouillon" ? "alerte" : c.statut === "terminee" ? "neutre" : "ok"}>
                  {LIBELLES_STATUTS_COMPETITION[c.statut as keyof typeof LIBELLES_STATUTS_COMPETITION]}
                </Pastille>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="text-encre-2">Aucune compétition pour l&apos;instant.</p>}

      {organise ? (
        <section className="carte flex flex-col gap-4">
          <h2 className="text-xl text-marque">Nouvelle compétition</h2>
          {!parcours?.length ? (
            <p className="message message-refus">
              Il faut d&apos;abord saisir le parcours (par et difficulté de chaque trou), depuis la carte de score du club :{" "}
              {mesRoles.includes("admin")
                ? <Link href={`/club/${clubId}/parcours`} className="lien">page Parcours</Link>
                : "demandez-le à l'administrateur du club"}.
            </p>
          ) : (
            <FormDepart action={creerCompetition} libelle="Créer la compétition" className="grid items-end gap-4 sm:grid-cols-2">
              <input type="hidden" name="club_id" value={clubId} />
              <label className="etiquette sm:col-span-2">Nom
                <input name="nom" required placeholder="Ex. : President's Cup" className="champ" />
              </label>
              <label className="etiquette">Date
                <input name="jour" type="date" required defaultValue={jour} className="champ" />
              </label>
              <label className="etiquette">Inscriptions jusqu&apos;au
                <input name="date_limite_inscription" type="date" required defaultValue={ajouterJours(jour, -2)} className="champ" />
              </label>
              <label className="etiquette">Parcours
                <select name="parcours_id" className="champ">
                  {parcours.map((p) => <option key={p.id} value={p.id}>{p.nom} ({p.nb_trous} trous)</option>)}
                </select>
              </label>
              <label className="etiquette">Formule
                <select name="formule" className="champ">
                  {Object.entries(LIBELLES_FORMULES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
              <label className="etiquette">Pourcentage de l&apos;index (0 = sans index)
                <input name="pourcentage_index" type="number" min={0} max={100} defaultValue={100} className="champ" />
              </label>
              <label className="etiquette">Droit de jeu (FCFA, réglé à l&apos;accueil)
                <input name="droit_jeu" inputMode="numeric" defaultValue={0} className="champ" />
              </label>
              <label className="etiquette">Premier départ
                <input name="heure_premier_depart" type="time" defaultValue="08:00" className="champ" />
              </label>
              <label className="etiquette">Joueurs par partie
                <select name="taille_parties" defaultValue="4" className="champ">
                  <option value="2">2</option><option value="3">3</option><option value="4">4</option>
                </select>
              </label>
            </FormDepart>
          )}
          {parcours?.length && mesRoles.includes("admin") ? (
            <Link href={`/club/${clubId}/parcours`} className="lien text-sm">Modifier le parcours</Link>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
