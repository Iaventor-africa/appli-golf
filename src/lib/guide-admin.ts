// Guide de l'administrateur : procédures, règles de gestion et versions.
// Même principe que le registre de BENDO : une règle ou une version n'est jamais effacée ;
// si elle change, on ajoute une ligne et l'ancienne passe en « remplacée ».
// Chaque mise en ligne ajoute sa version en tête de VERSIONS. Le dépôt est public : aucun identifiant ici.
import { heureCourte, libelleDelai, type ReglagesDeparts } from "./departs.ts";

export type Procedure = { id: string; titre: string; quand: string; etapes: string[]; attention?: string; page?: { chemin: string; libelle: string } };

/** « chemin » est relatif à l'espace du club (/club/[clubId]/…). */
export const PROCEDURES: Procedure[] = [
  {
    id: "demarrage", titre: "Mettre le club en service", quand: "Une seule fois, avant d'ouvrir l'appli aux membres.",
    etapes: [
      "Dans Réglages, vérifiez les horaires et les règles de réservation.",
      "Saisissez les tarifs de la saison : cotisations, droits d'entrée, puis tarifs de jeu (green fees, practice, caddies).",
      "Saisissez le parcours : par et ordre de difficulté de chaque trou, d'après la carte de score.",
      "Ajoutez les membres, titulaires d'abord, avec leur e-mail et leur formule.",
      "Dans Réglages, partie « Équipe et rôles », donnez son rôle à chaque personne de l'équipe.",
    ],
    page: { chemin: "admin", libelle: "Ouvrir les réglages" },
  },
  {
    id: "journee", titre: "Tenir la feuille de départs", quand: "Chaque jour, par l'accueil ou le starter.",
    etapes: [
      "Ouvrez Départs : la feuille du jour s'affiche.",
      "Ajoutez les joueurs qui se présentent sans réservation, membres ou invités.",
      "Pointez l'arrivée de chaque joueur.",
      "Pour un visiteur ou un invité, encaissez le green fee affiché, puis notez-le reçu (accueil ou administrateur).",
      "Pour un retrait, touchez « Retirer » et donnez le motif.",
      "En fin de journée, marquez les non-arrivés comme absents.",
    ],
    page: { chemin: "departs", libelle: "Ouvrir la feuille de départs" },
  },
  {
    id: "visiteurs", titre: "Recevoir des visiteurs", quand: "Une fois pour régler, puis chaque année pour les tarifs et les jours fériés.",
    etapes: [
      "Dans Réglages, partie « Tarifs de jeu », indiquez pour les green fees lequel s'applique en semaine et lequel le week-end.",
      "Vérifiez la liste des jours fériés à venir et ajoutez ceux qui manquent.",
      "Cochez « Réservation ouverte aux visiteurs » dans les réglages des départs ; décochez pour fermer.",
      "Le jour du départ, l'accueil encaisse le green fee et le note reçu sur la feuille.",
    ],
    attention: "Le montant est fixé au moment de la réservation : un tarif ou un jour férié changé ensuite ne modifie pas les départs déjà pris.",
    page: { chemin: "admin", libelle: "Ouvrir les réglages" },
  },
  {
    id: "demande", titre: "Traiter une demande d'adhésion", quand: "Dès qu'un compteur s'affiche sur Membres, par l'accueil ou l'administrateur.",
    etapes: [
      "Ouvrez Membres, puis « Demandes d'adhésion ».",
      "Si la personne a déjà une fiche au club, reliez son compte à cette fiche.",
      "Sinon, acceptez-la comme nouveau membre, avec sa catégorie et sa formule.",
      "Pour refuser, écrivez le motif : le joueur le verra.",
      "Après une nouvelle adhésion, ajoutez le droit d'entrée sur la fiche, puis créez la cotisation dans Cotisations.",
    ],
    attention: "Aucun e-mail n'est envoyé : le joueur lit la réponse dans Mon golf.",
    page: { chemin: "membres/demandes", libelle: "Ouvrir les demandes" },
  },
  {
    id: "membre", titre: "Inscrire un membre à l'accueil", quand: "Quand la personne n'a pas fait de demande en ligne.",
    etapes: [
      "Dans Membres, touchez « Ajouter un membre ».",
      "Renseignez l'identité, la catégorie et la formule de cotisation. Mettez l'e-mail si le membre veut un compte.",
      "Pour un couple ou une famille, créez le titulaire, puis rattachez-lui les autres.",
      "Sur la fiche, ajoutez le droit d'entrée.",
      "Dans Cotisations, créez les cotisations manquantes de la saison.",
      "Demandez au membre de créer son compte avec le même e-mail.",
    ],
    attention: "Si l'e-mail du compte diffère, ou s'il est partagé par plusieurs fiches (couple, famille), le membre envoie une demande d'adhésion et l'accueil relie son compte à sa fiche.",
    page: { chemin: "membres", libelle: "Ouvrir les membres" },
  },
  {
    id: "paiement", titre: "Encaisser une cotisation", quand: "À chaque paiement reçu à l'accueil.",
    etapes: [
      "Ouvrez la fiche du membre, partie Cotisations.",
      "Saisissez le montant reçu, le mode et la date, puis enregistrez.",
      "Vérifiez le reste à payer affiché.",
      "En cas d'erreur, annulez le paiement avec un motif, puis saisissez le bon.",
    ],
    attention: "Un paiement ne se supprime jamais : l'annulation ajoute une écriture inverse.",
    page: { chemin: "cotisations", libelle: "Ouvrir les cotisations" },
  },
  {
    id: "saison", titre: "Ouvrir une nouvelle saison", quand: "En fin d'année ; la saison est l'année civile.",
    etapes: [
      "Dans Réglages, passez à la saison suivante et recopiez les tarifs de l'année.",
      "Ajustez les montants en gardant les mêmes libellés.",
      "Faites de même pour les tarifs de jeu, plus bas dans la page.",
      "Complétez les fiches des membres qui n'ont pas de formule.",
      "Dans Cotisations, choisissez la nouvelle saison et créez les cotisations manquantes.",
      "Dans Réglages, fixez le dernier jour de la période de grâce de la nouvelle saison.",
    ],
    page: { chemin: "admin", libelle: "Ouvrir les tarifs" },
  },
  {
    id: "suspension", titre: "Suspendre ou réactiver un membre", quand: "Sur décision du club.",
    etapes: [
      "Ouvrez la fiche du membre.",
      "Changez le statut et indiquez le motif.",
      "Enregistrez : l'auteur, la date et le motif sont conservés.",
    ],
    attention: "Les départs déjà réservés ne sont pas annulés : retirez-les sur la feuille si besoin.",
    page: { chemin: "membres", libelle: "Ouvrir les membres" },
  },
  {
    id: "competition", titre: "Organiser une compétition", quand: "Par le secrétariat sportif ou l'administrateur.",
    etapes: [
      "Créez la compétition : date, parcours, formule, date limite et droit de jeu.",
      "Ouvrez les inscriptions ; l'accueil peut inscrire un membre, une équipe ou un joueur sans fiche, changer le nom d'une équipe, et noter les droits payés.",
      "Après la date limite, lancez le tirage, par index ou au hasard, et ajustez les heures.",
      "Vérifiez l'index de jeu de chaque inscrit ; fixez celui des équipes.",
      "Publiez les départs : les heures sont bloquées à la réservation et la saisie des cartes s'ouvre.",
      "Après le jeu, validez les cartes contresignées ou renvoyez-les en saisie avec un motif. Pour une équipe ou un joueur sans fiche, recopiez la carte papier signée, puis validez-la.",
      "Vérifiez les classements brut et net, puis clôturez.",
    ],
    attention: "Dès qu'un score est saisi, le tirage ne peut plus être refait.",
    page: { chemin: "competitions", libelle: "Ouvrir les compétitions" },
  },
  {
    id: "equipe", titre: "Donner ou retirer un rôle", quand: "À l'arrivée ou au départ d'une personne de l'équipe.",
    etapes: [
      "La personne crée son compte, avec un e-mail qui lui est propre.",
      "Dans Réglages, partie « Équipe et rôles », indiquez l'e-mail ou l'identifiant de son compte.",
      "Choisissez le rôle, puis touchez « Donner ce rôle ».",
      "Au départ de la personne, touchez « Retirer » à côté de son rôle.",
    ],
    attention: "Vous ne pouvez pas retirer votre propre rôle d'administrateur. Chaque changement est conservé avec son auteur et sa date.",
    page: { chemin: "admin", libelle: "Ouvrir l'équipe et les rôles" },
  },
];

/** Qui peut faire quoi. « voir » : consultation seule. */
export const DROITS: { action: string; accueil: Droit; starter: Droit; sportif: Droit; comite: Droit; admin: Droit }[] = [
  { action: "Feuille de départs", accueil: "oui", starter: "oui", sportif: "voir", comite: "voir", admin: "oui" },
  { action: "Green fees reçus", accueil: "oui", starter: "voir", sportif: "voir", comite: "voir", admin: "oui" },
  { action: "Fiches des membres", accueil: "oui", starter: "voir", sportif: "voir", comite: "voir", admin: "oui" },
  { action: "Demandes d'adhésion", accueil: "oui", starter: "non", sportif: "non", comite: "non", admin: "oui" },
  { action: "Cotisations et paiements", accueil: "oui", starter: "non", sportif: "non", comite: "voir", admin: "oui" },
  { action: "Inscrits et droits de jeu", accueil: "oui", starter: "voir", sportif: "oui", comite: "voir", admin: "oui" },
  { action: "Création, tirage, cartes", accueil: "voir", starter: "voir", sportif: "oui", comite: "voir", admin: "oui" },
  { action: "Réglages, tarifs, parcours, rôles", accueil: "non", starter: "non", sportif: "non", comite: "non", admin: "oui" },
  { action: "Guide de l'administrateur", accueil: "non", starter: "non", sportif: "non", comite: "non", admin: "oui" },
];
export type Droit = "oui" | "voir" | "non";

export type StatutRegle = "en vigueur" | "à confirmer" | "à venir" | "remplacée";

export type Regle = {
  ref: string; domaine: string; date: string; statut: StatutRegle;
  /** Les valeurs réglables sont lues dans les réglages du club affiché. */
  regle: string | ((r: ReglagesDeparts) => string);
  /** Absent quand le motif n'a pas été noté au moment de la décision. */
  pourquoi?: string;
};

export const REGLES: Regle[] = [
  { ref: "R01", domaine: "Départs", date: "2026-12-28", statut: "en vigueur",
    regle: (r) => `Un départ toutes les ${r.intervalle_departs_min} minutes, de ${heureCourte(r.heure_premier_depart)} à ${heureCourte(r.heure_dernier_depart)}, ${r.joueurs_max_par_depart} joueurs au maximum.` },
  { ref: "R02", domaine: "Départs", date: "2026-12-23", statut: "en vigueur",
    regle: (r) => (r.departs_trou_10 ? "Départ du trou 1 ou du trou 10, chacun avec ses propres places." : "Départ du trou 1 seulement ; le trou 10 s'ouvre dans les réglages.") },
  { ref: "R03", domaine: "Départs", date: "2026-12-28", statut: "en vigueur",
    regle: "Le joueur choisit 9 ou 18 trous. Le green fee est le même." },
  { ref: "R04", domaine: "Départs", date: "2026-12-23", statut: "remplacée",
    regle: (r) => `Réservation en ligne pour les membres actifs, ouverte ${r.reservation_jours_avance} jours à l'avance. Un seul départ par jour et par club.` },
  { ref: "R05", domaine: "Départs", date: "2026-12-23", statut: "en vigueur",
    regle: (r) => `Le joueur annule lui-même jusqu'à ${libelleDelai(r.annulation_minutes_avant)} avant le départ ; ses invités sont annulés avec lui. Ensuite, l'équipe retire le joueur avec un motif.`,
    pourquoi: "Garder une trace des retraits tardifs." },
  { ref: "R06", domaine: "Départs", date: "2026-12-23", statut: "remplacée",
    regle: "Les membres voient les autres joueurs sous la forme « Prénom N. » ; l'équipe voit les noms complets." },
  { ref: "R07", domaine: "Membres", date: "2026-12-23", statut: "en vigueur",
    regle: "Chaque joueur crée lui-même son compte. Un membre peut exister sans compte.",
    pourquoi: "Le club peut enregistrer tous ses membres sans attendre qu'ils s'inscrivent." },
  { ref: "R08", domaine: "Membres", date: "2026-12-23", statut: "en vigueur",
    regle: "Suspendre ou réactiver un membre exige un motif, conservé avec l'auteur et la date.",
    pourquoi: "Savoir qui a décidé quoi, et quand." },
  { ref: "R09", domaine: "Cotisations", date: "2026-12-23", statut: "en vigueur",
    regle: "Une cotisation par membre et par saison ; la saison est l'année civile. Un membre en retard de paiement peut réserver." },
  { ref: "R10", domaine: "Cotisations", date: "2026-12-23", statut: "en vigueur",
    regle: "Couple ou famille : une seule cotisation, au nom du titulaire." },
  { ref: "R11", domaine: "Cotisations", date: "2026-12-29", statut: "remplacée",
    regle: "Les tarifs 2026 de Yaoundé viennent du document « Tarifications 2026 » signé pour le comité ; les mêmes prix valent pour 2027. Il n'y a pas de tarif senior. Ceux de Nkoabe sont à fournir." },
  { ref: "R12", domaine: "Paiements", date: "2026-12-23", statut: "en vigueur",
    regle: "Un paiement ne se modifie ni ne se supprime. Une annulation ajoute une écriture inverse, avec un motif.",
    pourquoi: "Garder une caisse vérifiable." },
  { ref: "R13", domaine: "Paiements", date: "2026-11-15", statut: "en vigueur",
    regle: "Les paiements sont reçus à l'accueil et saisis à la main. Le paiement en ligne MTN MoMo et Orange Money viendra plus tard." },
  { ref: "R14", domaine: "Compétitions", date: "2026-12-28", statut: "en vigueur",
    regle: "La carte de score est saisie sur téléphone, contresignée par un joueur de la partie, puis validée par le secrétariat sportif. Toute correction fait tomber la signature." },
  { ref: "R15", domaine: "Compétitions", date: "2026-12-28", statut: "en vigueur",
    regle: "Stableford individuel et stroke play net sont en service. Départage sur les 9, 6 et 3 derniers trous, puis sur le dernier." },
  { ref: "R16", domaine: "Compétitions", date: "2026-12-28", statut: "à venir",
    regle: "Formule scramble à 2." },
  { ref: "R17", domaine: "Index", date: "2026-11-16", statut: "à venir",
    regle: "Index du club : moyenne des 8 meilleurs résultats sur les 20 dernières cartes, plafonnée à 54. Un index par club, jamais saisi à la main." },
  { ref: "R18", domaine: "Droits", date: "2026-12-23", statut: "en vigueur",
    regle: "Les rôles se donnent club par club, et aucun club ne voit les données de l'autre. Le starter ne modifie que les départs." },
  { ref: "R19", domaine: "Membres", date: "2026-12-29", statut: "en vigueur",
    regle: "Le joueur demande son adhésion en ligne. L'accueil ou l'administrateur accepte ou refuse, sans passer par le comité." },
  { ref: "R20", domaine: "Membres", date: "2026-12-29", statut: "en vigueur",
    regle: "Si le club a déjà une fiche pour le demandeur, son compte est relié à cette fiche.",
    pourquoi: "Éviter les doublons et garder l'index et les cotisations." },
  { ref: "R21", domaine: "Membres", date: "2026-12-29", statut: "en vigueur",
    regle: "Refuser une demande exige un motif, montré au joueur et conservé. Le joueur peut refaire une demande." },
  { ref: "R22", domaine: "Tarifs de jeu", date: "2026-12-29", statut: "en vigueur",
    regle: "La page Tarifs montre à tout compte connecté les green fees, le practice et les caddies, et eux seuls. Elle affiche les prix sans encaisser. Tant que la saison en cours n'est pas saisie, elle montre la dernière connue et le signale." },
  { ref: "R23", domaine: "Droits", date: "2026-12-29", statut: "en vigueur",
    regle: "L'administrateur du club donne et retire les rôles, à partir de l'e-mail ou de l'identifiant du compte. Il ne peut pas retirer son propre rôle d'administrateur, et le club en garde toujours au moins un. Chaque changement est conservé." },
  { ref: "R24", domaine: "Mots de passe", date: "2026-12-29", statut: "en vigueur",
    regle: "Un mot de passe oublié se remplace par un lien reçu par e-mail. Un compte à simple identifiant n'a pas d'e-mail : seul l'administrateur de l'appli change son mot de passe." },
  { ref: "R25", domaine: "Visiteurs", date: "2026-12-29", statut: "en vigueur",
    regle: "Un non-membre crée son compte et réserve lui-même, en visiteur, sans validation de l'accueil. C'est lui qui paie son green fee, pas le membre qui l'accompagne." },
  { ref: "R26", domaine: "Départs", date: "2026-12-29", statut: "en vigueur",
    regle: (r) => `Remplace R04. Réservation en ligne pour les membres actifs et les visiteurs, ouverte ${r.reservation_jours_avance} jours à l'avance. Un seul départ par jour et par club. Un membre suspendu ne réserve pas, même en visiteur.` },
  { ref: "R27", domaine: "Visiteurs", date: "2026-12-29", statut: "à confirmer",
    regle: "Les visiteurs suivent les règles des membres : même délai de réservation, mêmes invités, même délai d'annulation." },
  { ref: "R28", domaine: "Visiteurs", date: "2026-12-29", statut: "en vigueur",
    regle: "Le visiteur et chaque invité doivent un green fee, fixé à la réservation : prix du week-end les samedis, dimanches et jours fériés, prix de la semaine sinon. Il est noté reçu par l'accueil ou l'administrateur ; corriger ou dispenser exige un motif. Un visiteur devenu membre ne doit plus rien sur ses départs à venir non réglés.",
    pourquoi: "Savoir qui doit quoi, même si les tarifs changent ensuite." },
  { ref: "R29", domaine: "Départs", date: "2026-12-29", statut: "à confirmer",
    regle: "Remplace R06. Les membres voient les autres joueurs sous la forme « Prénom N. », l'équipe voit les noms complets, et les visiteurs voient seulement les places prises.",
    pourquoi: "Tout le monde peut créer un compte : les noms des membres ne doivent pas être publics." },
  { ref: "R30", domaine: "Membres", date: "2026-12-29", statut: "en vigueur",
    regle: "Un compte n'est relié tout seul à une fiche du club qu'après confirmation de l'e-mail, et seulement si une seule fiche sans compte porte cet e-mail et n'a aucun rôle. Sinon, l'accueil relie le compte depuis la demande d'adhésion.",
    pourquoi: "Personne ne doit pouvoir prendre la fiche d'un autre en tapant son adresse." },
  { ref: "R31", domaine: "Cotisations", date: "2026-12-29", statut: "en vigueur",
    regle: "Remplace R11. L'appli démarre sur la saison 2027 : aucune saison antérieure n'est proposée ni affichée. Les tarifs 2027 de Yaoundé sont ceux du document signé pour le comité, sans tarif senior. Ceux de Nkoabe sont à fournir." },
  { ref: "R32", domaine: "Cotisations", date: "2026-12-29", statut: "en vigueur",
    regle: "Période de grâce, réglable par club : jusqu'au dernier jour fixé, un membre qui n'a pas réglé garde ses droits et n'est pas en retard. Pour la saison 2027 à Yaoundé : jusqu'au 28 février 2027 inclus." },
  { ref: "R33", domaine: "Cotisations", date: "2026-12-29", statut: "en vigueur",
    regle: "Après la période de grâce, une cotisation non soldée est signalée « En retard ». Le membre peut toujours réserver ; l'accueil peut suspendre sa fiche, avec un motif." },
  { ref: "R34", domaine: "Compétitions", date: "2027-01-02", statut: "en vigueur",
    regle: "Un parcours spécial compte de 1 à 18 trous et s'ajoute au parcours habituel. Avec 0 % de l'index, la compétition se joue en brut, avec un seul classement.",
    pourquoi: "Permettre des épreuves comme le cross Dagobert : 5 trous, par 26, pars non homologués." },
  { ref: "R35", domaine: "Compétitions", date: "2027-01-02", statut: "en vigueur",
    regle: "Complète R14. Une équipe ou un joueur sans fiche s'inscrit par son nom, par l'équipe du club. Sa carte est validée par le secrétariat sportif ou l'administrateur d'après la carte papier signée, sans contresignature dans l'appli.",
    pourquoi: "Ces inscrits n'ont pas de compte pour signer." },
  { ref: "R36", domaine: "Compétitions", date: "2027-01-02", statut: "en vigueur",
    regle: "Complète R35. Pour une compétition, une adresse spéciale peut permettre à chaque équipe de remplir sa propre carte sans compte, avec un identifiant d'équipe et un mot de passe commun. Cet accès ne montre et ne modifie que la carte de l'équipe. Il se ferme par le secrétariat sportif ou l'administrateur, ou à la clôture de la compétition.",
    pourquoi: "Les joueurs d'une épreuve amicale n'ont pas tous un compte." },
  { ref: "R37", domaine: "Compétitions", date: "2027-01-02", statut: "en vigueur",
    regle: "L'index de jeu d'un inscrit peut être fixé par le secrétariat sportif ou l'administrateur, pour une seule compétition. Chaque changement est conservé. L'index du club, lui, n'est jamais saisi. Sur un parcours spécial en stroke play, le net est le score brut moins l'index de jeu, sans répartition par trou.",
    pourquoi: "Une équipe n'a pas d'index calculé." },
  { ref: "R38", domaine: "Compétitions", date: "2027-01-02", statut: "en vigueur",
    regle: "Une compétition peut se jouer sans heures de départ : le secrétariat sportif ou l'administrateur ouvre la saisie et saisit les cartes." },
  { ref: "R39", domaine: "Compétitions", date: "2027-01-02", statut: "en vigueur",
    regle: "Pour une épreuve par équipes, le secrétariat sportif ou l'administrateur tient la liste des joueurs avec leur handicap, et choisit l'équipe de chacun. Ce handicap ne sert qu'à former les équipes : il ne change ni l'index du club, ni l'index de jeu de l'équipe. Chaque changement est conservé.",
    pourquoi: "Former les équipes sur place, sans compte pour les joueurs." },
];

export type Version = { numero: string; date: string; titre: string; nouveautes: string[]; corrections?: string[] };

/** De la plus récente à la plus ancienne. */
export const VERSIONS: Version[] = [
  {
    numero: "1.17", date: "2027-01-02", titre: "Joueurs et équipes",
    nouveautes: [
      "Pour une épreuve par équipes : la liste des joueurs avec leur handicap, et le choix de l'équipe de chacun.",
      "Le classement et la carte en ligne affichent les joueurs de l'équipe.",
    ],
  },
  {
    numero: "1.16", date: "2027-01-02", titre: "Index des équipes, saisie sans heures",
    nouveautes: [
      "L'index de jeu de chaque inscrit se change dans le tableau, pour la compétition en cours seulement.",
      "La saisie des scores peut s'ouvrir sans tirage ni heures de départ.",
    ],
  },
  {
    numero: "1.15", date: "2027-01-02", titre: "Carte en ligne des équipes",
    nouveautes: [
      "Une adresse spéciale par compétition, avec le plan du parcours : chaque équipe y remplit sa carte sur téléphone, sans compte.",
      "Le secrétariat sportif ou l'administrateur ferme et rouvre cet accès depuis la compétition.",
    ],
  },
  {
    numero: "1.14", date: "2027-01-02", titre: "Nom des équipes modifiable",
    nouveautes: ["Le nom d'une équipe ou d'un joueur sans fiche se change dans le tableau des inscrits, pour y ajouter les joueurs au fur et à mesure."],
  },
  {
    numero: "1.13", date: "2027-01-02", titre: "Green Legacy, le jeu",
    nouveautes: [
      "Un jeu ouvert à tous, depuis l'accueil et Mon golf, pour sensibiliser au ramassage des déchets sur le parcours.",
      "L'appli et le site broadband.energy affichent la même version du jeu : une seule mise à jour suffit.",
      "Les poubelles du jeu sont offertes par Blasian International Freight Forwarding Co.",
    ],
  },
  {
    numero: "1.12", date: "2027-01-02", titre: "Parcours spéciaux et équipes",
    nouveautes: [
      "Parcours spéciaux de 1 à 18 trous, à côté du parcours habituel.",
      "Inscription d'une équipe ou d'un joueur sans fiche par son nom.",
      "Compétition sans index : un seul classement, en brut.",
    ],
  },
  {
    numero: "1.11", date: "2026-12-29", titre: "Saison 2027",
    nouveautes: [
      "L'appli démarre sur la saison 2027 : cotisations, droits d'entrée et tarifs.",
      "Période de grâce des cotisations, réglable par club : jusqu'au 28 février 2027 inclus à Yaoundé.",
      "Après cette date, les cotisations non soldées sont signalées « En retard » à l'équipe et au membre.",
    ],
  },
  {
    numero: "1.10", date: "2026-12-29", titre: "Comptes plus sûrs, retour à la bonne page",
    nouveautes: [
      "Après l'inscription ou la connexion, le joueur revient à la page qu'il demandait, avec le club et le jour choisis.",
      "Un bouton renvoie l'e-mail d'activation, aussi à la connexion d'un compte pas encore activé.",
    ],
    corrections: [
      "Une fiche de membre n'est reliée à un compte qu'après confirmation de l'e-mail.",
      "Seules les opérations prévues dans l'appli peuvent modifier une fiche de joueur.",
    ],
  },
  {
    numero: "1.9", date: "2026-12-29", titre: "Création de compte plus claire",
    nouveautes: [
      "Une fois le compte créé, un écran demande au joueur d'aller voir ses e-mails et d'activer son compte.",
    ],
    corrections: [
      "Un second envoi trop rapide n'affiche plus une erreur en anglais : le joueur apprend que son e-mail est déjà parti.",
      "Le formulaire garde ce qui a été saisi quand l'envoi est refusé.",
    ],
  },
  {
    numero: "1.8", date: "2026-12-29", titre: "E-mails aux joueurs",
    nouveautes: [
      "Les e-mails de confirmation de compte et de mot de passe oublié arrivent aux joueurs, en français.",
    ],
  },
  {
    numero: "1.7", date: "2026-12-29", titre: "Réservation ouverte aux visiteurs",
    nouveautes: [
      "Un non-membre crée son compte et réserve un départ en visiteur ; il voit le green fee à régler.",
      "La feuille de départs montre le green fee de chaque visiteur et invité ; l'accueil note les sommes reçues.",
      "Réglages : ouverture aux visiteurs, green fee de semaine ou de week-end, jours fériés.",
    ],
  },
  {
    numero: "1.6", date: "2026-12-29", titre: "Aide et guide de l'administrateur",
    nouveautes: [
      "Page Aide : des questions et réponses adaptées au rôle et aux droits de chaque compte.",
      "Guide de l'administrateur : procédures, droits par rôle, règles de gestion et versions.",
    ],
  },
  {
    numero: "1.5", date: "2026-12-29", titre: "Mots de passe et rôles",
    nouveautes: [
      "Mot de passe oublié : un lien par e-mail permet d'en choisir un nouveau.",
      "Changement de mot de passe depuis Mon golf.",
      "L'administrateur du club donne et retire les rôles dans Réglages.",
    ],
  },
  {
    numero: "1.4", date: "2026-12-29", titre: "Page Tarifs",
    nouveautes: [
      "Page Tarifs : green fees, practice et caddies, visible par tout compte connecté.",
      "Tarifs de jeu modifiables par l'administrateur dans les réglages, saison par saison.",
      "Tarifs 2026 de Yaoundé d'après le document du comité, repris pour 2027.",
    ],
  },
  {
    numero: "1.3", date: "2026-12-29", titre: "Demandes d'adhésion",
    nouveautes: [
      "Le joueur demande son adhésion depuis Mon golf et y lit la réponse.",
      "L'accueil accepte, relie le compte à une fiche existante ou refuse avec un motif.",
      "Un compteur signale les demandes à traiter.",
    ],
  },
  {
    numero: "1.2", date: "2026-12-29", titre: "Compétitions",
    nouveautes: [
      "Compétitions : inscriptions en ligne, tirage, publication des départs, classements brut et net en direct.",
      "Carte de score sur téléphone, contresignée puis validée.",
      "Saisie du parcours par l'administrateur.",
      "Le membre voit sa cotisation et ses paiements dans Mon golf.",
    ],
    corrections: [
      "Les pages Membres et Cotisations s'ouvrent de nouveau pour l'équipe.",
      "Une personne de l'équipe peut annuler son propre départ.",
    ],
  },
  {
    numero: "1.1", date: "2026-12-28", titre: "Départs et nouvelle interface",
    nouveautes: [
      "Réservation en ligne avec invités, feuille de départs, arrivées et absents.",
      "Départ du trou 1 ou du trou 10, en 9 ou 18 trous.",
      "Nouvelle interface aux couleurs du club de Yaoundé.",
      "L'appli s'appelle GOLF237.",
    ],
  },
  {
    numero: "1.0", date: "2026-12-23", titre: "Première mise en ligne",
    nouveautes: [
      "Comptes, rôles et séparation des deux clubs.",
      "Fichier des membres, tarifs, cotisations et paiements.",
      "Installation sur l'écran d'accueil du téléphone.",
    ],
  },
];

/** Ce qui est prévu, sans date promise. */
export const A_VENIR: string[] = [
  "Calcul automatique de l'index à partir des cartes validées.",
  "Import des membres depuis un fichier Excel.",
  "Reçus et totaux de caisse.",
  "Scramble à 2.",
  "Paiement en ligne MTN MoMo et Orange Money.",
];

export function texteRegle(r: Regle, reglages: ReglagesDeparts): string {
  return typeof r.regle === "string" ? r.regle : r.regle(reglages);
}
