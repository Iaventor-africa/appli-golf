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

export const TONS_ETATS = { payee: "ok", partielle: "alerte", impayee: "refus" } as const;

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

/** Première saison gérée dans l'appli (Ol, 29 déc. 2026) : rien d'antérieur n'est proposé ni affiché. */
export const PREMIERE_SAISON = 2027;

/** Saison par défaut : l'année civile en cours, à l'heure de Douala, et jamais avant la première saison. */
export function saisonCourante(maintenant = new Date()): number {
  const annee = Number(new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Douala", year: "numeric" }).format(maintenant));
  return Math.max(annee, PREMIERE_SAISON);
}

/** Saison demandée dans l'adresse, si elle est plausible ; sinon la saison courante. */
export function lireSaison(valeur: unknown, maintenant = new Date()): number {
  const n = typeof valeur === "string" ? Number(valeur) : NaN;
  return Number.isInteger(n) && n >= PREMIERE_SAISON && n <= 2100 ? n : saisonCourante(maintenant);
}

/** Où en est une cotisation non soldée par rapport à la période de grâce du club. */
export type Echeance = "grace" | "retard";

/**
 * « grace » jusqu'à la date du club incluse, « retard » ensuite ; null si la cotisation est soldée
 * ou si le club n'a pas de date pour cette saison. Dates au format AAAA-MM-JJ, heure de Douala.
 */
export function echeanceCotisation(saison: number, reste: number, finGrace: string | null | undefined, jour: string): Echeance | null {
  if (reste <= 0 || !finGrace || Number(finGrace.slice(0, 4)) !== saison) return null;
  return jour <= finGrace ? "grace" : "retard";
}

/** Libellé et couleur de l'état affiché : pendant la grâce, rien n'est en rouge ; après, « En retard ». */
export function etatAffiche(etat: EtatCotisation, echeance: Echeance | null): { libelle: string; ton: "ok" | "alerte" | "refus" | "neutre" } {
  if (echeance === "retard") return { libelle: "En retard", ton: "refus" };
  if (echeance === "grace" && etat === "impayee") return { libelle: "À régler", ton: "neutre" };
  return { libelle: LIBELLES_ETATS[etat], ton: TONS_ETATS[etat] };
}

/** « 2027-02-28 » → « 28 février 2027 ». */
export function dateEnLettres(jour: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${jour}T12:00:00Z`));
}

export type NatureSomme = "cotisation" | "droit_entree";

export const LIBELLES_NATURES: Record<NatureSomme, string> = {
  cotisation: "Cotisation annuelle",
  droit_entree: "Droit d'entrée",
};

export type AdhesionAPlanifier = {
  joueur_id: string; statut: "actif" | "suspendu"; formule: string | null; titulaire_id: string | null;
};
export type FormuleTarif = { libelle: string; montant: number };

export type Planification = {
  lignes: { joueur_id: string; libelle: string; montant_du: number }[];
  /** Membres actifs sans formule, ou dont la formule n'a pas de tarif cette saison. */
  sansTarif: string[];
  /** Membres couverts par la cotisation de leur titulaire (couple, famille). */
  rattaches: number;
};

/**
 * Cotisations à créer pour une saison : une par membre actif titulaire, au tarif de sa formule.
 * Les membres rattachés à un titulaire n'en reçoivent pas.
 */
export function planifierCotisations(adhesions: AdhesionAPlanifier[], formules: FormuleTarif[]): Planification {
  const prix = new Map(formules.map((f) => [f.libelle, f.montant]));
  const resultat: Planification = { lignes: [], sansTarif: [], rattaches: 0 };
  for (const a of adhesions) {
    if (a.statut !== "actif") continue;
    if (a.titulaire_id) { resultat.rattaches += 1; continue; }
    const montant = a.formule ? prix.get(a.formule) : undefined;
    if (montant === undefined) resultat.sansTarif.push(a.joueur_id);
    else resultat.lignes.push({ joueur_id: a.joueur_id, libelle: a.formule!, montant_du: montant });
  }
  return resultat;
}

/** Pour l'écran du membre : la saison en cours et les suivantes, plus ce qui reste à payer des saisons passées depuis PREMIERE_SAISON. */
export function cotisationsAMontrer<C extends { saison: number; montant_du: number; paiements_cotisation: { montant: number }[] }>(
  cotisations: C[], saison: number,
): C[] {
  return cotisations.filter((c) => c.saison >= PREMIERE_SAISON && (c.saison >= saison
    || calculerSolde(c.montant_du, c.paiements_cotisation.map((p) => p.montant)).reste > 0));
}
