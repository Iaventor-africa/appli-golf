// Règles d'accès aux espaces du personnel, en fonctions pures (testées).
// La base reste la vraie barrière : ces règles ne servent qu'à orienter l'affichage
// et les redirections, les politiques RLS refusent de toute façon les lignes d'un autre club.

export type RolePersonnel = "accueil" | "starter" | "sportif" | "comite" | "admin";

export type RoleDansClub = { club_id: string; role: RolePersonnel };

export const LIBELLES_ROLES: Record<RolePersonnel, string> = {
  accueil: "Accueil",
  starter: "Starter (départs)",
  sportif: "Secrétariat sportif",
  comite: "Comité",
  admin: "Administrateur du club",
};

/** Ce que chaque rôle permet, pour aider l'administrateur à choisir. */
export const DESCRIPTIONS_ROLES: Record<RolePersonnel, string> = {
  accueil: "membres, cotisations, paiements et feuille de départs",
  starter: "feuille de départs seulement, et consulte les membres",
  sportif: "compétitions, tirage et validation des cartes",
  comite: "consulte tout, cotisations comprises, sans modifier",
  admin: "tout, y compris les réglages, les tarifs et les rôles",
};

/** Un rôle reçu d'un formulaire, ou null s'il n'existe pas. */
export function lireRole(valeur: unknown): RolePersonnel | null {
  return typeof valeur === "string" && Object.hasOwn(LIBELLES_ROLES, valeur) ? (valeur as RolePersonnel) : null;
}

/** Vrai si la personne a au moins un des rôles admis dans ce club (n'importe quel rôle si la liste est vide). */
export function aRoleDansClub(roles: RoleDansClub[], clubId: string, admis: RolePersonnel[] = []): boolean {
  return roles.some((r) => r.club_id === clubId && (admis.length === 0 || admis.includes(r.role)));
}

/** Les rôles d'une personne dans un club, dans l'ordre d'affichage. */
export function rolesDansClub(roles: RoleDansClub[], clubId: string): RolePersonnel[] {
  const ordre: RolePersonnel[] = ["admin", "comite", "sportif", "accueil", "starter"];
  const presents = new Set(roles.filter((r) => r.club_id === clubId).map((r) => r.role));
  return ordre.filter((r) => presents.has(r));
}

/** Chemin de retour accepté après connexion : uniquement un chemin interne, jamais une autre adresse. */
export function cheminDeRetour(valeur: unknown): string {
  // Les navigateurs ignorent tabulations et retours à la ligne : « /<tab>/exemple.com » mènerait à un autre site.
  if (typeof valeur !== "string" || !valeur.startsWith("/") || valeur.startsWith("//") || /[\\\u0000-\u001f]/.test(valeur)) {
    return "/compte";
  }
  return valeur;
}

/** Cookie qui garde la page demandée pendant que la personne active son compte par e-mail. */
export const COOKIE_RETOUR = "retour_inscription";

/** Domaine des comptes créés avec un simple identifiant (ex. « accueilyde ») au lieu d'un e-mail. */
export const DOMAINE_IDENTIFIANTS = "appligolf.test";

/** Ce que la personne tape dans « E-mail ou identifiant », traduit en adresse de connexion. */
export function adresseDeConnexion(saisie: string): string {
  const valeur = saisie.trim().toLowerCase();
  return valeur.includes("@") ? valeur : `${valeur}@${DOMAINE_IDENTIFIANTS}`;
}

/** Libellé affiché pour un compte : l'identifiant seul pour les comptes sans e-mail. */
export function libelleCompte(email: string | null): string | null {
  if (!email) return null;
  const suffixe = `@${DOMAINE_IDENTIFIANTS}`;
  return email.endsWith(suffixe) ? email.slice(0, -suffixe.length) : email;
}

export type LigneEquipe = { joueur_id: string; prenom: string; nom: string; compte: string | null; role: RolePersonnel };

/** Une entrée par personne, avec tous ses rôles dans le club, dans l'ordre reçu. */
export function grouperEquipe(lignes: LigneEquipe[]): (Omit<LigneEquipe, "role"> & { roles: RolePersonnel[] })[] {
  const parPersonne = new Map<string, Omit<LigneEquipe, "role"> & { roles: RolePersonnel[] }>();
  for (const { role, ...personne } of lignes) {
    const connue = parPersonne.get(personne.joueur_id);
    if (connue) connue.roles.push(role);
    else parPersonne.set(personne.joueur_id, { ...personne, roles: [role] });
  }
  return [...parPersonne.values()];
}
