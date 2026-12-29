// Feuille de départs : créneaux, dates et délais, en fonctions pures (testées).
// Les réglages viennent de la table clubs ; rien n'est fixé ici.

export type ReglagesDeparts = {
  heure_premier_depart: string; // « 07:00 » ou « 07:00:00 »
  heure_dernier_depart: string;
  intervalle_departs_min: number;
  joueurs_max_par_depart: number;
  reservation_jours_avance: number;
  annulation_minutes_avant: number;
  departs_trou_10: boolean;
  /** Heure limite des départs 18 trous ; vide = même heure que le dernier départ. */
  heure_dernier_depart_18: string | null;
};

function minutes(heure: string): number {
  const [h, m] = heure.split(":").map(Number);
  return h * 60 + m;
}

function enHeure(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Heures des départs de la journée, du premier au dernier, au pas de l'intervalle (« HH:MM »). */
export function genererCreneaux(r: Pick<ReglagesDeparts, "heure_premier_depart" | "heure_dernier_depart" | "intervalle_departs_min">): string[] {
  const debut = minutes(r.heure_premier_depart);
  const fin = minutes(r.heure_dernier_depart);
  if (!(r.intervalle_departs_min > 0) || fin < debut) return [];
  const creneaux: string[] = [];
  for (let t = debut; t <= fin; t += r.intervalle_departs_min) creneaux.push(enHeure(t));
  return creneaux;
}

/** « 07:00:00 » → « 07:00 ». */
export function heureCourte(heure: string): string {
  return heure.slice(0, 5);
}

/** Date du jour à Douala, au format AAAA-MM-JJ. */
export function aujourdhui(maintenant = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Douala" }).format(maintenant);
}

/** Heure courante à Douala, « HH:MM ». */
export function heureActuelle(maintenant = new Date()): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "Africa/Douala", hour: "2-digit", minute: "2-digit", hour12: false })
    .format(maintenant);
}

/** Ajoute n jours à une date AAAA-MM-JJ. */
export function ajouterJours(jour: string, n: number): string {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Jours ouverts à la réservation : aujourd'hui et les n suivants. */
export function joursReservables(jourCourant: string, joursAvance: number): string[] {
  return Array.from({ length: joursAvance + 1 }, (_, i) => ajouterJours(jourCourant, i));
}

/** Date lue dans l'adresse (AAAA-MM-JJ valide), sinon la valeur par défaut. */
export function lireJour(valeur: unknown, parDefaut: string): string {
  if (typeof valeur !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return parDefaut;
  const d = new Date(`${valeur}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valeur ? parDefaut : valeur;
}

/**
 * Le joueur peut-il encore annuler lui-même ? Jusqu'à N minutes avant l'heure du départ (même règle que la base).
 * Jours et heures sont ceux de Douala.
 */
export function peutAnnulerSoiMeme(
  jour: string, heure: string, jourCourant: string, heureCourante: string, annulationMinutesAvant: number,
): boolean {
  const depart = Date.parse(`${jour}T${heureCourte(heure)}:00Z`);
  const maintenant = Date.parse(`${jourCourant}T${heureCourte(heureCourante)}:00Z`);
  return depart - maintenant >= annulationMinutesAvant * 60_000;
}

/** « 1 h », « 30 min », « 1 h 30 », « 24 h » : délai d'annulation lisible. */
export function libelleDelai(minutesAvant: number): string {
  const h = Math.floor(minutesAvant / 60);
  const m = minutesAvant % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
}

/** Trous de départ ouverts dans le club. */
export function trousDepart(departsTrou10: boolean): (1 | 10)[] {
  return departsTrou10 ? [1, 10] : [1];
}

/** « mardi 23 décembre » */
export function libelleJour(jour: string): string {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${jour}T12:00:00Z`));
}

/** Dernière heure à laquelle on peut partir pour 18 trous (« HH:MM »), même règle que la base. */
export function limite18Trous(r: Pick<ReglagesDeparts, "heure_dernier_depart" | "heure_dernier_depart_18">): string {
  return heureCourte(r.heure_dernier_depart_18 ?? r.heure_dernier_depart);
}

/** Nombres de trous proposés pour un départ à cette heure : 18 et 9, ou 9 seulement passé la limite. */
export function parcoursPossibles(heure: string, limite18: string): (9 | 18)[] {
  return heureCourte(heure) <= limite18 ? [18, 9] : [9];
}

export type LigneFeuille = {
  reservation_id: string; heure: string; trou_depart: number; nb_trous: number; joueur_id: string | null; nom: string;
  statut: "reservee" | "arrivee" | "absente" | "annulee"; invite: boolean; reserve_par_moi: boolean; est_moi: boolean;
  /** Compte sans adhésion au club. */
  visiteur: boolean;
  /** Somme due en FCFA ; null si rien n'est dû, ou si la personne connectée n'a pas à le voir. */
  green_fee_du: number | null; green_fee_paye: boolean;
};

/** Green fees encore à encaisser sur la feuille ; un joueur absent n'est pas compté. */
export function greenFeesARegler(lignes: Pick<LigneFeuille, "statut" | "green_fee_du" | "green_fee_paye">[]): number {
  return lignes.reduce((s, l) => s + (l.green_fee_paye || l.statut === "absente" ? 0 : l.green_fee_du ?? 0), 0);
}

/** Regroupe les réservations par créneau, en gardant tous les créneaux de la journée. */
export function grouperParCreneau(creneaux: string[], lignes: LigneFeuille[]): Map<string, LigneFeuille[]> {
  const groupes = new Map(creneaux.map((c) => [c, [] as LigneFeuille[]]));
  for (const l of lignes) {
    const cle = heureCourte(l.heure);
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle)!.push(l);
  }
  return new Map([...groupes.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export type Blocage = { heure_debut: string; heure_fin: string; motif: string };

/** Motif du blocage qui couvre ce créneau, s'il y en a un. */
export function motifBlocage(creneau: string, blocages: Blocage[]): string | null {
  const b = blocages.find((x) => heureCourte(x.heure_debut) <= creneau && creneau <= heureCourte(x.heure_fin));
  return b ? b.motif : null;
}
