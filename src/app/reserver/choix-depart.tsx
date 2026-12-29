"use client";

import { useState } from "react";
import { reserverDepart, type EtatDepart } from "@/app/actions-departs";
import { FormDepart } from "@/app/formulaire-depart";
import { parcoursPossibles } from "@/lib/departs";

export type DepartAffiche = { heure: string; trou: number; joueurs: string[]; blocage: string | null };

const places = (n: number) => (n <= 0 ? "Complet" : `${n} place${n > 1 ? "s" : ""}`);

/** Grille des heures du jour ; toucher une heure ouvre le récapitulatif et la confirmation. */
export function ChoixDepart({ clubId, jour, libelleDuJour, departs, trous, joueursMax, limite18, empechement, visiteur, greenFee }: {
  clubId: string; jour: string; libelleDuJour: string; departs: DepartAffiche[]; trous: number[]; joueursMax: number;
  /** Dernière heure de départ pour 18 trous (« HH:MM ») ; après, 9 trous seulement. */
  limite18: string;
  /** Raison pour laquelle la personne ne peut pas réserver ce jour-là ; la grille reste consultable. */
  empechement: string | null;
  /** Compte sans adhésion à ce club : il doit son green fee et ne voit pas les noms des autres joueurs. */
  visiteur: boolean;
  /** Green fee du jour, déjà mis en forme ; null si le club n'en a pas publié ou s'il est gratuit. */
  greenFee: string | null;
}) {
  const [trou, setTrou] = useState(trous[0]);
  const [heure, setHeure] = useState<string | null>(null);
  const [parcours, setParcours] = useState<9 | 18>(18);
  const duTrou = departs.filter((d) => d.trou === trou);
  const choisi = duTrou.find((d) => d.heure === heure);
  const libres = choisi ? joueursMax - choisi.joueurs.length : 0;
  const possibles: (9 | 18)[] = choisi ? parcoursPossibles(choisi.heure, limite18) : [18, 9];
  const nbTrous = possibles.includes(parcours) ? parcours : possibles[0];
  const periodes = [
    { titre: "Matin", liste: duTrou.filter((d) => d.heure < "12:00") },
    { titre: "Après-midi", liste: duTrou.filter((d) => d.heure >= "12:00") },
  ].filter((p) => p.liste.length);

  async function reserver(etat: EtatDepart, formData: FormData) {
    const resultat = await reserverDepart(etat, formData);
    // Le départ confirmé s'affiche en haut de la page.
    if (!resultat.erreur) window.scrollTo({ top: 0 });
    return resultat;
  }

  return (
    <div className={`grid items-start gap-6 lg:grid-cols-[1fr_20rem] ${choisi ? "pb-72 lg:pb-0" : ""}`}>
      <div className="flex min-w-0 flex-col gap-6">
        {trous.length > 1 ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 flex items-center gap-3 text-xl font-bold"><span className="etape">2</span>Trou de départ</legend>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-marque-pale p-1 sm:w-72">
              {trous.map((t) => (
                <button key={t} type="button" aria-pressed={t === trou} onClick={() => { setTrou(t); setHeure(null); }}
                  className={`min-h-11 rounded-lg font-semibold ${t === trou ? "bg-white text-marque shadow-sm" : "text-encre-2"}`}>
                  Trou {t}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        <section className="flex flex-col gap-4">
          <h2 className="flex items-center gap-3 text-xl"><span className="etape">{trous.length > 1 ? 3 : 2}</span>Heure de départ</h2>
          {periodes.length === 0 ? <p className="text-encre-2">Plus de départ ce jour-là. Choisissez un autre jour.</p> : null}
          {periodes.map((p) => (
            <div key={p.titre} className="flex flex-col gap-2">
              <h3 className="text-sm text-encre-2">{p.titre}</h3>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2">
                {p.liste.map((d) => {
                  const reste = joueursMax - d.joueurs.length;
                  const actif = d.heure === heure;
                  return (
                    <li key={d.heure}>
                      <button type="button" disabled={Boolean(d.blocage)} aria-pressed={actif} title={d.blocage ?? undefined}
                        onClick={() => setHeure(actif ? null : d.heure)}
                        className={`flex w-full flex-col items-center rounded-xl border-[1.5px] px-1 py-2 leading-tight disabled:cursor-not-allowed ${
                          actif ? "border-accent bg-accent text-white"
                            : d.blocage || reste <= 0 ? "hachure border-trait text-encre-2"
                              : "border-trait bg-white hover:border-marque"
                        }`}>
                        <span className="text-lg font-bold tabular-nums">{d.heure}</span>
                        <span className={`text-xs ${actif ? "" : d.blocage || reste <= 0 ? "" : reste < joueursMax ? "text-accent" : "text-marque"}`}>
                          {d.blocage ? "Bloqué" : places(reste)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      </div>

      <aside aria-live="polite"
        className={`${choisi ? "fixed inset-x-0 bottom-[calc(3.7rem+env(safe-area-inset-bottom))] z-30 max-h-[70dvh] overflow-y-auto rounded-t-2xl border-t-4 border-accent shadow-[0_-10px_30px_rgb(0_40_15/.18)] md:bottom-0" : "hidden"} bg-white p-4 lg:sticky lg:inset-auto lg:top-24 lg:block lg:rounded-2xl lg:border lg:border-t-4 lg:border-trait lg:border-t-accent lg:p-5 lg:shadow-none`}>
        {choisi ? (
          <div className="mx-auto flex max-w-xl flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-encre-2 first-letter:uppercase">{libelleDuJour}</p>
                <p className="text-2xl font-bold text-accent">{choisi.heure}{trous.length > 1 ? ` · trou ${trou}` : ""}</p>
              </div>
              <button type="button" onClick={() => setHeure(null)} className="min-h-11 px-2 font-semibold text-encre-2 underline">Fermer</button>
            </div>
            <p className="text-sm text-encre-2">
              {choisi.joueurs.length ? (visiteur ? `Joueurs déjà inscrits : ${choisi.joueurs.length}` : `Déjà inscrits : ${choisi.joueurs.join(", ")}`) : "Personne n'est encore inscrit sur ce départ."}
            </p>
            {empechement ? <p className="message bg-accent-pale text-accent">{empechement}</p>
              : libres <= 0 ? <p className="message message-refus">Ce départ est complet.</p> : (
                <FormDepart key={`${trou}-${choisi.heure}`} action={reserver} libelle={`Réserver à ${choisi.heure} · ${nbTrous} trous`} pleineLargeur className="flex flex-col gap-3">
                  <input type="hidden" name="club_id" value={clubId} />
                  <input type="hidden" name="trou_depart" value={trou} />
                  <input type="hidden" name="jour" value={jour} />
                  <input type="hidden" name="heure" value={choisi.heure} />
                  <input type="hidden" name="nb_trous" value={nbTrous} />
                  {possibles.length > 1 ? (
                    <fieldset>
                      <legend className="mb-1 text-sm font-semibold">Parcours</legend>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-marque-pale p-1">
                        {possibles.map((n) => (
                          <button key={n} type="button" aria-pressed={n === nbTrous} onClick={() => setParcours(n)}
                            className={`min-h-11 rounded-lg font-semibold ${n === nbTrous ? "bg-white text-marque shadow-sm" : "text-encre-2"}`}>
                            {n} trous
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ) : (
                    <p className="message bg-marque-pale text-marque">Après {limite18}, les départs se font en 9 trous.</p>
                  )}
                  {visiteur ? (
                    <p className="message bg-marque-pale text-marque">
                      {greenFee ? <>Votre green fee : <strong>{greenFee}</strong>, à régler à l&apos;accueil.</> : "Aucun green fee ce jour-là."}
                    </p>
                  ) : null}
                  {libres > 1 ? (
                    <details>
                      <summary className="min-h-9 py-1 font-semibold text-marque">Ajouter des invités</summary>
                      <div className="mt-2 flex flex-col gap-2">
                        {greenFee ? <p className="text-sm text-encre-2">Chaque invité règle son propre green fee à l&apos;accueil : {greenFee}.</p> : null}
                        {Array.from({ length: Math.min(libres - 1, 3) }, (_, i) => (
                          <input key={i} name={`invite_${i + 1}`} placeholder={`Nom de l'invité ${i + 1}`} aria-label={`Nom de l'invité ${i + 1}`} className="champ" />
                        ))}
                      </div>
                    </details>
                  ) : null}
                </FormDepart>
              )}
          </div>
        ) : (
          <>
            <h2 className="text-lg text-marque">Votre départ</h2>
            <p className="mt-1 text-encre-2">Touchez une heure pour voir qui joue et réserver votre place.</p>
          </>
        )}
      </aside>
    </div>
  );
}
