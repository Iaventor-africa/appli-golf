"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { creerCompte, seConnecter, type EtatFormulaire, type EtatInscription } from "./actions";

const bouton = "bouton bouton-principal mt-1 w-full";

type Mode = "connexion" | "inscription";

function Retour({ etat }: { etat: EtatFormulaire }) {
  if (etat.erreur) return <p role="alert" className="message message-refus">{etat.erreur}</p>;
  if (etat.message) return <p role="status" className="message message-ok">{etat.message}</p>;
  return null;
}

/** Avec « action » seul, React vide les champs après l'envoi : ici la saisie reste en place si l'envoi est refusé. */
function envoyerSansVider(action: (donnees: FormData) => void) {
  return (evenement: FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    const donnees = new FormData(evenement.currentTarget);
    startTransition(() => action(donnees));
  };
}

/** Écran qui remplace le formulaire une fois l'e-mail d'activation parti. */
function VoirSesEmails({ email, attente, seConnecter, corriger }: {
  email: string; attente?: number; seConnecter: () => void; corriger: () => void;
}) {
  const titre = useRef<HTMLHeadingElement>(null);
  // Le bouton touché était en bas de page : on ramène au début du nouvel écran.
  useEffect(() => {
    titre.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <h2 ref={titre} tabIndex={-1} className="text-xl text-marque outline-none">Regardez vos e-mails</h2>
      <p className="message message-ok">
        {attente === undefined ? "Nous avons envoyé un lien à " : "Un lien vient déjà de partir à "}
        <strong className="break-all">{email}</strong>. Touchez-le pour activer votre compte.
      </p>
      {attente === undefined ? null : (
        <p>Votre première demande a marché : le mot de passe est celui que vous avez choisi cette fois-là.</p>
      )}
      <p className="text-sm text-encre-2">
        Rien reçu après une minute ? Regardez dans les courriers indésirables. Si vous aviez déjà un compte
        avec cette adresse, connectez-vous ou touchez « Mot de passe oublié ? ».
      </p>
      <button type="button" onClick={seConnecter} className={bouton}>Mon compte est activé, me connecter</button>
      <button type="button" onClick={corriger} className="lien self-center">Corriger l&apos;adresse ou renvoyer l&apos;e-mail</button>
    </div>
  );
}

export function Formulaires({ retour, modeInitial }: { retour: string; modeInitial: Mode }) {
  const [mode, setMode] = useState<Mode>(modeInitial);
  const [etatConnexion, actionConnexion, connexionEnCours] = useActionState(seConnecter, {});
  const [etatInscription, actionInscription, inscriptionEnCours] = useActionState(creerCompte, {});
  const [etatCorrige, setEtatCorrige] = useState<EtatInscription | null>(null);
  const envoyeA = mode === "connexion" || etatInscription === etatCorrige ? undefined : etatInscription.envoyeA;

  return (
    <div className="flex flex-col gap-6">
      <div hidden={Boolean(envoyeA)} className="grid grid-cols-2 gap-1 rounded-xl bg-marque-pale p-1" role="tablist">
        {([["connexion", "Se connecter"], ["inscription", "Créer un compte"]] as const).map(([valeur, libelle]) => (
          <button key={valeur} type="button" role="tab" aria-selected={mode === valeur} onClick={() => setMode(valeur)}
            className={`min-h-11 rounded-lg px-2 font-semibold ${mode === valeur ? "bg-white text-marque shadow-sm" : "text-encre-2"}`}>
            {libelle}
          </button>
        ))}
      </div>

      {mode === "connexion" ? (
        <form action={actionConnexion} onSubmit={envoyerSansVider(actionConnexion)} className="flex flex-col gap-4">
          <input type="hidden" name="retour" value={retour} />
          <label className="etiquette">E-mail ou identifiant
            <input name="email" type="text" autoComplete="username" autoCapitalize="none" required className="champ" />
          </label>
          <label className="etiquette">Mot de passe
            <input name="mot_de_passe" type="password" autoComplete="current-password" required className="champ" />
          </label>
          <Retour etat={etatConnexion} />
          <button type="submit" disabled={connexionEnCours} className={bouton}>
            {connexionEnCours ? "Connexion…" : "Se connecter"}
          </button>
          <Link href="/mot-de-passe-oublie" className="lien self-center">Mot de passe oublié ?</Link>
        </form>
      ) : (
        <>
        {envoyeA ? (
          <VoirSesEmails email={envoyeA} attente={etatInscription.attente}
            seConnecter={() => { setEtatCorrige(etatInscription); setMode("connexion"); }}
            corriger={() => setEtatCorrige(etatInscription)} />
        ) : null}
        <form action={actionInscription} onSubmit={envoyerSansVider(actionInscription)} hidden={Boolean(envoyeA)} className="flex flex-col gap-4">
          <p className="text-sm text-encre-2">Membre ou visiteur, le compte est le même. Un visiteur peut réserver aussitôt et règle son green fee à l&apos;accueil.</p>
          <div className="flex gap-3">
            <label className="etiquette min-w-0 flex-1">Prénom
              <input name="prenom" autoComplete="given-name" required className="champ" />
            </label>
            <label className="etiquette min-w-0 flex-1">Nom
              <input name="nom" autoComplete="family-name" required className="champ" />
            </label>
          </div>
          <label className="etiquette">Téléphone (facultatif)
            <input name="telephone" type="tel" autoComplete="tel" placeholder="+237 6…" className="champ" />
          </label>
          <label className="etiquette">E-mail
            <input name="email" type="email" autoComplete="email" required className="champ" />
          </label>
          <label className="etiquette">Mot de passe (8 caractères minimum)
            <input name="mot_de_passe" type="password" autoComplete="new-password" minLength={8} required className="champ" />
          </label>
          <Retour etat={etatInscription} />
          <button type="submit" disabled={inscriptionEnCours} className={bouton}>
            {inscriptionEnCours ? "Création…" : "Créer mon compte"}
          </button>
        </form>
        </>
      )}
    </div>
  );
}
