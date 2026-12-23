// Mise en forme de la liste des membres, en fonctions pures (testées).

export type LigneMembre = {
  joueur_id: string;
  categorie: "membre" | "junior" | "corporate" | "invite";
  statut: "actif" | "suspendu";
  index_courant: number | null;
  prenom: string;
  nom: string;
  telephone: string | null;
  a_un_compte: boolean;
};

export const LIBELLES_CATEGORIES: Record<LigneMembre["categorie"], string> = {
  membre: "Membre",
  junior: "Junior",
  corporate: "Corporate",
  invite: "Invité",
};

/** Tri alphabétique par nom puis prénom, sans tenir compte des accents ni de la casse. */
export function trierMembres(membres: LigneMembre[]): LigneMembre[] {
  const cle = (m: LigneMembre) => `${m.nom} ${m.prenom}`;
  return [...membres].sort((a, b) => cle(a).localeCompare(cle(b), "fr", { sensitivity: "base" }));
}

/** Filtre par texte libre (nom, prénom, téléphone), insensible aux accents et à la casse. */
export function filtrerMembres(membres: LigneMembre[], recherche: string): LigneMembre[] {
  const normaliser = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = normaliser(recherche.trim());
  if (!q) return membres;
  return membres.filter((m) => normaliser(`${m.prenom} ${m.nom} ${m.telephone ?? ""}`).includes(q));
}

/** Index affiché : une décimale à la française, ou un tiret s'il n'y en a pas. */
export function afficherIndex(index: number | null): string {
  return index == null ? "—" : index.toFixed(1).replace(".", ",");
}
