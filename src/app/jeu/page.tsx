import type { Metadata } from "next";
import Image from "next/image";
import { NOM_APPLI } from "@/lib/nom-appli";
import { Cadre, Titre } from "@/app/composants/cadre";
import { Jeu } from "./jeu";

export const metadata: Metadata = {
  title: `Green Legacy · ${NOM_APPLI}`,
  description: "Le jeu qui sensibilise au ramassage des déchets sur le parcours.",
};

/** Ouverte à tous, sans compte. Mise à jour du jeu : docs/green-legacy.md. */
export default function PageJeu() {
  return (
    <Cadre>
      <Titre detail="Ramassez les déchets sur les 18 trous du parcours de Yaoundé">Green Legacy</Titre>
      <Jeu />
      <section className="carte flex flex-wrap items-center gap-x-8 gap-y-4">
        <Image src="/clubs/yaounde-logo.png" alt="Golf & Country Club de Yaoundé" width={110} height={98} />
        <div className="min-w-60 flex-1">
          <h2 className="text-lg">Un parcours propre, c&apos;est l&apos;affaire de tous</h2>
          <p className="text-encre-2">
            Broadband Energy soutient l&apos;initiative du Golf &amp; Country Club de Yaoundé avec ce jeu, pour sensibiliser les
            membres et le personnel au ramassage des déchets.
          </p>
        </div>
        <Image src="/jeux/green-legacy/logo-broadband-energy.png" alt="Broadband Energy & Infrastructure" width={190} height={34} className="h-auto" />
      </section>
      <section className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-[.875rem] bg-[#026e5e] px-5 py-3 text-white">
        <p className="min-w-60 flex-1">
          <strong>Les poubelles sont offertes par Blasian International Freight Forwarding Co.</strong>, le premier à rejoindre
          Broadband dans cette initiative en proposant de les sponsoriser.
        </p>
        <Image src="/jeux/green-legacy/logo-blasian-international.png" alt="Blasian International Freight Forwarding Co." width={190} height={84} />
      </section>
    </Cadre>
  );
}
