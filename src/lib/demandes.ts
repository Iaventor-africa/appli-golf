// Demandes d'adhésion, en fonctions pures (testées).

export type StatutDemande = "en_attente" | "acceptee" | "refusee" | "retiree";

/** Une ligne de demandes_du_club(). */
export type LigneDemande = {
  id: string; statut: StatutDemande; cree_le: string; message: string | null; motif_refus: string | null;
  traitee_le: string | null; prenom: string; nom: string; telephone: string | null; email: string | null;
  traitee_par_nom: string | null;
};

/** Un membre du club qui n'a pas encore de compte de connexion. */
export type FicheSansCompte = { id: string; prenom: string; nom: string; telephone: string | null };

const normaliser = (t: string) =>
  t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Les 9 derniers chiffres : un numéro camerounais, avec ou sans +237. */
const numero = (t: string | null) => {
  const chiffres = (t ?? "").replace(/\D/g, "");
  return chiffres.length >= 9 ? chiffres.slice(-9) : null;
};

/**
 * Les fiches du club qui sont sans doute celles du demandeur : mêmes nom et prénom
 * (accents, casse et ordre ignorés) ou même téléphone.
 */
export function fichesProbables<T extends FicheSansCompte>(
  demande: Pick<LigneDemande, "prenom" | "nom" | "telephone">, fiches: T[],
): T[] {
  const cle = (p: { prenom: string; nom: string }) => normaliser(`${p.prenom} ${p.nom}`).split(" ").sort().join(" ");
  const tel = numero(demande.telephone);
  return fiches.filter((f) => cle(f) === cle(demande) || (tel !== null && numero(f.telephone) === tel));
}

/** La demande à montrer au joueur pour un club : la plus récente, sauf s'il l'a retirée ou si elle est acceptée. */
export function demandeAMontrer<T extends { club_id: string; statut: StatutDemande; cree_le: string }>(
  demandes: T[], clubId: string,
): T | null {
  const [derniere] = demandes.filter((d) => d.club_id === clubId).sort((a, b) => b.cree_le.localeCompare(a.cree_le));
  return derniere && (derniere.statut === "en_attente" || derniere.statut === "refusee") ? derniere : null;
}

/** Date courte à l'heure de Douala, ex. « 29 déc. 2026 ». */
export function dateCourte(instant: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Douala" })
    .format(new Date(instant));
}
