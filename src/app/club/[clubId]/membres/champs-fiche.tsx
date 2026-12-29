import { LIBELLES_CATEGORIES } from "@/lib/membres";
import { createClient } from "@/lib/supabase/server";
import { saisonCourante } from "@/lib/cotisations";

export type ValeursFiche = {
  prenom?: string; nom?: string; telephone?: string | null; email?: string | null;
  date_naissance?: string | null; categorie?: string; formule?: string | null; titulaire_id?: string | null;
};

export type ChoixFiche = { formules: string[]; titulaires: { id: string; nom: string }[] };

/** Formules de cotisation (saison en cours et suivante) et titulaires possibles du club. */
export async function lireChoixFiche(clubId: string, sauf?: string): Promise<ChoixFiche> {
  const supabase = await createClient();
  const saison = saisonCourante();
  const [{ data: formules }, { data: membres }] = await Promise.all([
    supabase.from("formules_cotisation").select("libelle, ordre").eq("club_id", clubId)
      .eq("nature", "cotisation").in("saison", [saison, saison + 1]).order("ordre"),
    supabase.from("adhesions").select("joueur_id, joueurs!adhesions_joueur_id_fkey(prenom, nom)").eq("club_id", clubId).is("titulaire_id", null),
  ]);
  return {
    formules: [...new Set((formules ?? []).map((f) => f.libelle))],
    titulaires: (membres ?? [])
      .filter((m) => m.joueur_id !== sauf)
      .map((m) => {
        const j = m.joueurs as unknown as { prenom: string; nom: string };
        return { id: m.joueur_id, nom: `${j.nom} ${j.prenom}` };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" })),
  };
}

/** Champs communs à l'ajout et à la modification d'un membre. */
export function ChampsFiche({ valeurs = {}, choix }: { valeurs?: ValeursFiche; choix: ChoixFiche }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="etiquette">Prénom
        <input name="prenom" required defaultValue={valeurs.prenom} className="champ" />
      </label>
      <label className="etiquette">Nom
        <input name="nom" required defaultValue={valeurs.nom} className="champ" />
      </label>
      <label className="etiquette">Téléphone
        <input name="telephone" type="tel" placeholder="+237 6…" defaultValue={valeurs.telephone ?? ""} className="champ" />
      </label>
      <label className="etiquette">E-mail (facultatif)
        <input name="email" type="email" defaultValue={valeurs.email ?? ""} className="champ" />
      </label>
      <label className="etiquette">Date de naissance (facultatif)
        <input name="date_naissance" type="date" defaultValue={valeurs.date_naissance ?? ""} className="champ" />
      </label>
      <ChampsAdhesion valeurs={valeurs} choix={choix} />
    </div>
  );
}

/** Champs propres à l'adhésion : catégorie, formule, titulaire. Repris pour accepter une demande d'adhésion. */
export function ChampsAdhesion({ valeurs = {}, choix }: { valeurs?: ValeursFiche; choix: ChoixFiche }) {
  // Une formule qui n'a plus de tarif reste affichée pour ne pas être perdue à l'enregistrement.
  const formules = valeurs.formule && !choix.formules.includes(valeurs.formule)
    ? [...choix.formules, valeurs.formule] : choix.formules;
  return (
    <>
      <label className="etiquette">Catégorie
        <select name="categorie" defaultValue={valeurs.categorie ?? "membre"} className="champ">
          {Object.entries(LIBELLES_CATEGORIES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="etiquette">Formule de cotisation
        <select name="formule" defaultValue={valeurs.formule ?? ""} className="champ">
          <option value="">— À préciser —</option>
          {formules.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </label>
      <label className="etiquette">Couple ou famille : rattaché à
        <select name="titulaire_id" defaultValue={valeurs.titulaire_id ?? ""} className="champ">
          <option value="">— Personne (paie sa propre cotisation) —</option>
          {choix.titulaires.map((t) => <option key={t.id} value={t.id}>{t.nom}</option>)}
        </select>
      </label>
    </>
  );
}
