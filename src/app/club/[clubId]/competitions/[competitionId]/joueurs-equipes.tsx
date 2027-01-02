"use client";

import { useState, useTransition } from "react";
import { enregistrerJoueursEquipes, retirerJoueurEquipe, type LigneJoueurEquipe } from "@/app/actions-competitions";
import type { EtatDepart } from "@/app/actions-departs";
import { lireHandicap } from "@/lib/competitions";
import type { JoueurEquipe } from "@/app/composants-competition";

type Saisie = { nom: string; handicap: string; equipe_id: string };
const PANNE = "Pas de réseau : rien n'est enregistré. Réessayez.";

/**
 * Joueurs d'une compétition par équipes : handicap et équipe de chacun, un seul bouton pour tout enregistrer.
 * Seules les lignes modifiées partent ; en cas d'erreur, la saisie reste à l'écran.
 */
export function JoueursEquipes({ competitionId, joueurs, equipes }: {
  competitionId: string; joueurs: JoueurEquipe[]; equipes: { id: string; nom: string }[];
}) {
  const [modifs, setModifs] = useState<Record<string, Saisie>>({});
  const [nouveau, setNouveau] = useState("");
  const [etat, setEtat] = useState<EtatDepart>({});
  const [enCours, demarrer] = useTransition();

  const enBase = (j: JoueurEquipe): Saisie => ({ nom: j.nom, handicap: j.handicap === null ? "" : String(j.handicap).replace(".", ","), equipe_id: j.equipe_id ?? "" });
  const valeur = (j: JoueurEquipe) => modifs[j.id] ?? enBase(j);
  const changer = (j: JoueurEquipe, champ: Partial<Saisie>) => {
    setEtat({});
    setModifs((m) => ({ ...m, [j.id]: { ...(m[j.id] ?? enBase(j)), ...champ } }));
  };
  const lancer = (action: () => Promise<EtatDepart>, reussi: () => void) => demarrer(async () => {
    let r: EtatDepart;
    try { r = await action(); } catch { r = { erreur: PANNE }; }
    setEtat(r);
    if (!r.erreur) reussi();
  });

  const enregistrer = () => {
    const lignes: LigneJoueurEquipe[] = [];
    for (const j of joueurs) {
      const m = modifs[j.id];
      if (!m) continue;
      const handicap = lireHandicap(m.handicap);
      if (handicap === undefined) return setEtat({ erreur: `Handicap de ${m.nom || j.nom} : un nombre entre 0 et 54.` });
      lignes.push({ id: j.id, nom: m.nom, handicap, equipe_id: m.equipe_id || null });
    }
    lancer(() => enregistrerJoueursEquipes(competitionId, lignes), () => setModifs({}));
  };

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-trait">
        {joueurs.map((j) => {
          const v = valeur(j);
          return (
            <li key={j.id} className="flex flex-wrap items-center gap-2 py-3">
              <input value={v.nom} maxLength={60} disabled={enCours} onChange={(e) => changer(j, { nom: e.target.value })}
                className="champ min-h-11 w-full py-1 font-semibold sm:w-auto sm:flex-1" aria-label={`Nom de ${j.nom}`} />
              <label className="flex items-center gap-2 text-sm text-encre-2">Handicap
                <input value={v.handicap} inputMode="decimal" placeholder="–" disabled={enCours} onChange={(e) => changer(j, { handicap: e.target.value })}
                  className="champ min-h-11 w-20 py-1 text-center text-encre tabular-nums" aria-label={`Handicap de ${j.nom}`} />
              </label>
              <select value={v.equipe_id} disabled={enCours} onChange={(e) => changer(j, { equipe_id: e.target.value })}
                className="champ min-h-11 w-auto min-w-0 flex-1 py-1 sm:flex-none" aria-label={`Équipe de ${j.nom}`}>
                <option value="">Sans équipe</option>
                {equipes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
              </select>
              <button type="button" disabled={enCours} className="bouton bouton-danger min-h-11 px-3" aria-label={`Retirer ${j.nom} de la liste`}
                onClick={() => lancer(() => retirerJoueurEquipe(j.id), () => setModifs((m) => Object.fromEntries(Object.entries(m).filter(([id]) => id !== j.id))))}>×</button>
            </li>
          );
        })}
      </ul>
      {joueurs.length ? (
        <button type="button" onClick={enregistrer} disabled={enCours || !Object.keys(modifs).length} className="bouton bouton-principal sticky bottom-24 z-10 md:bottom-4">
          {enCours ? "Enregistrement…" : Object.keys(modifs).length ? "Enregistrer les joueurs" : "Tout est enregistré"}
        </button>
      ) : null}
      {etat.erreur ? <p role="alert" className="message message-refus">{etat.erreur}</p> : null}
      {etat.message ? <p role="status" className="message message-ok">{etat.message}</p> : null}
      <form className="flex flex-wrap gap-2" onSubmit={(e) => {
        e.preventDefault();
        lancer(() => enregistrerJoueursEquipes(competitionId, [{ nom: nouveau, handicap: null, equipe_id: null }]), () => setNouveau(""));
      }}>
        <input value={nouveau} onChange={(e) => setNouveau(e.target.value)} required maxLength={60} placeholder="Nom du joueur" className="champ min-h-11 w-auto flex-1 py-1" aria-label="Nouveau joueur" />
        <button type="submit" disabled={enCours} className="bouton bouton-clair">Ajouter</button>
      </form>
    </div>
  );
}
