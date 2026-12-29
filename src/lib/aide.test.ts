import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { THEMES, faqPour, texteReponse, type Profil } from "./aide.ts";
import type { ReglagesDeparts } from "./departs.ts";
import { PROCEDURES, REGLES, VERSIONS, texteRegle } from "./guide-admin.ts";

const profil = (p: Partial<Profil>): Profil => ({ connecte: true, adherent: false, roles: [], ...p });
const questions = (p: Profil) => faqPour(p).flatMap((t) => t.questions.map((q) => q.question));
const REGLAGES: ReglagesDeparts = {
  heure_premier_depart: "07:00:00", heure_dernier_depart: "17:00:00", intervalle_departs_min: 10, joueurs_max_par_depart: 4,
  reservation_jours_avance: 7, annulation_minutes_avant: 90, departs_trou_10: true, heure_dernier_depart_18: "14:00:00",
};

test("chaque type de compte a sa propre FAQ", () => {
  const profils = [
    profil({ connecte: false }), profil({}), profil({ adherent: true }),
    ...(["accueil", "starter", "sportif", "comite", "admin"] as const).map((r) => profil({ roles: [r] })),
  ];
  const listes = profils.map((p) => questions(p).join("|"));
  assert.ok(listes.every(Boolean));
  assert.equal(new Set(listes).size, profils.length);
});

test("un membre ne voit aucune question réservée à l'équipe", () => {
  const vues = questions(profil({ adherent: true }));
  const reservees = THEMES.flatMap((t) => t.questions).filter((q) => !q.pour.includes("membre")).map((q) => q.question);
  assert.deepEqual(vues.filter((q) => reservees.includes(q)), []);
});

test("le starter n'a pas les questions d'encaissement, l'accueil n'a pas celles des réglages", () => {
  assert.ok(!questions(profil({ roles: ["starter"] })).includes("Comment enregistrer un paiement ?"));
  assert.ok(!questions(profil({ roles: ["accueil"] })).includes("Où changer les horaires et les règles de réservation ?"));
});

test("une personne de l'équipe aussi membre voit les questions de son rôle d'abord, sans doublon", () => {
  const vues = questions(profil({ adherent: true, roles: ["starter"] }));
  assert.equal(new Set(vues).size, vues.length);
  assert.ok(vues.indexOf("Comment ajouter un joueur sur un départ ?") < vues.indexOf("Comment réserver un départ ?"));
});

test("les délais affichés sont ceux du club", () => {
  const q = THEMES.flatMap((t) => t.questions).find((x) => x.question === "Jusqu'à quand puis-je annuler ?")!;
  assert.match(texteReponse(q, REGLAGES), /1 h 30/);
  assert.match(texteRegle(REGLES.find((r) => r.ref === "R05")!, REGLAGES), /1 h 30/);
});

test("le guide : références uniques, versions de la plus récente à la plus ancienne, pages existantes", () => {
  assert.equal(new Set(REGLES.map((r) => r.ref)).size, REGLES.length);
  assert.equal(new Set(VERSIONS.map((v) => v.numero)).size, VERSIONS.length);
  const dates = VERSIONS.map((v) => v.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
  for (const p of PROCEDURES) if (p.page) assert.ok(existsSync(`src/app/club/[clubId]/${p.page.chemin}/page.tsx`), p.page.chemin);
});

test("un visiteur sait qu'il peut réserver et ce qu'il paie, sans les questions de cotisation", () => {
  const vues = questions(profil({}));
  assert.ok(vues.includes("Comment réserver un départ ?"));
  assert.ok(vues.includes("Combien vais-je payer, et où ?"));
  assert.ok(!vues.includes("Où voir ce que je dois et ce que j'ai payé ?"));
});
