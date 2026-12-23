import Link from "next/link";
import { Suspense } from "react";
import { exigerRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { enregistrerParcours } from "@/app/actions-competitions";
import { FormDepart } from "@/app/formulaire-depart";

const champ = "w-14 rounded border border-neutral-300 px-1 py-1 text-center";

export default function Parcours({ params }: PageProps<"/club/[clubId]/parcours">) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <h1 className="text-2xl font-semibold">Parcours</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <Contenu params={params} />
      </Suspense>
    </main>
  );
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
      <p className="text-sm text-neutral-600">
        Le par et la difficulté (1 = trou le plus difficile) de chaque trou servent aux coups reçus, aux points Stableford
        et à l&apos;index. Recopiez-les depuis la carte de score du club.
      </p>
      {blocs.map((p) => {
        const trous = new Map(p.trous.map((t) => [t.numero, t]));
        return (
          <section key={p.id || "nouveau"} className="flex flex-col gap-2 rounded border border-neutral-200 p-3">
            <h2 className="font-medium">{p.id ? p.nom : "Nouveau parcours"}</h2>
            <FormDepart action={enregistrerParcours} libelle="Enregistrer le parcours" className="flex flex-col gap-3">
              <input type="hidden" name="club_id" value={clubId} />
              <input type="hidden" name="parcours_id" value={p.id} />
              <div className="flex flex-wrap gap-3">
                <label className="flex flex-col gap-1 text-sm">Nom
                  <input name="nom" required defaultValue={p.nom} className="rounded border border-neutral-300 px-2 py-1" />
                </label>
                <label className="flex flex-col gap-1 text-sm">Trous
                  <select name="nb_trous" defaultValue={String(p.nb_trous)} className="rounded border border-neutral-300 px-2 py-1">
                    <option value="18">18</option><option value="9">9</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-9">
                {Array.from({ length: 18 }, (_, i) => i + 1).map((n) => (
                  <div key={n} className="flex flex-col items-center gap-1 text-xs">
                    <span>Trou {n}</span>
                    <input name={`par_${n}`} inputMode="numeric" defaultValue={trous.get(n)?.par ?? ""} placeholder="par" className={champ} aria-label={`Par du trou ${n}`} />
                    <input name={`ordre_${n}`} inputMode="numeric" defaultValue={trous.get(n)?.ordre_difficulte ?? ""} placeholder="diff." className={champ} aria-label={`Difficulté du trou ${n}`} />
                  </div>
                ))}
              </div>
            </FormDepart>
          </section>
        );
      })}
      <Link href={`/club/${clubId}/admin`} className="underline">Retour à l&apos;administration</Link>
    </>
  );
}
