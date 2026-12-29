# Paiement Orange Money dans l'appli

Décidé par Ol le 29 déc. 2026, par le prestataire Paynote (société Y-Note, Cameroun). Pas encore en service.

## Prêt
`supabase/migrations/0014_paiement_en_ligne.sql`, essayé par `supabase/tests/parcours-paiement.sql` :
demande de paiement du membre, confirmation par le serveur seul, écriture automatique sur la fiche, protection contre les doublons.
Fermé pour chaque club (`paiement_en_ligne.actif = false`).

## Reste à écrire, une fois la version de l'API confirmée
1. L'appel qui lance le paiement, côté serveur.
2. L'adresse qui reçoit le résultat. Elle ne croit pas la notification sur parole : elle redemande le statut à Paynote, puis appelle `terminer_demande_paiement`.
3. Le bouton « Payer avec Orange Money ». Sa forme dépend de l'API : page de paiement Orange, ou numéro saisi dans l'appli et validation sur le téléphone.
4. Le green fee du visiteur, dans une migration qui suit celle de la réservation des visiteurs (0015, colonnes `green_fee_du` et `green_fee_paye` de `reservations_depart`) :
   - une demande ne vise que la réservation du joueur connecté ; l'invité sans compte règle à l'accueil ;
   - quand un compte est relié à une fiche existante (`rattacher_demande_adhesion`), ses `demandes_paiement` suivent la fiche, sinon la suppression de l'ancienne échoue ;
   - un visiteur devenu membre ne doit plus rien : un paiement reçu ensuite passe « à vérifier ».
5. Aide, guide de l'administrateur et textes « à régler à l'accueil », le jour de l'ouverture seulement.

## Ce que dit la documentation publique (lue le 29 déc. 2026, à confirmer)
- Page de paiement Orange ([guide](https://www.y-note.cm/comment-deployer-lapi-orange-money/)) : jeton, puis création d'un lien vers lequel on envoie le client ; résultat envoyé à une adresse de notification, avec un jeton à comparer. Un environnement d'essai est cité.
- API « locale / USSD » et API « mutualisée » : guides existants, non lus (site protégé contre la lecture automatique ou en erreur).
- [FAQ](https://www.y-note.cm/faq-paynote-api/) : pièces demandées au marchand : RIB ou attestation bancaire, CNI du représentant, registre de commerce, carte du contribuable ou patente, plan de localisation.
- [Conditions publiées en 2023](https://www.y-note.cm/wp-content/uploads/2023/12/conditions-particulieres-du-service-Orange-Money-de-paynote-comme-moyen-de-paiement-1.pdf) : accès 40 000 FCFA, commission de service 1 % HT, à la charge du club, sans surcoût pour le client. Une version plus récente existe : montants à confirmer.

## À obtenir de Paynote
1. Un compte marchand au nom du club, relié à son compte bancaire ou Orange Money.
2. La version de l'API à utiliser et sa documentation à jour.
3. Un accès d'essai.
4. Le format des notifications, le moyen de les authentifier, et l'appel qui redonne le statut d'une transaction.
5. Le plafond par paiement : une cotisation annuelle peut atteindre 1 050 000 FCFA.
6. Les frais à jour, les délais de versement, et la façon de rembourser un client.
7. Si les adresses IP doivent être déclarées, et si c'est obligatoire pour cette API.

## Adresses IP
Vercel n'a pas d'adresse sortante fixe sur l'offre gratuite. L'option [Static IPs](https://vercel.com/docs/networking/static-ips) demande l'offre Pro et coûte 100 $ par mois et par projet.
Si Paynote exige une adresse fixe, un petit serveur relais à adresse fixe ferait le même travail ; à chiffrer à ce moment-là.

## Clés
Uniquement dans les variables d'environnement du serveur (Vercel), saisies par Ol. Jamais dans le dépôt, un message ou le navigateur.
Le serveur aura aussi besoin de la clé secrète Supabase, côté serveur seulement, pour confirmer les paiements.
