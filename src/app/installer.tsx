"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

type EvenementInstallation = Event & { prompt: () => Promise<void> };

const sAbonner = () => () => {};

/** Explique comment ajouter l'appli à l'écran d'accueil ; ne s'affiche pas si elle est déjà installée. */
export function AideInstallation() {
  const [evenement, setEvenement] = useState<EvenementInstallation | null>(null);
  const plateforme = useSyncExternalStore(
    sAbonner,
    () => {
      if (window.matchMedia("(display-mode: standalone)").matches) return "installee";
      return /iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios" : "autre";
    },
    () => "serveur",
  );

  useEffect(() => {
    const capter = (e: Event) => {
      e.preventDefault();
      setEvenement(e as EvenementInstallation);
    };
    window.addEventListener("beforeinstallprompt", capter);
    return () => window.removeEventListener("beforeinstallprompt", capter);
  }, []);

  if (plateforme === "installee" || plateforme === "serveur") return null;

  if (evenement) {
    return (
      <button type="button" onClick={() => evenement.prompt()}
        className="w-fit rounded border border-green-800 px-4 py-2 font-medium text-green-800">
        Installer l&apos;appli sur cet appareil
      </button>
    );
  }
  if (plateforme === "ios") {
    return (
      <p className="text-sm text-neutral-600">
        Sur iPhone : touchez le bouton Partager de Safari, puis « Sur l&apos;écran d&apos;accueil » pour installer l&apos;appli.
      </p>
    );
  }
  return (
    <p className="text-sm text-neutral-600">
      Sur Android : menu ⋮ de Chrome, puis « Installer l&apos;application » ou « Ajouter à l&apos;écran d&apos;accueil ».
    </p>
  );
}
