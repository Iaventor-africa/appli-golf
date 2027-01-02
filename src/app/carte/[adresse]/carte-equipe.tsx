"use client";

import { useEffect, useRef, useState } from "react";
import { noterTrou } from "../actions";

type Etat = "attente" | "ok" | "echec";

/**
 * Carte de l'équipe sur téléphone : tous les trous sur un écran, − et +. Chaque score part tout seul ;
 * un envoi manqué (réseau du parcours) reste affiché et se renvoie.
 */
export function CarteEquipe({ adresse, nom, validee, joueurs, trous, initiaux }: {
  adresse: string; nom: string; validee: boolean; joueurs: string[]; trous: { numero: number; par: number }[]; initiaux: Record<string, number>;
}) {
  const [scores, setScores] = useState<Record<string, number>>(initiaux);
  const [etats, setEtats] = useState<Record<string, Etat>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const minuteurs = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const derniers = useRef<Record<string, number>>({ ...initiaux });

  const manquants = Object.values(etats).some((e) => e !== "ok");
  // Prévient avant de quitter la page avec un score qui n'est pas parti.
  useEffect(() => {
    if (!manquants) return;
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", retenir);
    return () => window.removeEventListener("beforeunload", retenir);
  }, [manquants]);

  const envoyer = async (trou: number) => {
    const coups = derniers.current[trou];
    let refus: string | undefined;
    try {
      refus = (await noterTrou(adresse, trou, coups)).erreur;
    } catch {
      refus = "Pas de réseau : le score n'est pas encore enregistré.";
    }
    if (derniers.current[trou] !== coups) return; // changé entre-temps : l'envoi suivant décide
    setErreur(refus ?? null);
    setEtats((e) => ({ ...e, [trou]: refus ? "echec" : "ok" }));
  };

  const changer = (trou: number, par: number, delta: number) => {
    const actuel = derniers.current[trou];
    const nouveau = actuel === undefined ? par : Math.min(20, Math.max(1, actuel + delta));
    if (nouveau === actuel) return;
    derniers.current[trou] = nouveau;
    setScores((s) => ({ ...s, [trou]: nouveau }));
    setEtats((e) => ({ ...e, [trou]: "attente" }));
    clearTimeout(minuteurs.current[trou]);
    minuteurs.current[trou] = setTimeout(() => envoyer(trou), 600);
  };

  const joues = trous.filter((t) => scores[t.numero] !== undefined);
  const total = joues.reduce((s, t) => s + scores[t.numero], 0);
  const par = trous.reduce((s, t) => s + t.par, 0);
  const echecs = trous.filter((t) => etats[t.numero] === "echec");

  return (
    <section className="carte flex flex-col gap-4">
      <h2 className="text-2xl text-marque">{nom}</h2>
      {joueurs.length ? <p className="text-lg font-semibold">{joueurs.join(" et ")}</p> : null}
      {validee ? <p className="message message-ok">Votre carte est validée. Elle ne se modifie plus.</p>
        : <p className="text-encre-2">Notez les coups de l&apos;équipe avec − et +. Le premier appui met le par. Chaque score s&apos;enregistre tout seul.</p>}
      <ul className="flex flex-col divide-y divide-trait">
        {trous.map((t) => {
          const v = scores[t.numero];
          const etat = etats[t.numero];
          return (
            <li key={t.numero} className="flex items-center gap-2 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold">Trou {t.numero}</p>
                <p className="text-sm text-encre-2">Par {t.par}</p>
                <p role="status" className={`text-sm font-semibold ${etat === "echec" ? "text-refus" : etat === "attente" ? "text-encre-2" : "text-ok"}`}>
                  {etat === "echec" ? "Non enregistré" : etat === "attente" ? "Envoi…" : v !== undefined ? "Enregistré" : ""}
                </p>
              </div>
              <button type="button" disabled={validee || (v !== undefined && v <= 1)} onClick={() => changer(t.numero, t.par, -1)}
                className="bouton bouton-clair size-12 p-0 text-2xl" aria-label={`Un coup de moins au trou ${t.numero}`}>−</button>
              <span className={`w-11 text-center text-3xl font-bold tabular-nums ${v === undefined ? "text-trait" : ""}`} aria-label={v === undefined ? "Pas de score" : `${v} coups`}>{v ?? "–"}</span>
              <button type="button" disabled={validee || (v ?? 0) >= 20} onClick={() => changer(t.numero, t.par, 1)}
                className="bouton bouton-clair size-12 p-0 text-2xl" aria-label={`Un coup de plus au trou ${t.numero}`}>+</button>
            </li>
          );
        })}
      </ul>
      {erreur ? <p role="alert" className="message message-refus">{erreur}</p> : null}
      {echecs.length ? (
        <button type="button" className="bouton bouton-principal" onClick={() => echecs.forEach((t) => {
          setEtats((e) => ({ ...e, [t.numero]: "attente" }));
          envoyer(t.numero);
        })}>Réessayer</button>
      ) : null}
      <div className="flex items-baseline justify-between border-t border-trait pt-3">
        <p className="font-semibold">Total brut <span className="font-normal text-encre-2">(par {par})</span></p>
        <p className="text-3xl font-bold text-marque tabular-nums">{total || "—"}</p>
      </div>
      <p className="text-sm text-encre-2">{joues.length === trous.length && !manquants ? "Carte complète." : `${joues.length} trou${joues.length > 1 ? "s" : ""} sur ${trous.length}`}</p>
    </section>
  );
}
