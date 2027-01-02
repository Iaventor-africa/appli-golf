// Compétitions : coups reçus, points Stableford, classements brut et net avec départage.
// Fonctions pures (testées). Règles : docs/regles-metier.md § Compétitions.
import { coupsRecusParTrou } from "./index-club.ts";

export type Formule = "stableford" | "stroke_net" | "scramble_2";

export const LIBELLES_FORMULES: Record<Formule, string> = {
  stableford: "Stableford individuel",
  stroke_net: "Stroke play net",
  scramble_2: "Scramble à 2 (stroke play)",
};

/** Formule jouée par équipes de deux, avec une seule carte par équipe. */
export function enEquipe(formule: Formule): boolean {
  return formule === "scramble_2";
}

/** Valeurs par défaut du handicap d'équipe ; celles d'une compétition sont en base (0019). */
export const PARTS_SCRAMBLE = { petit: 35, grand: 15 } as const;

/** Règles du scramble à 2 affichées aux joueurs (Ol, 2 janv. 2027). Le handicap est ajouté par l'écran. */
export const REGLES_SCRAMBLE: { titre: string; texte: string }[] = [
  { titre: "Déroulement", texte: "Les deux équipes partent ensemble. À chaque coup, les deux partenaires frappent, choisissent leur meilleure balle, marquent son emplacement et rejouent tous les deux de là, jusqu'à ce que la balle entre dans le trou." },
  { titre: "Ordre de jeu", texte: "L'équipe dont la balle retenue est la plus loin du trou joue en premier ; ses deux joueurs frappent à la suite." },
  { titre: "Placement", texte: "La première balle est placée à l'endroit exact de la balle choisie. La seconde est placée à moins d'une longueur de carte de score (environ 15 cm), sans se rapprocher du trou et dans le même lie (fairway, rough, bunker)." },
  { titre: "Sur le green", texte: "Marquez la balle choisie : les deux joueurs puttent exactement depuis ce repère. Tous les trous se finissent, aucun putt n'est donné." },
];

export const LIBELLES_STATUTS_COMPETITION = {
  brouillon: "Brouillon",
  inscriptions: "Inscriptions ouvertes",
  tirage_publie: "Départs publiés",
  terminee: "Terminée",
} as const;

export const LIBELLES_CARTES = { en_saisie: "En saisie", signee: "Contresignée", validee: "Validée" } as const;

export type Trou = { numero: number; par: number; ordre_difficulte: number };

export type CarteJoueur = {
  inscription_id: string;
  nom: string;
  index_jeu: number;
  statut_carte: keyof typeof LIBELLES_CARTES;
  scores: Record<number, number>; // trou → coups
  /** Carte d'équipe : le handicap se retire du total, aucun coup reçu trou par trou. */
  equipe?: boolean;
};

export type LigneClassement = {
  inscription_id: string;
  nom: string;
  index_jeu: number;
  statut_carte: CarteJoueur["statut_carte"];
  trous_joues: number;
  complete: boolean;
  brut: number;
  net: number;
  points_net: number;
  points_brut: number;
  rang: number | null;
};

/** Points Stableford d'un trou : 2 pour le par net, 1 de plus par coup en moins, 0 au-delà du double bogey net. */
export function pointsStableford(coups: number, par: number, coupsRecus: number): number {
  return Math.max(0, par + coupsRecus - coups + 2);
}

type Detail = { trou: Trou; coups: number; recus: number };

function details(carte: CarteJoueur, trous: Trou[], avecHandicap: boolean): Detail[] {
  const tries = [...trous].sort((a, b) => a.numero - b.numero);
  const recus = coupsRecusParTrou(avecHandicap ? carte.index_jeu : 0, tries.map((t) => t.ordre_difficulte));
  return tries.map((t, i) => ({ trou: t, coups: carte.scores[t.numero], recus: recus[i] }));
}

/**
 * Valeurs de départage, de la plus importante à la moins importante, sur les 9, 6, 3 derniers trous puis le dernier.
 * Toujours « plus grand = meilleur » (les scores en coups sont négativés).
 */
function departage(d: Detail[], formule: Formule, net: boolean, indexJeu: number): number[] {
  const n = d.length;
  return [Math.round(n / 2), Math.round(n / 3), Math.round(n / 6), 1].map((k) => {
    const fin = d.slice(n - k);
    if (formule === "stableford") return fin.reduce((s, x) => s + pointsStableford(x.coups, x.trou.par, x.recus), 0);
    const coups = fin.reduce((s, x) => s + x.coups, 0);
    return -(net ? coups - (indexJeu * k) / n : coups);
  });
}

function comparer(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i];
  return 0;
}

/** Classement d'une compétition. net = true pour le classement net, false pour le brut. */
export function classer(cartes: CarteJoueur[], trous: Trou[], formule: Formule, net: boolean): LigneClassement[] {
  const lignes = cartes.map((carte) => {
    const dNet = details(carte, trous, true);
    const dBrut = details(carte, trous, false);
    const joues = dNet.filter((x) => Number.isInteger(x.coups));
    const complete = trous.length > 0 && joues.length === trous.length;
    const brut = joues.reduce((s, x) => s + x.coups, 0);
    const pointsNet = joues.reduce((s, x) => s + pointsStableford(x.coups, x.trou.par, x.recus), 0);
    const pointsBrut = dBrut.filter((x) => Number.isInteger(x.coups)).reduce((s, x) => s + pointsStableford(x.coups, x.trou.par, 0), 0);
    const principal = formule === "stableford" ? (net ? pointsNet : pointsBrut) : -(net ? brut - carte.index_jeu : brut);
    const cles = complete ? [principal, ...departage(net ? dNet : dBrut, formule, net, carte.index_jeu)] : [];
    return {
      ligne: {
        inscription_id: carte.inscription_id, nom: carte.nom, index_jeu: carte.index_jeu, statut_carte: carte.statut_carte,
        trous_joues: joues.length, complete, brut, net: brut - carte.index_jeu, points_net: pointsNet, points_brut: pointsBrut,
        rang: null as number | null,
      },
      cles,
    };
  });

  const completes = lignes.filter((l) => l.ligne.complete).sort((a, b) => comparer(a.cles, b.cles) || a.ligne.nom.localeCompare(b.ligne.nom, "fr"));
  completes.forEach((l, i) => {
    const precedent = completes[i - 1];
    l.ligne.rang = precedent && comparer(precedent.cles, l.cles) === 0 ? precedent.ligne.rang : i + 1;
  });
  const incompletes = lignes.filter((l) => !l.ligne.complete).sort((a, b) => a.ligne.nom.localeCompare(b.ligne.nom, "fr"));
  return [...completes, ...incompletes].map((l) => l.ligne);
}

/** Coups reçus sur chaque trou (ordre des numéros), pour l'affichage de la carte. */
export function coupsRecusCarte(indexJeu: number, trous: Trou[]): Record<number, number> {
  const tries = [...trous].sort((a, b) => a.numero - b.numero);
  const recus = coupsRecusParTrou(indexJeu, tries.map((t) => t.ordre_difficulte));
  return Object.fromEntries(tries.map((t, i) => [t.numero, recus[i]]));
}
