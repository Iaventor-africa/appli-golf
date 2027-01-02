import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { identiteClub } from "@/lib/identite-club";
import { libelleJour } from "@/lib/departs";
import { Embleme, Titre } from "@/app/composants/cadre";
import { FormDepart } from "@/app/formulaire-depart";
import { lireAcces } from "../acces";
import { ouvrirCarte, quitterCarte } from "../actions";
import { CarteEquipe } from "./carte-equipe";

export const metadata: Metadata = { title: "Carte de score de l'équipe", robots: { index: false } };

type Infos = { nom: string; jour: string; club: string; plan: string | null; ouvert: boolean };
type Carte = { nom: string; validee: boolean; joueurs?: string[]; trous: { numero: number; par: number }[]; scores: Record<string, number> };

export default function PageCarte({ params }: PageProps<"/carte/[adresse]">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-12">
      <Suspense fallback={<p role="status" className="py-12 text-center text-encre-2">Chargement…</p>}>
        <Contenu params={params} />
      </Suspense>
    </main>
  );
}

async function Contenu({ params }: Pick<PageProps<"/carte/[adresse]">, "params">) {
  const { adresse } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("infos_carte_en_ligne", { p_adresse: adresse });
  if (!data) notFound();
  const infos = data as Infos;
  const acces = infos.ouvert ? await lireAcces(adresse) : null;
  const { data: lue, error } = acces
    ? await supabase.rpc("lire_carte_en_ligne", { p_adresse: adresse, p_identifiant: acces.identifiant, p_mot_de_passe: acces.mot_de_passe })
    : { data: null, error: null };
  // Un accès refusé redemande la connexion ; une panne ne doit pas faire croire que la carte est perdue.
  if (error && !["42501", "22023", "P0002"].includes(error.code)) throw new Error(`Lecture de la carte impossible : ${error.message}`);
  const carte = lue as Carte | null;

  return (
    <div data-identite={identiteClub(infos.club).couleurs} className="flex flex-col gap-6">
      <div className="flex items-center gap-3"><Embleme club={infos.club} taille={48} /><p className="font-semibold">{infos.club}</p></div>
      <Titre detail={libelleJour(infos.jour)}>{infos.nom}</Titre>

      {!infos.ouvert ? (
        <p className="message message-refus">La saisie en ligne est fermée.</p>
      ) : carte ? (
        <>
          <CarteEquipe key={carte.nom} adresse={adresse} nom={carte.nom} validee={carte.validee} joueurs={carte.joueurs ?? []} trous={carte.trous} initiaux={carte.scores} />
          <form action={quitterCarte}>
            <input type="hidden" name="adresse" value={adresse} />
            <button type="submit" className="lien">Changer d&apos;équipe</button>
          </form>
        </>
      ) : (
        <section className="carte flex flex-col gap-4">
          <h2 className="text-xl text-marque">La carte de votre équipe</h2>
          <FormDepart action={ouvrirCarte} libelle="Ouvrir ma carte" pleineLargeur className="flex flex-col gap-4">
            <input type="hidden" name="adresse" value={adresse} />
            <label className="flex flex-col gap-1 font-semibold">Identifiant
              <input name="identifiant" required maxLength={60} placeholder="Équipe1" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} className="champ" />
            </label>
            <label className="flex flex-col gap-1 font-semibold">Mot de passe
              <input name="mot_de_passe" type="password" required maxLength={60} autoComplete="off" className="champ" />
            </label>
          </FormDepart>
        </section>
      )}

      {infos.plan ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Plan du parcours</h2>
          <a href={infos.plan} target="_blank" className="overflow-hidden rounded-xl border border-trait">
            <Image src={infos.plan} alt="Plan du parcours : départ et green de chaque trou. Toucher pour agrandir." width={910} height={1281} sizes="(max-width: 576px) 100vw, 576px" className="h-auto w-full" />
          </a>
          <p className="text-sm text-encre-2">Touchez le plan pour l&apos;agrandir.</p>
        </section>
      ) : null}
    </div>
  );
}
