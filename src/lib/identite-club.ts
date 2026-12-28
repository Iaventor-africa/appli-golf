// Identité visuelle de chaque club : logo, emblème et couleurs.
// Un club sans logo connu reçoit une identité neutre, jamais celle d'un autre club.

export type IdentiteClub = {
  /** Jeu de couleurs, repris par globals.css via l'attribut data-identite. */
  couleurs: "yaounde" | "neutre";
  logo: string | null;
  embleme: string | null;
  initiale: string;
};

export function identiteClub(nom: string): IdentiteClub {
  const initiale = nom.trim().charAt(0).toUpperCase() || "?";
  const normalise = nom.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (normalise.includes("yaounde")) {
    return { couleurs: "yaounde", logo: "/clubs/yaounde-logo.png", embleme: "/clubs/yaounde-embleme.png", initiale };
  }
  return { couleurs: "neutre", logo: null, embleme: null, initiale };
}
