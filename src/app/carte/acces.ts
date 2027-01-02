import { cookies } from "next/headers";

export function nomCookie(adresse: string) {
  return `carte_${adresse.toLowerCase().replace(/[^a-z0-9-]/g, "")}`;
}

/** Identifiant et mot de passe gardés sur le téléphone de l'équipe, ou null. */
export async function lireAcces(adresse: string): Promise<{ identifiant: string; mot_de_passe: string } | null> {
  const brut = (await cookies()).get(nomCookie(adresse))?.value;
  if (!brut) return null;
  try {
    const { identifiant, mot_de_passe } = JSON.parse(brut);
    return typeof identifiant === "string" && typeof mot_de_passe === "string" ? { identifiant, mot_de_passe } : null;
  } catch {
    return null;
  }
}
