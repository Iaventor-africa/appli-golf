/**
 * Index club simplifié (sans slope ni PCC), spécification V1 § 3.
 * Fonctions pures : aucune dépendance, aucune lecture en base.
 */

export const INDEX_MAX = 54;
export const HAUSSE_MAX_12_MOIS = 5;

/** Coups reçus sur chaque trou, selon l'index de jeu et l'ordre de difficulté (1 = le plus difficile). */
export function coupsRecusParTrou(indexDeJeu: number, ordreDifficulte: number[]): number[] {
  const n = ordreDifficulte.length;
  const base = Math.floor(indexDeJeu / n);
  const reste = indexDeJeu - base * n;
  return ordreDifficulte.map((rang) => base + (rang <= reste ? 1 : 0));
}

/** Score brut ajusté : chaque trou est plafonné au double bogey net (par + 2 + coups reçus). */
export function scoreBrutAjuste(scores: number[], pars: number[], coupsRecus: number[]): number {
  if (scores.length !== pars.length || scores.length !== coupsRecus.length) {
    throw new Error("scores, pars et coupsRecus doivent avoir la même longueur");
  }
  return scores.reduce((total, score, i) => total + Math.min(score, pars[i] + 2 + coupsRecus[i]), 0);
}

/** Différentiel d'une carte. Une carte 9 trous compte double. */
export function differentiel(brutAjuste: number, parJoue: number, nbTrous: 9 | 18): number {
  const ecart = brutAjuste - parJoue;
  return nbTrous === 9 ? ecart * 2 : ecart;
}

/** Nombre de meilleurs différentiels retenus selon le nombre de cartes (0 = index fixé par le comité). */
export function nbCartesRetenues(nbCartes: number): number {
  if (nbCartes < 3) return 0;
  if (nbCartes <= 5) return 1;
  if (nbCartes <= 8) return 2;
  if (nbCartes <= 11) return 3;
  if (nbCartes <= 14) return 4;
  if (nbCartes <= 16) return 5;
  if (nbCartes <= 18) return 6;
  if (nbCartes === 19) return 7;
  return 8;
}

/**
 * Index à partir des différentiels, du plus ancien au plus récent.
 * Renvoie null tant qu'il y a moins de 3 cartes (index provisoire du comité).
 * plancher12Mois : plus bas index des 12 derniers mois, s'il existe.
 */
export function calculerIndex(differentiels: number[], plancher12Mois?: number | null): number | null {
  const recents = differentiels.slice(-20);
  const retenus = nbCartesRetenues(recents.length);
  if (retenus === 0) return null;
  const meilleurs = [...recents].sort((a, b) => a - b).slice(0, retenus);
  let index = meilleurs.reduce((a, b) => a + b, 0) / retenus;
  if (plancher12Mois != null) index = Math.min(index, plancher12Mois + HAUSSE_MAX_12_MOIS);
  index = Math.min(index, INDEX_MAX);
  return Math.round(index * 10) / 10;
}

/** Index de jeu d'une compétition : index arrondi à l'entier, multiplié par le pourcentage de la formule. */
export function indexDeJeu(index: number, pourcentage = 100): number {
  return Math.round((Math.round(index) * pourcentage) / 100);
}
