import { LIBELLES_CATEGORIES } from "@/lib/membres";

const champ = "w-full rounded border border-neutral-300 px-3 py-2";

export type ValeursFiche = {
  prenom?: string; nom?: string; telephone?: string | null; email?: string | null;
  date_naissance?: string | null; categorie?: string;
};

/** Champs communs à l'ajout et à la modification d'un membre. */
export function ChampsFiche({ valeurs = {} }: { valeurs?: ValeursFiche }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1">Prénom
        <input name="prenom" required defaultValue={valeurs.prenom} className={champ} />
      </label>
      <label className="flex flex-col gap-1">Nom
        <input name="nom" required defaultValue={valeurs.nom} className={champ} />
      </label>
      <label className="flex flex-col gap-1">Téléphone
        <input name="telephone" type="tel" placeholder="+237 6…" defaultValue={valeurs.telephone ?? ""} className={champ} />
      </label>
      <label className="flex flex-col gap-1">E-mail (facultatif)
        <input name="email" type="email" defaultValue={valeurs.email ?? ""} className={champ} />
      </label>
      <label className="flex flex-col gap-1">Date de naissance (facultatif)
        <input name="date_naissance" type="date" defaultValue={valeurs.date_naissance ?? ""} className={champ} />
      </label>
      <label className="flex flex-col gap-1">Catégorie
        <select name="categorie" defaultValue={valeurs.categorie ?? "membre"} className={champ}>
          {Object.entries(LIBELLES_CATEGORIES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
    </div>
  );
}
