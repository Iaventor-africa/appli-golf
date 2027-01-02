import { createClient } from "@/lib/supabase/server";
import {
  LIBELLES_CARTES, classer, coupsRecusCarte, type CarteJoueur, type Formule, type Trou,
} from "@/lib/competitions";
import { heureCourte } from "@/lib/departs";
import { enregistrerCarte, signerCarte } from "./actions-competitions";
import { FormDepart } from "./formulaire-depart";
import { Pastille } from "./composants/cadre";

export type Inscrit = {
  inscription_id: string; joueur_id: string | null; nom: string; index_jeu: number; droit_paye: boolean;
  heure_depart: string | null; ordre: number | null; statut_carte: CarteJoueur["statut_carte"]; est_moi: boolean; je_marque: boolean;
};

export type JoueurEquipe = { id: string; nom: string; handicap: number | null; equipe_id: string | null };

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
  const [{ data: trous }, { data: inscrits, error }, { data: lus, error: erreurJoueurs }] = await Promise.all([
    supabase.from("trous").select("numero, par, ordre_difficulte").eq("parcours_id", competition.parcours_id).order("numero"),
    supabase.rpc("inscrits_competition", { competition: competitionId }),
    supabase.from("joueurs_equipes").select("id, nom, handicap, equipe_id").eq("competition_id", competitionId).order("nom"),
  ]);
  if (erreurJoueurs) throw new Error(`Lecture des joueurs des équipes impossible : ${erreurJoueurs.message}`);
  const joueurs = (lus ?? []) as JoueurEquipe[];
  if (error) throw new Error(`Lecture des inscrits impossible : ${error.message}`);
  const liste = (inscrits ?? []) as Inscrit[];
  const { data: scores } = liste.length
    ? await supabase.from("scores_competition").select("inscription_id, trou, coups").in("inscription_id", liste.map((i) => i.inscription_id))
    : { data: [] };
  const cartes: CarteJoueur[] = liste.map((i) => ({
    inscription_id: i.inscription_id, index_jeu: i.index_jeu, statut_carte: i.statut_carte,
    nom: [i.nom, joueurs.filter((j) => j.equipe_id === i.inscription_id).map((j) => j.nom).join(" et ")].filter(Boolean).join(" : "),
    scores: Object.fromEntries((scores ?? []).filter((s) => s.inscription_id === i.inscription_id).map((s) => [s.trou, s.coups])),
  }));
  return { competition: competition as unknown as Competition, trous: (trous ?? []) as Trou[], inscrits: liste, cartes, joueurs };
}

/** Liste des départs par partie. */
export function ListeDepartsCompetition({ inscrits, sansIndex }: { inscrits: Inscrit[]; sansIndex: boolean }) {
  const parties = new Map<string, Inscrit[]>();
  for (const i of inscrits) {
    const cle = i.heure_depart ? heureCourte(i.heure_depart) : "—";
    parties.set(cle, [...(parties.get(cle) ?? []), i]);
  }
  return (
    <ol className="carte flex flex-col divide-y divide-trait p-0">
      {[...parties.entries()].map(([heure, joueurs]) => {
        const mienne = joueurs.some((j) => j.est_moi);
        return (
          <li key={heure} className={`flex gap-4 px-4 py-3 ${mienne ? "bg-accent-pale" : ""}`}>
            <span className={`w-14 text-lg font-bold tabular-nums ${mienne ? "text-accent" : "text-marque"}`}>{heure}</span>
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {joueurs.map((j) => (
                <span key={j.inscription_id} className={j.est_moi ? "font-semibold text-accent" : ""}>
                  {j.nom}{sansIndex ? null : <span className="text-sm text-encre-2"> ({j.index_jeu})</span>}
                </span>
              ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const TONS_CARTE = { en_saisie: "neutre", signee: "alerte", validee: "ok" } as const;

export function PastilleCarte({ statut }: { statut: CarteJoueur["statut_carte"] }) {
  return <Pastille ton={TONS_CARTE[statut]}>{LIBELLES_CARTES[statut]}</Pastille>;
}

/** Carte complète en tableau : saisie ou correction sur grand écran (secrétariat), lecture sinon. */
export function FormCarte({ carte, trous, formule, modifiable, peutSigner }: {
  carte: CarteJoueur; trous: Trou[]; formule: Formule; modifiable: boolean; peutSigner: boolean;
}) {
  const recus = coupsRecusCarte(carte.index_jeu, trous, formule);
  const total = Object.values(carte.scores).reduce((a, b) => a + b, 0);
  return (
    <div className="carte flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">{carte.nom}</p>
        <span className="text-sm text-encre-2">index de jeu {carte.index_jeu}{total ? ` · ${total} coups` : ""}</span>
        <PastilleCarte statut={carte.statut_carte} />
      </div>
      <FormDepart action={enregistrerCarte} libelle="Enregistrer la carte" style="discret" className="flex flex-col gap-3">
        <input type="hidden" name="inscription_id" value={carte.inscription_id} />
        <input type="hidden" name="nb_trous" value={trous.length} />
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-9">
          {trous.map((t) => (
            <label key={t.numero} className="flex flex-col items-center gap-0.5 text-xs text-encre-2">
              <span className="font-semibold text-encre">{t.numero}</span>
              <span>par {t.par}{recus[t.numero] ? ` +${recus[t.numero]}` : ""}</span>
              <input type="hidden" name={`avant_${t.numero}`} value={carte.scores[t.numero] ?? ""} />
              <input name={`coups_${t.numero}`} inputMode="numeric" defaultValue={carte.scores[t.numero] ?? ""}
                disabled={!modifiable} className="champ px-1 text-center tabular-nums" aria-label={`Coups au trou ${t.numero}`} />
            </label>
          ))}
        </div>
      </FormDepart>
      {peutSigner ? (
        <FormDepart action={signerCarte} libelle={`Contresigner la carte de ${carte.nom}`}>
          <input type="hidden" name="inscription_id" value={carte.inscription_id} />
        </FormDepart>
      ) : null}
    </div>
  );
}

/** Classements net et brut. Seules les cartes complètes sont classées ; elles restent provisoires tant qu'elles ne sont pas validées. */
export function Classements({ cartes, trous, formule, sansIndex }: { cartes: CarteJoueur[]; trous: Trou[]; formule: Formule; sansIndex: boolean }) {
  const blocs = [
    { titre: "Classement net", lignes: classer(cartes, trous, formule, true), net: true },
    { titre: "Classement brut", lignes: classer(cartes, trous, formule, false), net: false },
  ].filter((b) => !(sansIndex && b.net)); // sans index, net et brut sont identiques
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {blocs.map((b) => (
        <section key={b.titre} className="carte flex flex-col gap-2 p-0">
          <h3 className="px-4 pt-4 text-lg">{b.titre}</h3>
          <table className="w-full text-left">
            <thead className="border-b border-trait text-sm text-encre-2">
              <tr>
                <th className="py-2 pl-4 font-semibold">Rang</th><th className="font-semibold">Joueur</th>
                <th className="text-right font-semibold">{formule === "stableford" ? "Points" : "Score"}</th>
                <th className="pr-4 pl-3 font-semibold"><span className="sr-only">Carte</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-trait">
              {b.lignes.map((l) => (
                <tr key={l.inscription_id}>
                  <td className="py-2 pl-4 font-bold text-marque tabular-nums">{l.rang ?? "—"}</td>
                  <td>{l.nom}</td>
                  <td className="text-right font-semibold tabular-nums">
                    {!l.complete ? <span className="text-sm font-normal text-encre-2">{l.trous_joues} trou{l.trous_joues > 1 ? "s" : ""}</span>
                      : formule === "stableford" ? (b.net ? l.points_net : l.points_brut) : (b.net ? l.net : l.brut)}
                  </td>
                  <td className="pr-4 pl-3 text-right">{l.statut_carte !== "en_saisie" ? <PastilleCarte statut={l.statut_carte} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
