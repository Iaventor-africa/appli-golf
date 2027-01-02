// Foire aux questions, filtrée selon le compte : rôle dans le club, adhésion, visiteur, ou personne non connectée.
// Fonctions pures (testées). À mettre à jour dans la même modification que la fonctionnalité décrite.
// Le dépôt est public : aucun identifiant, mot de passe ou nom de personne ici.
import type { RolePersonnel } from "./roles.ts";
import { heureCourte, libelleDelai, limite18Trous, type ReglagesDeparts } from "./departs.ts";

/** À qui s'adresse une question. « visiteur » : compte connecté sans adhésion ni rôle ; « anonyme » : pas connecté. */
export type Public = "anonyme" | "visiteur" | "membre" | RolePersonnel;

export type Profil = { connecte: boolean; adherent: boolean; roles: RolePersonnel[] };

export type Question = {
  question: string;
  /** Les réglages chiffrés viennent du club choisi ; null si la personne n'a pas de club. */
  reponse: string | ((r: ReglagesDeparts | null) => string);
  pour: Public[];
};

export type Theme = { titre: string; questions: Question[] };

export function publicsDuProfil(p: Profil): Public[] {
  if (!p.connecte) return ["anonyme"];
  const publics: Public[] = [...p.roles];
  if (p.adherent) publics.push("membre");
  return publics.length ? publics : ["visiteur"];
}

const TOUS: Public[] = ["anonyme", "visiteur", "membre", "accueil", "starter", "sportif", "comite", "admin"];
const PERSONNEL: Public[] = ["accueil", "starter", "sportif", "comite", "admin"];
const DEPARTS: Public[] = ["accueil", "starter", "admin"];
const FICHES: Public[] = ["accueil", "admin"];
const ORGANISE: Public[] = ["sportif", "admin"];

export const THEMES: Theme[] = [
  {
    titre: "Mon compte",
    questions: [
      {
        question: "Comment créer mon compte ?", pour: ["anonyme"],
        reponse: "Sur la page de connexion, choisissez « Créer un compte », puis indiquez votre prénom, votre nom, votre e-mail et un mot de passe. Si le club connaît déjà votre e-mail, prenez le même : votre fiche de membre est retrouvée toute seule. Ouvrez ensuite le lien reçu par e-mail : il active votre compte. Si vous partagez votre e-mail avec un proche, demandez plutôt votre adhésion depuis Mon golf : l'accueil reliera votre fiche.",
      },
      {
        question: "Je n'ai pas reçu l'e-mail d'activation. Que faire ?", pour: ["anonyme"],
        reponse: "Regardez d'abord dans les courriers indésirables. Sinon, attendez une minute, puis touchez « Renvoyer l'e-mail ». Vous avez fermé la page ? Connectez-vous avec votre adresse et votre mot de passe : le même bouton s'affiche. Si rien n'arrive, adressez-vous à l'accueil de votre club.",
      },
      {
        question: "Je n'arrive pas à me connecter. Que faire ?", pour: ["anonyme"],
        reponse: "Vérifiez l'adresse e-mail et le mot de passe, majuscules comprises. Si vous venez de créer votre compte, ouvrez d'abord le lien reçu par e-mail. Sinon, choisissez un nouveau mot de passe avec « Mot de passe oublié ? ».",
      },
      {
        question: "J'ai oublié mon mot de passe. Que faire ?", pour: ["anonyme"],
        reponse: "Sur la page de connexion, touchez « Mot de passe oublié ? » et indiquez votre e-mail. Ouvrez le lien reçu, puis choisissez un nouveau mot de passe. Si rien n'arrive, regardez dans les courriers indésirables, puis adressez-vous à l'accueil. Si vous vous connectez avec un simple identifiant, demandez à l'administrateur de l'appli.",
      },
      {
        question: "Comment changer mon mot de passe ?", pour: ["visiteur", "membre", ...PERSONNEL],
        reponse: "En bas de Mon golf, touchez « Changer mon mot de passe ». L'ancien vous est demandé. Vos autres appareils devront ensuite se reconnecter.",
      },
      {
        question: "L'appli est-elle payante ?", pour: ["anonyme", "visiteur", "membre"],
        reponse: "Non, elle est gratuite pour les joueurs et pour les clubs. Cotisation, green fee et droit de jeu se règlent à l'accueil du club, pas dans l'appli.",
      },
      {
        question: "Puis-je jouer sans être membre d'un club ?", pour: ["anonyme", "visiteur"],
        reponse: "Oui, en visiteur : créez votre compte, puis réservez votre départ, sans attendre de validation. Vous réglez votre green fee à l'accueil du club. Un club peut fermer la réservation aux visiteurs : il n'apparaît alors pas dans Réserver.",
      },
      {
        question: "Je suis déjà membre, mais l'appli me traite en visiteur. Pourquoi ?", pour: ["visiteur"],
        reponse: "Votre compte n'est pas encore relié à votre fiche de membre. Demandez votre adhésion depuis Mon golf avant de réserver. Dès que l'accueil l'accepte, vos départs à venir non réglés n'ont plus de green fee.",
      },
      {
        question: "Comment demander mon adhésion à un club ?", pour: ["anonyme", "visiteur"],
        reponse: "Créez votre compte, puis dans Mon golf, partie « Mes clubs », touchez « Demander mon adhésion ». Vous pouvez ajouter un message pour l'accueil, par exemple si vous êtes déjà membre.",
      },
      {
        question: "Où voir la réponse à ma demande d'adhésion ?", pour: ["visiteur"],
        reponse: "Dans Mon golf, partie « Mes clubs » ; aucun e-mail n'est envoyé. Tant qu'elle est en attente, vous pouvez la retirer. En cas de refus, le motif s'affiche et vous pouvez refaire une demande.",
      },
      {
        question: "Je joue aussi dans l'autre club. Comment le rejoindre ?", pour: ["membre"],
        reponse: "Dans Mon golf, partie « Mes clubs », touchez « Demander mon adhésion » sous le nom de l'autre club. Son accueil vous répond au même endroit.",
      },
      {
        question: "Comment installer l'appli sur mon téléphone ?", pour: TOUS,
        reponse: "Sur iPhone, ouvrez le site dans Safari, touchez Partager, puis « Sur l'écran d'accueil ». Sur Android, ouvrez le menu ⋮ de Chrome, puis « Installer l'application ».",
      },
    ],
  },
  {
    titre: "Le jeu Green Legacy",
    questions: [
      {
        question: "C'est quoi, Green Legacy ?", pour: TOUS,
        reponse: "Un jeu gratuit pour sensibiliser les membres et le personnel au ramassage des déchets sur le parcours. On l'ouvre depuis l'accueil de l'appli ou depuis Mon golf, sans compte. Le score reste sur votre appareil.",
      },
    ],
  },
  {
    titre: "Réserver mon départ",
    questions: [
      {
        question: "Comment réserver un départ ?", pour: ["membre", "visiteur"],
        reponse: (r) => `Ouvrez Réserver, choisissez le jour, puis l'heure${r?.departs_trou_10 ? " et le trou de départ (1 ou 10)" : ""}, et 9 ou 18 trous.${r ? ` La réservation est ouverte jusqu'à ${jours(r.reservation_jours_avance)} à l'avance.` : ""} Votre départ apparaît ensuite dans Mon golf.`,
      },
      {
        question: "Puis-je amener des invités ?", pour: ["membre", "visiteur"],
        reponse: (r) => `Oui, écrivez leurs noms au moment de réserver${r ? `, dans la limite de ${joueurs(r.joueurs_max_par_depart)} par départ, vous compris` : ""}. Si vous annulez votre place, celles de vos invités sont annulées aussi. Chaque invité règle son propre green fee à l'accueil. Il peut aussi créer son compte et réserver lui-même en visiteur.`,
      },
      {
        question: "Jusqu'à quand puis-je annuler ?", pour: ["membre", "visiteur"],
        reponse: (r) => `${r ? `Vous annulez vous-même jusqu'à ${libelleDelai(r.annulation_minutes_avant)} avant le départ` : "Vous annulez vous-même jusqu'au délai fixé par le club"}, depuis Mon golf ou Réserver. Après, adressez-vous à l'accueil.`,
      },
      {
        question: "Pourquoi une heure n'est-elle pas proposée ?", pour: ["membre", "visiteur"],
        reponse: (r) => `Elle est déjà passée, complète, ou bloquée par une compétition.${r && limite18Trous(r) < heureCourte(r.heure_dernier_depart) ? ` Après ${limite18Trous(r)}, seuls les 9 trous sont proposés.` : ""} Vous ne pouvez avoir qu'un départ par jour dans le même club.`,
      },
      {
        question: "Les autres joueurs voient-ils mon nom ?", pour: ["membre", "visiteur"],
        reponse: "Les membres du club voient votre prénom et l'initiale de votre nom. Les visiteurs voient seulement que la place est prise. L'équipe du club voit votre nom complet.",
      },
    ],
  },
  {
    titre: "Prix du jeu",
    questions: [
      {
        question: "Où voir le prix du green fee, du practice et des caddies ?", pour: ["anonyme"],
        reponse: "Dans la page Tarifs, une fois votre compte créé et connecté. Il n'est pas nécessaire d'être membre d'un club. Le paiement se fait à l'accueil du club.",
      },
      {
        question: "Combien coûtent le green fee, le practice et les caddies ?", pour: ["visiteur", "membre", ...PERSONNEL],
        reponse: "Les prix sont dans la page Tarifs, ouverte depuis Mon golf ou Réserver. Si ceux de l'année ne sont pas encore saisis, la page montre les derniers connus et le signale. Le paiement se fait à l'accueil du club.",
      },
    ],
  },
  {
    titre: "Mon green fee",
    questions: [
      {
        question: "Combien vais-je payer, et où ?", pour: ["visiteur"],
        reponse: "Le montant s'affiche avant de réserver, puis dans Mon golf. Il est le même pour 9 et 18 trous, et suit le tarif du week-end les samedis, dimanches et jours fériés. Vous le réglez à l'accueil du club, où il est ensuite noté payé.",
      },
    ],
  },
  {
    titre: "Ma cotisation",
    questions: [
      {
        question: "Où voir ce que je dois et ce que j'ai payé ?", pour: ["membre"],
        reponse: "Dans Mon golf, partie « Ma cotisation » : le montant, les paiements reçus et le reste à payer. Le paiement se fait à l'accueil, en plusieurs fois si besoin.",
      },
      {
        question: "Jusqu'à quand puis-je régler ma cotisation ?", pour: ["membre"],
        reponse: "Si votre club accorde une période de grâce, la date limite est écrite sous votre cotisation, dans Mon golf. D'ici là, vous réservez normalement et vous n'êtes pas en retard. Après cette date, une cotisation non soldée est signalée « En retard ». À Yaoundé, la période de grâce 2027 va jusqu'au 28 février 2027 inclus.",
      },
      {
        question: "Je suis en couple ou en famille : où est ma cotisation ?", pour: ["membre"],
        reponse: "Il n'y a qu'une cotisation, au nom du titulaire de la formule. Les autres membres voient qu'ils sont couverts par la sienne.",
      },
      {
        question: "Mon adhésion est suspendue. Que faire ?", pour: ["membre"],
        reponse: "La réservation et l'inscription aux compétitions sont fermées pendant la suspension. Voyez l'accueil, qui peut réactiver votre fiche.",
      },
    ],
  },
  {
    titre: "Index",
    questions: [
      {
        question: "Pourquoi un index est-il vide ?", pour: ["membre", "comite", "sportif"],
        reponse: "Le calcul automatique de l'index à partir des cartes validées n'est pas encore en service. En attendant, un joueur sans index joue les compétitions avec un index de 54, avant le pourcentage prévu par la formule.",
      },
    ],
  },
  {
    titre: "Jouer une compétition",
    questions: [
      {
        question: "Comment m'inscrire ou me désinscrire ?", pour: ["membre"],
        reponse: "Ouvrez Compétitions, choisissez l'épreuve, puis « M'inscrire ». Vous pouvez vous désinscrire au même endroit jusqu'à la date limite ; après, voyez le secrétariat sportif. Le droit de jeu se règle à l'accueil.",
      },
      {
        question: "Comment remplir la carte de score ?", pour: ["membre"],
        reponse: "Une fois les départs publiés, ouvrez la compétition sur votre téléphone. Notez les coups de chaque joueur de votre partie avec − et +, trou par trou, puis enregistrez.",
      },
      {
        question: "Qui signe ma carte ?", pour: ["membre"],
        reponse: "Un autre joueur de votre partie la contresigne quand tous les trous sont remplis, puis le secrétariat sportif la valide. Si un score change après la signature, il faut la signer de nouveau.",
      },
    ],
  },
  {
    titre: "Feuille de départs",
    questions: [
      {
        question: "Comment ajouter un joueur sur un départ ?", pour: DEPARTS,
        reponse: "Dans Départs, choisissez le jour, puis « + Ajouter un joueur » à l'heure voulue. Prenez un membre dans la liste, ou écrivez le nom d'un invité, et indiquez 9 ou 18 trous.",
      },
      {
        question: "Comment pointer les arrivées et les absents ?", pour: DEPARTS,
        reponse: "Touchez « Pointer l'arrivée » à côté du nom ; « Annuler l'arrivée » corrige une erreur. En fin de journée, le bouton « Marquer les non-arrivés comme absents » traite tous les joueurs restants.",
      },
      {
        question: "Comment noter le green fee d'un visiteur ou d'un invité ?", pour: FICHES,
        reponse: "Dans Départs, touchez « Green fee … à régler » à côté de son nom, puis confirmez la somme reçue. En cas d'erreur, « Remettre à régler » demande un motif. Si la personne est en fait membre, choisissez « Ne doit rien », avec un motif. Tout est conservé au journal.",
      },
      {
        question: "Qui est marqué « Visiteur » sur la feuille ?", pour: DEPARTS,
        reponse: "Un joueur qui a réservé avec son compte sans être membre du club. Il doit son green fee, comme chaque invité. L'accueil et l'administrateur notent les sommes reçues ; le starter voit ce qui reste à régler.",
      },
      {
        question: "Un joueur veut annuler trop tard. Que faire ?", pour: DEPARTS,
        reponse: "Touchez « Retirer » à côté de son nom et donnez le motif, qui est obligatoire et conservé. Pensez à retirer aussi ses invités : ils ne partent pas avec lui quand c'est l'équipe qui annule.",
      },
      {
        question: "Pourquoi certaines heures sont-elles hachurées ?", pour: PERSONNEL,
        reponse: "Elles sont bloquées par une compétition dont les départs sont publiés. Personne ne peut y réserver.",
      },
      {
        question: "Puis-je modifier la feuille de départs ?", pour: ["comite", "sportif"],
        reponse: "Non, votre rôle permet de la consulter. L'accueil, le starter et l'administrateur la modifient.",
      },
      {
        question: "Que puis-je faire avec le rôle starter ?", pour: ["starter"],
        reponse: "Vous gérez la feuille de départs : ajouts, arrivées, absents et retraits. Vous consultez aussi les membres et les compétitions, sans les modifier. Les cotisations ne vous sont pas ouvertes.",
      },
    ],
  },
  {
    titre: "Membres",
    questions: [
      {
        question: "Comment traiter une demande d'adhésion ?", pour: FICHES,
        reponse: "Un compteur sur Membres signale les demandes. Ouvrez Membres, puis « Demandes d'adhésion » : acceptez avec une catégorie et une formule, reliez le compte à une fiche existante, ou refusez. Vous décidez sans passer par le comité.",
      },
      {
        question: "Le demandeur a déjà une fiche au club. Que faire ?", pour: FICHES,
        reponse: "Choisissez « Déjà membre : relier à sa fiche » au lieu de l'accepter comme nouveau membre. Il garde ainsi son index et ses cotisations, sans doublon. L'appli signale les fiches au même nom ou au même téléphone.",
      },
      {
        question: "Que voit le joueur si je refuse sa demande ?", pour: FICHES,
        reponse: "Il voit le motif que vous avez écrit, dans Mon golf. Le motif est obligatoire et conservé. Aucun e-mail n'est envoyé, et il peut refaire une demande.",
      },
      {
        question: "Comment ajouter un membre ?", pour: FICHES,
        reponse: "Dans Membres, touchez « Ajouter un membre ». Renseignez si possible son e-mail : quand il créera son compte avec la même adresse, sa fiche lui sera rattachée.",
      },
      {
        question: "Comment enregistrer un couple ou une famille ?", pour: FICHES,
        reponse: "Créez d'abord le titulaire, celui qui paie, avec sa formule. Créez ensuite les autres membres et choisissez son nom dans « Couple ou famille : rattaché à ».",
      },
      {
        question: "Comment suspendre ou réactiver un membre ?", pour: FICHES,
        reponse: "Sur sa fiche, changez le statut et indiquez le motif, qui est obligatoire et conservé. Un membre suspendu ne peut plus réserver en ligne.",
      },
      {
        question: "Un membre a un compte mais ne voit pas sa fiche. Pourquoi ?", pour: FICHES,
        reponse: "Son compte n'utilise sans doute pas l'e-mail de sa fiche. Demandez-lui d'envoyer une demande d'adhésion depuis Mon golf, puis reliez son compte à sa fiche.",
      },
      {
        question: "Puis-je modifier la fiche d'un membre ?", pour: ["comite", "sportif", "starter"],
        reponse: "Non, votre rôle permet de la consulter. L'accueil et l'administrateur la modifient.",
      },
    ],
  },
  {
    titre: "Cotisations et paiements",
    questions: [
      {
        question: "Comment créer les cotisations de la saison ?", pour: FICHES,
        reponse: "Dans Cotisations, choisissez la saison, puis « Créer les cotisations manquantes ». Chaque membre actif titulaire reçoit la sienne, au tarif de sa formule. Celles qui existent déjà ne changent pas.",
      },
      {
        question: "Comment enregistrer un paiement ?", pour: FICHES,
        reponse: "Ouvrez la fiche du membre, partie Cotisations. Indiquez le montant reçu, le mode et la date, puis « Enregistrer le paiement ». Un paiement partiel est accepté : le reste à payer se met à jour.",
      },
      {
        question: "Je me suis trompé de montant. Comment corriger ?", pour: FICHES,
        reponse: "Un paiement ne se modifie pas et ne se supprime pas. Touchez « Annuler ce paiement », donnez le motif, puis enregistrez le bon montant. Les deux écritures restent visibles.",
      },
      {
        question: "Un membre n'a pas reçu de cotisation. Pourquoi ?", pour: FICHES,
        reponse: "Il n'a pas de formule sur sa fiche, sa formule n'a pas de tarif cette saison, il est suspendu, ou il est couvert par un titulaire.",
      },
      {
        question: "Quand un membre est-il en retard ?", pour: ["accueil", "comite", "admin"],
        reponse: "Quand sa cotisation n'est pas soldée après le dernier jour de la période de grâce, affiché en haut de la page Cotisations. Avant, elle est « À régler ». Un membre en retard peut toujours réserver ; l'accueil peut suspendre sa fiche, avec un motif.",
      },
      {
        question: "Que puis-je voir dans les cotisations ?", pour: ["comite"],
        reponse: "Le total encaissé, le reste à encaisser et la situation de chaque membre, saison par saison. L'accueil et l'administrateur enregistrent les paiements.",
      },
    ],
  },
  {
    titre: "Organiser une compétition",
    questions: [
      {
        question: "Dans quel ordre préparer une compétition ?", pour: ORGANISE,
        reponse: "Créez-la, ouvrez les inscriptions, faites le tirage, ajustez les heures si besoin, puis publiez les départs. Après le jeu, validez les cartes et clôturez.",
      },
      {
        question: "Pourquoi ne puis-je pas créer de compétition ?", pour: ORGANISE,
        reponse: "Le parcours doit d'abord être saisi, avec le par et l'ordre de difficulté de chaque trou. L'administrateur du club le fait dans la page Parcours.",
      },
      {
        question: "Comment inscrire une équipe ou un joueur sans fiche ?", pour: ["accueil", "sportif", "admin"],
        reponse: "Ouvrez la compétition depuis l'espace du club, écrivez le nom dans « Équipe, ou joueur sans fiche », puis « Inscrire ce nom ». Pour ajouter ensuite les joueurs d'une équipe, modifiez son nom dans le tableau, puis « OK », même après la publication des départs. Le secrétariat sportif ou l'administrateur saisit sa carte, d'après la carte papier signée, et la valide directement.",
      },
      {
        question: "Comment former les équipes d'un scramble ?", pour: ORGANISE,
        reponse: "Inscrivez d'abord les équipes par leur nom. Dans « Joueurs et équipes », ajoutez les joueurs, notez leur handicap, choisissez l'équipe de chacun, puis « Enregistrer les joueurs ». Ce handicap ne calcule pas l'index de l'équipe : vous le fixez dans la colonne « Index de jeu ».",
      },
      {
        question: "Comment fermer la carte en ligne des équipes ?", pour: ORGANISE,
        reponse: "Ouvrez la compétition depuis l'espace du club, puis « Fermer la carte en ligne ». Les scores déjà notés sont gardés, et vous pouvez rouvrir l'accès. Clôturer la compétition le ferme aussi. L'adresse spéciale et les identifiants des équipes sont préparés par l'administrateur de l'appli.",
      },
      {
        question: "Comment créer un parcours spécial, par exemple un cross de 5 trous ?", pour: ["admin"],
        reponse: "Dans la page Parcours, remplissez « Nouveau parcours » : son nom, son nombre de trous (de 1 à 18), puis le par et la difficulté de chaque trou. Le parcours habituel ne change pas. Pour jouer sans index, mettez 0 au pourcentage de l'index en créant la compétition.",
      },
      {
        question: "Comment changer l'index d'une équipe ou d'un joueur ?", pour: ORGANISE,
        reponse: "Dans le tableau des inscrits, changez le nombre de la colonne « Index de jeu », puis « OK ». Il ne vaut que pour cette compétition et se retire du score brut pour donner le net. Une équipe ou un joueur sans fiche commence à 0. L'index du club ne change pas.",
      },
      {
        question: "Les heures de départ sont-elles obligatoires ?", pour: ORGANISE,
        reponse: "Non. « Ouvrir la saisie sans heures » permet de saisir les scores sans tirage. Le secrétariat sportif ou l'administrateur saisit alors les cartes, et aucune heure n'est bloquée à la réservation.",
      },
      {
        question: "Puis-je refaire le tirage ?", pour: ORGANISE,
        reponse: "Oui, tant qu'aucun score n'est saisi. Pensez à republier les départs ensuite.",
      },
      {
        question: "Une carte contient une erreur. Que faire ?", pour: ORGANISE,
        reponse: "Corrigez-la directement si elle n'est pas encore validée, ou renvoyez-la en saisie avec un motif. Dans les deux cas, elle doit être contresignée avant d'être validée.",
      },
      {
        question: "Comment inscrire un joueur ou noter son droit de jeu ?", pour: ["accueil", "sportif", "admin"],
        reponse: "Ouvrez la compétition depuis l'espace du club. Choisissez le membre puis « Inscrire ». Dans le tableau, touchez Non ou Oui dans la colonne « Droit payé » pour la changer.",
      },
    ],
  },
  {
    titre: "Administrer le club",
    questions: [
      {
        question: "Où changer les horaires et les règles de réservation ?", pour: ["admin"],
        reponse: "Dans Réglages, partie « Réglages des départs ». Les changements s'appliquent aussitôt aux nouvelles réservations.",
      },
      {
        question: "Où changer la période de grâce des cotisations ?", pour: ["admin"],
        reponse: "Dans Réglages, partie « Période de grâce des cotisations » : indiquez le dernier jour accordé. La date vaut pour la saison de son année, à renouveler chaque année. Vide, aucun retard n'est signalé.",
      },
      {
        question: "Comment préparer les tarifs de la prochaine saison ?", pour: ["admin"],
        reponse: "Dans Réglages, partie « Tarifs des cotisations », passez à la saison suivante, puis recopiez les tarifs de l'année et ajustez les montants. Gardez les mêmes libellés : ils font le lien avec les fiches des membres.",
      },
      {
        question: "Comment changer les prix du green fee, du practice ou des caddies ?", pour: ["admin"],
        reponse: "Dans Réglages, partie « Tarifs de jeu », modifiez les montants puis enregistrez. La page Tarifs des joueurs change aussitôt, et les départs déjà réservés gardent leur prix. Pour les green fees, « S'applique » indique le prix de la semaine et celui du week-end. Pour supprimer une ligne, videz son libellé.",
      },
      {
        question: "Comment ouvrir ou fermer la réservation aux visiteurs ?", pour: ["admin"],
        reponse: "Dans Réglages, partie « Réglages des départs », cochez ou décochez « Réservation ouverte aux visiteurs ». Il faut aussi un green fee de semaine et un de week-end dans les tarifs de jeu : sans eux, la réservation reste fermée aux visiteurs.",
      },
      {
        question: "Comment ajouter un jour férié ?", pour: ["admin"],
        reponse: "Dans Réglages, partie « Jours fériés à venir ». Le green fee du week-end s'y applique, pour les réservations faites après l'ajout. Les fêtes civiles et chrétiennes de 2027 y sont déjà ; ajoutez les fêtes musulmanes dès que leur date est connue.",
      },
      {
        question: "Comment donner un rôle à une personne de l'équipe ?", pour: ["admin"],
        reponse: "La personne crée d'abord son compte. Dans Réglages, partie « Équipe et rôles », indiquez l'e-mail ou l'identifiant de son compte, choisissez le rôle, puis touchez « Donner ce rôle ». « Retirer » enlève un rôle ; vous ne pouvez pas enlever votre propre rôle d'administrateur.",
      },
      {
        question: "Où trouver les procédures et les nouveautés ?", pour: ["admin"],
        reponse: "Dans le Guide de l'administrateur, depuis l'accueil de l'espace du club : procédures pas à pas, règles de gestion et historique des versions.",
      },
    ],
  },
];

function jours(n: number): string {
  return `${n} jour${n > 1 ? "s" : ""}`;
}

function joueurs(n: number): string {
  return `${n} joueur${n > 1 ? "s" : ""}`;
}

/** Thèmes et questions utiles à ce profil ; pour l'équipe, les thèmes de son rôle passent avant ceux du joueur. */
export function faqPour(profil: Profil): Theme[] {
  const publics = publicsDuProfil(profil);
  const retenues = (theme: Theme) => theme.questions.filter((q) => q.pour.some((p) => publics.includes(p)));
  const themes = THEMES.map((t) => ({ titre: t.titre, questions: retenues(t) })).filter((t) => t.questions.length);
  const duRole = (t: Theme) => t.questions.some((q) => !q.pour.includes("membre") && q.pour.some((p) => (profil.roles as Public[]).includes(p)));
  return profil.roles.length
    ? [...themes.filter((t) => duRole(t) && t.titre !== "Mon compte"), ...themes.filter((t) => !duRole(t) || t.titre === "Mon compte")]
    : themes;
}

/** Espaces insécables devant la ponctuation double : un « ? » ne passe jamais seul à la ligne. */
export function insecables(texte: string): string {
  return texte.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
}

export function texteReponse(q: Question, reglages: ReglagesDeparts | null): string {
  return insecables(typeof q.reponse === "string" ? q.reponse : q.reponse(reglages));
}
