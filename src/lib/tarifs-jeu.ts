// Tarifs de jeu affichés aux joueurs (green fees, practice, caddies), en fonctions pures (testées).

export type RubriqueTarif = "green_fee" | "practice" | "caddie";

export const LIBELLES_RUBRIQUES: Record<RubriqueTarif, string> = {
  green_fee: "Green fees",
  practice: "Practice",
  caddie: "Caddies",
};

export const RUBRIQUES = Object.keys(LIBELLES_RUBRIQUES) as RubriqueTarif[];

/** À quels jours un green fee s'applique : c'est ce qui fixe la somme due par un visiteur. Vide pour une carte ou un forfait. */
export type JoursGreenFee = "semaine" | "week_end";

export const LIBELLES_JOURS: Record<JoursGreenFee, string> = {
  semaine: "Du lundi au vendredi",
  week_end: "Week-end et fériés",
};

export const JOURS_GREEN_FEE = Object.keys(LIBELLES_JOURS) as JoursGreenFee[];

export type TarifJeu = { saison: number; rubrique: RubriqueTarif; libelle: string; montant: number };

/**
 * Tarifs à montrer : ceux de la saison en cours ou, tant qu'ils ne sont pas saisis, les derniers connus.
 * Jamais ceux d'une saison à venir. Null si le club n'en a aucun.
 */
export function tarifsAMontrer<T extends TarifJeu>(tarifs: T[], saison: number): { saison: number; parRubrique: [RubriqueTarif, T[]][] } | null {
  const connues = tarifs.map((t) => t.saison).filter((s) => s <= saison);
  if (!connues.length) return null;
  const retenue = Math.max(...connues);
  return {
    saison: retenue,
    parRubrique: RUBRIQUES
      .map((r): [RubriqueTarif, T[]] => [r, tarifs.filter((t) => t.saison === retenue && t.rubrique === r)])
      .filter(([, lignes]) => lignes.length > 0),
  };
}
