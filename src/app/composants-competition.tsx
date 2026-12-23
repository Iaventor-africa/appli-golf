import { createClient } from "@/lib/supabase/server";
import {
  LIBELLES_CARTES, classer, coupsRecusCarte, type CarteJoueur, type Formule, type Trou,
} from "@/lib/competitions";
import { heureCourte } from "@/lib/departs";
import { enregistrerCarte, signerCarte } from "./actions-competitions";
import { FormDepart } from "./formulaire-depart";

export type Inscrit = {
  inscription_id: string; joueur_id: string; nom: string; index_jeu: number; droit_paye: boolean;
  heure_depart: string | null; ordre: number | null; statut_carte: CarteJoueur["statut_carte"]; est_moi: boolean; je_marque: boolean;
};

export type Competition = {
  id: string; club_id: string; nom: string; jour: string; formule: Formule; pourcentage_index: number;
  date_limite_inscription: string; droit_jeu: number; heure_premier_depart: string; taille_parties: number;
  statut: "brouillon" | "inscriptions" | "tirage_publie" | "terminee"; parcours_id: string;
  parcours: { nom: string; nb_trous: number } | null;
};

/** Compétition, trous du parcours, inscrits (avec noms) et scores. null si introuvable ou non visible. */
export async function chargerCompetition(competitionId: string) {
  const supabase = await createClient();
  const { data: competition } = await supabase.from("competitions")
    .select("id, club_id, nom, jour, formule, pourcentage_index, date_limite_inscription, droit_jeu, heure_premier_depart, taille_parties, statut, parcours_id, parcours(nom, nb_trous)")
    .eq("id", competitionId).maybeSingle();
  if (!competition) return null;
  const [{ data: trous }, { data: inscrits, error }] = await Promise.all([
    supabase.from("trous").select("numero, par, ordre_difficulte").eq("parcours_id", competition.parcours_id).order("numero"),
    supabase.rpc("inscrits_competition", { competition: competitionId }),
  ]);
  if (error) throw new Error(`Lecture des inscrits impossible : ${error.message}`);
  const liste = (inscrits ?? []) as Inscrit[];
  const { data: scores } = liste.length
    ? await supabase.from("scores_competition").select("inscription_id, trou, coups").in("inscription_id", liste.map((i) => i.inscription_id))
    : { data: [] };
  const cartes: CarteJoueur[] = liste.map((i) => ({
    inscription_id: i.inscription_id, nom: i.nom, index_jeu: i.index_jeu, statut_carte: i.statut_carte,
    scores: Object.fromEntries((scores ?? []).filter((s) => s.inscription_id === i.inscription_id).map((s) => [s.trou, s.coups])),
  }));
  return { competition: competition as unknown as Competition, trous: (trous ?? []) as Trou[], inscrits: liste, cartes };
}

/** Liste des départs par partie. */
export function ListeDepartsCompetition({ inscrits }: { inscrits: Inscrit[] }) {
  const parties = new Map<string, Inscrit[]>();
  for (const i of inscrits) {
    const cle = i.heure_depart ? heureCourte(i.heure_depart) : "—";
    parties.set(cle, [...(parties.get(cle) ?? []), i]);
  }
  return (
    <ol className="flex flex-col divide-y divide-neutral-200 rounded border border-neutral-200 text-sm">
      {[...parties.entries()].map(([heure, joueurs]) => (
        <li key={heure} className="flex gap-4 p-2">
          <span className="w-14 font-mono font-semibold">{heure}</span>
          <span>{joueurs.map((j) => `${j.nom} (${j.index_jeu})`).join(" · ")}</span>
        </li>
      ))}
    </ol>
  );
}

/** Carte de score : saisie trou par trou, avec par et coups reçus. */
export function FormCarte({ carte, trous, modifiable, peutSigner }: {
  carte: CarteJoueur; trous: Trou[]; modifiable: boolean; peutSigner: boolean;
}) {
  const recus = coupsRecusCarte(carte.index_jeu, trous);
  const total = Object.values(carte.scores).reduce((a, b) => a + b, 0);
  const champ = "w-12 rounded border border-neutral-300 px-1 py-1 text-center";
  return (
    <div className="flex flex-col gap-2 rounded border border-neutral-200 p-3">
      <p className="font-medium">
        {carte.nom} · index de jeu {carte.index_jeu} · {LIBELLES_CARTES[carte.statut_carte]}
        {total ? ` · ${total} coups` : ""}
      </p>
      <FormDepart action={enregistrerCarte} libelle="Enregistrer la carte" className="flex flex-col gap-2">
        <input type="hidden" name="inscription_id" value={carte.inscription_id} />
        <input type="hidden" name="nb_trous" value={trous.length} />
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-9">
          {trous.map((t) => (
            <label key={t.numero} className="flex flex-col items-center text-xs">
              <span>Trou {t.numero}</span>
              <span className="text-neutral-500">par {t.par}{recus[t.numero] ? ` · +${recus[t.numero]}` : ""}</span>
              <input type="hidden" name={`avant_${t.numero}`} value={carte.scores[t.numero] ?? ""} />
              <input name={`coups_${t.numero}`} inputMode="numeric" defaultValue={carte.scores[t.numero] ?? ""}
                disabled={!modifiable} className={champ} aria-label={`Coups au trou ${t.numero}`} />
            </label>
          ))}
        </div>
      </FormDepart>
      {peutSigner ? (
        <FormDepart action={signerCarte} libelle={`Contresigner la carte de ${carte.nom}`} style="discret">
          <input type="hidden" name="inscription_id" value={carte.inscription_id} />
        </FormDepart>
      ) : null}
    </div>
  );
}

/** Classements net et brut. */
export function Classements({ cartes, trous, formule }: { cartes: CarteJoueur[]; trous: Trou[]; formule: Formule }) {
  const blocs = [
    { titre: "Classement net", lignes: classer(cartes, trous, formule, true), net: true },
    { titre: "Classement brut", lignes: classer(cartes, trous, formule, false), net: false },
  ];
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {blocs.map((b) => (
        <section key={b.titre} className="flex flex-col gap-2">
          <h3 className="font-medium">{b.titre}</h3>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-300">
              <tr><th className="py-1">Rang</th><th>Joueur</th><th className="text-right">{formule === "stableford" ? "Points" : "Score"}</th><th className="pl-2">Carte</th></tr>
            </thead>
            <tbody>
              {b.lignes.map((l) => (
                <tr key={l.inscription_id} className="border-b border-neutral-100">
                  <td className="py-1">{l.rang ?? "—"}</td>
                  <td>{l.nom}</td>
                  <td className="text-right tabular-nums">
                    {!l.complete ? `${l.trous_joues} trous` : formule === "stableford" ? (b.net ? l.points_net : l.points_brut) : (b.net ? l.net : l.brut)}
                  </td>
                  <td className="pl-2 text-neutral-500">{LIBELLES_CARTES[l.statut_carte]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
