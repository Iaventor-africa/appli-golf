import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LIBELLES_ROLES, type RolePersonnel } from "@/lib/roles";
import { LIBELLES_NATURES, lireSaison, type NatureSomme } from "@/lib/cotisations";
import { copierFormules, enregistrerFormules } from "../actions";
import { enregistrerReglagesDeparts } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";
import { Formulaire, champ } from "../formulaire";

export default function AdministrationClub({ params, searchParams }: PageProps<"/club/[clubId]/admin">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-8">
      <Suspense fallback={<p>Chargement…</p>}>
        <ContenuAdministration params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ContenuAdministration({ params, searchParams }: PageProps<"/club/[clubId]/admin">) {
  const { clubId } = await params;
  const saison = lireSaison((await searchParams).saison);
  await exigerRole(clubId, ["admin"]);
  const supabase = await createClient();
  const [{ data: club }, { data: personnel }, { data: tarifs }] = await Promise.all([
    supabase.from("clubs").select("nom, intervalle_departs_min, joueurs_max_par_depart, reservation_jours_avance, heure_premier_depart, heure_dernier_depart, annulation_minutes_avant, departs_trou_10")
      .eq("id", clubId).maybeSingle(),
    supabase.from("roles").select("role, joueurs(prenom, nom)").eq("club_id", clubId),
    supabase.from("formules_cotisation").select("id, nature, libelle, montant")
      .eq("club_id", clubId).eq("saison", saison).order("nature").order("ordre"),
  ]);
  type Ligne = { id: string; nature: NatureSomme; libelle: string; montant: number | "" };
  const lignes: Ligne[] = [
    ...((tarifs ?? []) as Ligne[]),
    ...Array.from({ length: 3 }, () => ({ id: "", nature: "cotisation" as const, libelle: "", montant: "" as const })),
  ];

  return (
    <>
      <h1 className="text-2xl font-semibold">Administration · {club?.nom}</h1>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Réglages des départs</h2>
        <FormDepart action={enregistrerReglagesDeparts} libelle="Enregistrer les réglages" className="grid gap-3 sm:grid-cols-3">
          <input type="hidden" name="club_id" value={clubId} />
          <label className="flex flex-col gap-1 text-sm">Premier départ
            <input name="heure_premier_depart" type="time" required defaultValue={club?.heure_premier_depart?.slice(0, 5)} className={champ} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Dernier départ
            <input name="heure_dernier_depart" type="time" required defaultValue={club?.heure_dernier_depart?.slice(0, 5)} className={champ} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Intervalle (minutes)
            <input name="intervalle_departs_min" type="number" min={5} max={30} required defaultValue={club?.intervalle_departs_min} className={champ} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Joueurs par départ
            <input name="joueurs_max_par_depart" type="number" min={1} max={4} required defaultValue={club?.joueurs_max_par_depart} className={champ} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Réservation ouverte (jours à l&apos;avance)
            <input name="reservation_jours_avance" type="number" min={0} max={60} required defaultValue={club?.reservation_jours_avance} className={champ} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Annulation par le joueur jusqu&apos;à (minutes avant le départ)
            <input name="annulation_minutes_avant" type="number" min={0} max={2880} step={5} required defaultValue={club?.annulation_minutes_avant} className={champ} />
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-3">
            <input name="departs_trou_10" type="checkbox" value="oui" defaultChecked={club?.departs_trou_10} />
            Départs possibles du trou 10 (en plus du trou 1)
          </label>
        </FormDepart>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Tarifs des cotisations {saison}</h2>
        <p className="text-sm text-neutral-600">
          Une ligne par formule, montants en FCFA. Les trois lignes vides servent à en ajouter ; videz le libellé
          d&apos;une ligne pour la supprimer. Le libellé est celui choisi sur la fiche du membre : gardez-le identique
          d&apos;une saison à l&apos;autre.{" "}
          <a href={`?saison=${saison - 1}`} className="underline">{saison - 1}</a>{" · "}
          <a href={`?saison=${saison + 1}`} className="underline">{saison + 1}</a>
        </p>
        {!tarifs?.length ? (
          <Formulaire action={copierFormules} libelle={`Recopier les tarifs ${saison - 1}`} libelleEnCours="Copie…">
            <input type="hidden" name="club_id" value={clubId} />
            <input type="hidden" name="saison" value={saison} />
          </Formulaire>
        ) : null}
        <Formulaire action={enregistrerFormules} libelle="Enregistrer les tarifs" className="flex flex-col gap-2">
          <input type="hidden" name="club_id" value={clubId} />
          <input type="hidden" name="saison" value={saison} />
          <input type="hidden" name="nombre_lignes" value={lignes.length} />
          {lignes.map((l, i) => (
            <div key={l.id || `nouvelle-${i}`} className="grid grid-cols-[9rem_1fr_8rem] gap-2 text-sm">
              <input type="hidden" name={`formule_id_${i}`} value={l.id} />
              <select name={`nature_${i}`} defaultValue={l.nature} aria-label="Nature" className={champ}>
                {Object.entries(LIBELLES_NATURES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
              <input name={`libelle_${i}`} defaultValue={l.libelle} placeholder="Ex. : National · seul" aria-label="Libellé"
                className={champ} />
              <input name={`montant_${i}`} defaultValue={l.montant} inputMode="numeric" placeholder="FCFA" aria-label="Montant"
                className={champ} />
            </div>
          ))}
        </Formulaire>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Personnel</h2>
        <ul className="list-disc pl-5 text-sm">
          {(personnel ?? []).map((p, i) => {
            const j = p.joueurs as unknown as { prenom: string; nom: string } | null;
            return <li key={i}>{j ? `${j.prenom} ${j.nom}` : "?"} · {LIBELLES_ROLES[p.role as RolePersonnel]}</li>;
          })}
        </ul>
      </section>

      <Link href={`/club/${clubId}`} className="underline">Retour à l&apos;espace du personnel</Link>
    </>
  );
}
