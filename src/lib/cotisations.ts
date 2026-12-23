// Cotisations : calculs et mises en forme, en fonctions pures (testées).
// Montants en francs CFA entiers. Un paiement annulé reste en base, compensé par une ligne négative.

export type ModePaiement = "especes" | "carte" | "mobile_money" | "virement";

export const LIBELLES_MODES: Record<ModePaiement, string> = {
  especes: "Espèces",
  carte: "Carte bancaire",
  mobile_money: "Mobile Money (à l'accueil)",
  virement: "Virement",
};

export type EtatCotisation = "payee" | "partielle" | "impayee";

export const LIBELLES_ETATS: Record<EtatCotisation, string> = {
  payee: "Payée",
  partielle: "Partiellement payée",
  impayee: "Impayée",
};

export type Solde = { paye: number; reste: number; etat: EtatCotisation };

/** Somme des paiements (annulations comprises), reste à payer et état de la cotisation. */
export function calculerSolde(montantDu: number, montants: number[]): Solde {
  const paye = montants.reduce((total, m) => total + m, 0);
  const reste = Math.max(montantDu - paye, 0);
  const etat: EtatCotisation = paye >= montantDu ? "payee" : paye > 0 ? "partielle" : "impayee";
  return { paye, reste, etat };
}

/** 150000 → « 150 000 FCFA ». */
export function formaterFCFA(montant: number): string {
  const chiffres = Math.abs(Math.trunc(montant)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${montant < 0 ? "−" : ""}${chiffres} FCFA`;
}

/** Lit un montant saisi (« 150 000 », « 150000 », « 150.000 ») ; null si ce n'est pas un entier positif. */
export function lireMontant(saisie: string): number | null {
  const nettoye = saisie.replace(/[\s\u00a0\u202f.]/g, "").replace(/fcfa$/i, "");
  if (!/^\d{1,9}$/.test(nettoye)) return null;
  const montant = Number(nettoye);
  return montant > 0 ? montant : null;
}

/** Saison par défaut : l'année civile en cours, à l'heure de Douala. */
export function saisonCourante(maintenant = new Date()): number {
  return Number(new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Douala", year: "numeric" }).format(maintenant));
}

/** Saison demandée dans l'adresse, si elle est plausible ; sinon la saison courante. */
export function lireSaison(valeur: unknown, maintenant = new Date()): number {
  const n = typeof valeur === "string" ? Number(valeur) : NaN;
  return Number.isInteger(n) && n >= 2020 && n <= 2100 ? n : saisonCourante(maintenant);
}
