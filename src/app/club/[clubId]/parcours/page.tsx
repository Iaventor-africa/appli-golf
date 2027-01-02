import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { enregistrerParcours } from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";
import { Cadre, Titre } from "@/app/composants/cadre";

export default function Parcours({ params }: PageProps<"/club/[clubId]/parcours">) {
  return <Cadre params={params} largeur="large"><Contenu params={params} /></Cadre>;
}

async function Contenu({ params }: Pick<PageProps<"/club/[clubId]/parcours">, "params">) {
  const { clubId } = await params;
  await exigerRole(clubId, ["admin"]);
  const supabase = await createClient();
  const { data: parcours } = await supabase.from("parcours").select("id, nom, nb_trous, trous(numero, par, ordre_difficulte)")
    .eq("club_id", clubId).order("nom");
  const blocs = [...(parcours ?? []), { id: "", nom: "", nb_trous: 18, trous: [] as { numero: number; par: number; ordre_difficulte: number }[] }];

  return (
    <>
      <Titre detail="Le par et la difficulté de chaque trou servent aux coups reçus, aux points Stableford et à l'index.">Parcours</Titre>
      <p className="text-encre-2">
        Recopiez-les depuis la carte de score imprimée du club. Difficulté : 1 pour le trou le plus difficile,
        jusqu&apos;à 18 pour le plus facile (colonne « Hcp » ou « Index » de la carte).
        Pour un parcours spécial plus court, indiquez son nombre de trous et laissez les autres cases vides.
      </p>
      {blocs.map((p) => {
        const trous = new Map(p.trous.map((t) => [t.numero, t]));
        return (
          <section key={p.id || "nouveau"} className="carte flex flex-col gap-4">
            <h2 className="text-xl text-marque">{p.id ? p.nom : "Nouveau parcours"}</h2>
            <FormDepart action={enregistrerParcours} libelle="Enregistrer le parcours" className="flex flex-col gap-3">
              <input type="hidden" name="club_id" value={clubId} />
              <input type="hidden" name="parcours_id" value={p.id} />
              <div className="flex flex-wrap gap-3">
                <label className="etiquette">Nom
                  <input name="nom" required defaultValue={p.nom} className="champ" />
                </label>
                <label className="etiquette">Trous
                  <input name="nb_trous" type="number" min={1} max={18} required defaultValue={p.nb_trous} className="champ" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-9">
                {Array.from({ length: 18 }, (_, i) => i + 1).map((n) => (
                  <div key={n} className="flex flex-col items-center gap-1 text-xs text-encre-2">
                    <span className="font-semibold text-encre">Trou {n}</span>
                    <input name={`par_${n}`} inputMode="numeric" defaultValue={trous.get(n)?.par ?? ""} placeholder="par" className="champ px-1 text-center tabular-nums" aria-label={`Par du trou ${n}`} />
                    <input name={`ordre_${n}`} inputMode="numeric" defaultValue={trous.get(n)?.ordre_difficulte ?? ""} placeholder="diff." className="champ px-1 text-center tabular-nums" aria-label={`Difficulté du trou ${n}`} />
                  </div>
                ))}
              </div>
            </FormDepart>
          </section>
        );
      })}
      <Link href={`/club/${clubId}/competitions`} className="lien">Retour aux compétitions</Link>
    </>
  );
}
