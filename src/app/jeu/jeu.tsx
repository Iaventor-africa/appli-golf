"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const DOSSIER = "/jeux/green-legacy";

/** Le jeu ne se charge qu'au toucher de « Jouer », pour épargner le forfait des joueurs. */
export function Jeu() {
  const [lance, setLance] = useState(false);
  const cadre = useRef<HTMLIFrameElement>(null);
  useEffect(() => { if (lance) cadre.current?.focus(); }, [lance]);

  return (
    <div className="flex flex-col items-start gap-3">
      {lance ? (
        // Plein écran sur téléphone : la barre du bas de l'appli cacherait les commandes du jeu.
        <div className="fixed inset-0 z-50 flex w-full flex-col bg-[#1d6b38] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:static md:z-auto md:rounded-2xl md:p-0">
          <button type="button" onClick={() => setLance(false)} className="m-2 min-h-11 self-end rounded-lg px-4 font-semibold text-white underline underline-offset-3">
            Fermer le jeu
          </button>
          <iframe ref={cadre} src={`${DOSSIER}/jeu.html`} title="Green Legacy" allow="autoplay; fullscreen; gamepad"
            className="w-full flex-1 md:h-[min(760px,calc(100svh-11rem))] md:min-h-[32rem] md:flex-none md:rounded-2xl" />
        </div>
      ) : (
        <div className="relative w-full overflow-hidden rounded-2xl">
          <Image src={`${DOSSIER}/couverture.png`} alt="" width={1280} height={800} priority className="h-auto w-full" />
          <div className="absolute inset-0 grid place-items-center">
            <button type="button" onClick={() => setLance(true)} className="bouton bouton-or px-8 text-lg shadow-lg">Jouer</button>
          </div>
        </div>
      )}
      <a href={`${DOSSIER}/jeu.html`} target="_blank" rel="noopener" className="lien py-2">Ouvrir en plein écran</a>
    </div>
  );
}
