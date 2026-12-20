// Règles d'accès aux espaces du personnel, en fonctions pures (testées).
// La base reste la vraie barrière : ces règles ne servent qu'à orienter l'affichage
// et les redirections, les politiques RLS refusent de toute façon les lignes d'un autre club.

export type RolePersonnel = "accueil" | "sportif" | "comite" | "admin";

export type RoleDansClub = { club_id: string; role: RolePersonnel };

export const LIBELLES_ROLES: Record<RolePersonnel, string> = {
  accueil: "Accueil",
  sportif: "Secrétariat sportif",
  comite: "Comité",
  admin: "Administrateur du club",
};

/** Vrai si la personne a au moins un des rôles admis dans ce club (n'importe quel rôle si la liste est vide). */
export function aRoleDansClub(roles: RoleDansClub[], clubId: string, admis: RolePersonnel[] = []): boolean {
  return roles.some((r) => r.club_id === clubId && (admis.length === 0 || admis.includes(r.role)));
}

/** Les rôles d'une personne dans un club, dans l'ordre d'affichage. */
export function rolesDansClub(roles: RoleDansClub[], clubId: string): RolePersonnel[] {
  const ordre: RolePersonnel[] = ["admin", "comite", "sportif", "accueil"];
  const presents = new Set(roles.filter((r) => r.club_id === clubId).map((r) => r.role));
  return ordre.filter((r) => presents.has(r));
}

/** Chemin de retour accepté après connexion : uniquement un chemin interne, jamais une autre adresse. */
export function cheminDeRetour(valeur: unknown): string {
  if (typeof valeur !== "string" || !valeur.startsWith("/") || valeur.startsWith("//") || valeur.includes("\\")) {
    return "/compte";
  }
  return valeur;
}
