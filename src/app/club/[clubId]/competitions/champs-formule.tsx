"use client";

import { useState } from "react";
import { LIBELLES_FORMULES, PARTS_SCRAMBLE, enEquipe, type Formule } from "@/lib/competitions";

/** Formule et ce qui en dépend : en scramble, le handicap d'équipe et les parties de deux équipes sont fixés. */
export function ChampsFormule() {
  const [formule, setFormule] = useState<Formule>("stableford");
  return (
    <>
      <label className="etiquette">Formule
        <select name="formule" value={formule} onChange={(e) => setFormule(e.target.value as Formule)} className="champ">
          {Object.entries(LIBELLES_FORMULES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      {enEquipe(formule) ? (
        <p className="message message-ok sm:col-span-2">
          Équipes de 2, deux équipes par partie. Handicap d&apos;équipe : {PARTS_SCRAMBLE.petit} % du plus petit index
          + {PARTS_SCRAMBLE.grand} % du plus grand, retiré du total des coups.
        </p>
      ) : (
        <>
          <label className="etiquette">Pourcentage de l&apos;index
            <input name="pourcentage_index" type="number" min={0} max={100} defaultValue={100} className="champ" />
          </label>
          <label className="etiquette">Joueurs par partie
            <select name="taille_parties" defaultValue="4" className="champ">
              <option value="2">2</option><option value="3">3</option><option value="4">4</option>
            </select>
          </label>
        </>
      )}
    </>
  );
}
