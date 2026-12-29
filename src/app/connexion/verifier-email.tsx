"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { DELAI_RENVOI_S } from "@/lib/inscription";
import { renvoyerConfirmation, type EtatFormulaire } from "./actions";

/** Après l'inscription : quelle boîte ouvrir, et quoi faire si rien n'arrive. */
export function VerifierEmail({ email, corriger, seConnecter }: { email: string; corriger: () => void; seConnecter: () => void }) {
  const [attente, setAttente] = useState(DELAI_RENVOI_S);
  const titre = useRef<HTMLHeadingElement>(null);
  const [etat, action, enCours] = useActionState(async (precedent: EtatFormulaire, formData: FormData) => {
    const resultat = await renvoyerConfirmation(precedent, formData);
    if (!resultat.erreur) setAttente(DELAI_RENVOI_S);
    return resultat;
  }, {});

  // Le formulaire vient de disparaître : les lecteurs d'écran reprennent au titre.
  useEffect(() => titre.current?.focus(), []);
  useEffect(() => {
    if (attente <= 0) return;
    const minuterie = setTimeout(() => setAttente((s) => s - 1), 1000);
    return () => clearTimeout(minuterie);
  }, [attente]);

  return (
    <div className="flex flex-col gap-4">
      <h2 ref={titre} tabIndex={-1} className="text-xl outline-none">Vérifiez vos e-mails</h2>
      <p>
        Pour activer votre compte, ouvrez le lien envoyé à <strong className="break-all">{email}</strong>.
        Regardez aussi dans les courriers indésirables.
      </p>
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="email" value={email} />
        {etat.erreur ? <p role="alert" className="message message-refus">{etat.erreur}</p> : null}
        {etat.message ? <p role="status" className="message message-ok">{etat.message}</p> : null}
        <button type="submit" disabled={enCours || attente > 0} className="bouton bouton-principal w-full">
          {enCours ? "Envoi…" : attente > 0 ? `Renvoyer le lien dans ${attente} s` : "Renvoyer le lien"}
        </button>
      </form>
      <button type="button" onClick={corriger} className="bouton bouton-clair w-full">Corriger mon adresse</button>
      <p className="border-t border-trait pt-4 text-sm text-encre-2">
        Vous aviez déjà un compte avec cette adresse ? Aucun lien ne partira :{" "}
        <button type="button" onClick={seConnecter} className="lien">connectez-vous</button> ou{" "}
        <Link href="/mot-de-passe-oublie" className="lien">choisissez un nouveau mot de passe</Link>.
      </p>
    </div>
  );
}
