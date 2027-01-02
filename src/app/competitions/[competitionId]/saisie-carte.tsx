"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enEquipe, pointsStableford, type Formule, type Trou } from "@/lib/competitions";
import { enregistrerTrou } from "@/app/actions-competitions";

export type JoueurPartie = {
  inscription_id: string;
  nom: string;
  index_jeu: number;
  est_moi: boolean;
  validee: boolean;
  scores: Record<number, number>;
  recus: Record<number, number>;
};

/**
 * Carte de score sur téléphone : un trou à la fois, tous les joueurs de la partie sur le même écran.
 * Le joueur ou son marqueur choisit les coups avec − et +, puis enregistre et passe au trou suivant.
 */
export function SaisieCarte({ joueurs, trous, formule }: { joueurs: JoueurPartie[]; trous: Trou[]; formule: Formule }) {
  const router = useRouter();
  const equipe = enEquipe(formule);
  const tries = [...trous].sort((a, b) => a.numero - b.numero);
  const premierLibre = tries.find((t) => joueurs.some((j) => !j.validee && j.scores[t.numero] === undefined));
  const [numero, setNumero] = useState(premierLibre?.numero ?? tries[0]?.numero ?? 1);
  const [saisies, setSaisies] = useState<Record<string, Record<number, number>>>(
    () => Object.fromEntries(joueurs.map((j) => [j.inscription_id, { ...j.scores }])),
  );
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const bande = useRef<HTMLOListElement>(null);
  // Garde le trou en cours visible dans la bande des numéros.
  useEffect(() => {
    bande.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [numero]);
  const trou = tries.find((t) => t.numero === numero) ?? tries[0];
  if (!trou) return null;
  const position = tries.indexOf(trou);
  const suivant = tries[position + 1];
  const precedent = tries[position - 1];

  const valeur = (j: JoueurPartie) => saisies[j.inscription_id]?.[trou.numero];
  const changer = (j: JoueurPartie, delta: number) => {
    const actuelle = valeur(j) ?? trou.par + (j.recus[trou.numero] ?? 0);
    const nouvelle = valeur(j) === undefined ? actuelle : Math.min(20, Math.max(1, actuelle + delta));
    setSaisies((s) => ({ ...s, [j.inscription_id]: { ...s[j.inscription_id], [trou.numero]: nouvelle } }));
  };

  const enregistrer = (aller?: number) => {
    const changements = joueurs.filter((j) => !j.validee && valeur(j) !== undefined && valeur(j) !== j.scores[trou.numero])
      .map((j) => ({ inscription: j.inscription_id, coups: valeur(j)! }));
    setErreur(null);
    demarrer(async () => {
      if (changements.length) {
        const r = await enregistrerTrou(trou.numero, changements);
        if (r.erreur) { setErreur(r.erreur); return; }
        router.refresh();
      }
      if (aller) setNumero(aller);
    });
  };

  const total = (j: JoueurPartie) => Object.values(saisies[j.inscription_id] ?? {}).reduce((a, b) => a + b, 0);
  const points = (j: JoueurPartie) => tries.reduce((s, t) => {
    const c = saisies[j.inscription_id]?.[t.numero];
    return c === undefined ? s : s + pointsStableford(c, t.par, j.recus[t.numero] ?? 0);
  }, 0);

  return (
    <div className="carte flex flex-col gap-4">
      <ol ref={bande} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="Trous">
        {tries.map((t) => {
          const complet = joueurs.every((j) => saisies[j.inscription_id]?.[t.numero] !== undefined);
          const actif = t.numero === trou.numero;
          return (
            <li key={t.numero}>
              <button type="button" onClick={() => enregistrer(t.numero)} aria-current={actif ? "step" : undefined}
                aria-label={`Trou ${t.numero}${complet ? ", saisi" : ""}`}
                className={`grid size-9 place-items-center rounded-full border-2 text-sm font-bold tabular-nums ${
                  actif ? "border-marque bg-marque text-white" : complet ? "border-marque-pale bg-marque-pale text-marque" : "border-trait bg-white text-encre-2"
                }`}>
                {t.numero}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="flex items-baseline justify-between gap-3 border-b border-trait pb-3">
        <h3 className="text-2xl text-marque">Trou {trou.numero}</h3>
        <p className="text-lg font-semibold">Par {trou.par}</p>
      </div>

      <ul className="flex flex-col gap-3">
        {joueurs.map((j) => {
          const v = valeur(j);
          const recus = j.recus[trou.numero] ?? 0;
          return (
            <li key={j.inscription_id} className={`flex items-center gap-3 rounded-xl p-2 ${j.est_moi ? "bg-accent-pale" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className={equipe ? "font-semibold" : "truncate font-semibold"}>{j.nom}{j.est_moi ? (equipe ? " (nous)" : " (moi)") : ""}</p>
                <p className="text-sm text-encre-2">
                  {equipe ? `Handicap ${j.index_jeu}, retiré à la fin` : recus ? `${recus} coup${recus > 1 ? "s" : ""} reçu${recus > 1 ? "s" : ""}` : "Aucun coup reçu"}
                  {v !== undefined && formule === "stableford" ? ` · ${pointsStableford(v, trou.par, recus)} pt${pointsStableford(v, trou.par, recus) > 1 ? "s" : ""}` : ""}
                </p>
              </div>
              {j.validee ? (
                <span className="text-sm font-semibold text-ok">{v ?? "—"} · validée</span>
              ) : (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => changer(j, -1)} disabled={enCours || v === undefined || v <= 1}
                    className="bouton bouton-clair size-11 p-0 text-2xl" aria-label={`Un coup de moins pour ${j.nom}`}>−</button>
                  <button type="button" onClick={() => v === undefined && changer(j, 0)}
                    className={`w-10 text-center text-3xl font-bold tabular-nums ${v === undefined ? "text-trait" : "text-encre"}`}
                    aria-label={v === undefined ? `Saisir le par${equipe ? "" : " net"} pour ${j.nom}` : `${v} coups`}>
                    {v ?? "–"}
                  </button>
                  <button type="button" onClick={() => changer(j, 1)} disabled={enCours || (v ?? 0) >= 20}
                    className="bouton bouton-clair size-11 p-0 text-2xl" aria-label={`Un coup de plus pour ${j.nom}`}>+</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {erreur ? <p role="alert" className="message message-refus">{erreur}</p> : null}

      <div className="flex gap-2">
        {precedent ? (
          <button type="button" onClick={() => enregistrer(precedent.numero)} disabled={enCours} className="bouton bouton-clair">
            Trou {precedent.numero}
          </button>
        ) : null}
        <button type="button" onClick={() => enregistrer(suivant?.numero)} disabled={enCours} className="bouton bouton-principal flex-1">
          {enCours ? "Enregistrement…" : suivant ? `Enregistrer · trou ${suivant.numero}` : "Enregistrer le dernier trou"}
        </button>
      </div>

      <dl className="grid grid-cols-2 gap-2 border-t border-trait pt-3 text-sm sm:grid-cols-4">
        {joueurs.map((j) => (
          <div key={j.inscription_id}>
            <dt className="truncate text-encre-2">{equipe ? j.nom : j.nom.split(" ")[0]}</dt>
            <dd className="font-bold tabular-nums">{total(j) || "—"} coups{formule === "stableford" ? ` · ${points(j)} pts` : ""}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
