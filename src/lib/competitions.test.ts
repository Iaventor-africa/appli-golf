import { test } from "node:test";
import assert from "node:assert/strict";
import { classer, coupsRecusCarte, pointsStableford, type CarteJoueur, type Trou } from "./competitions.ts";

// Parcours de 18 trous, tous par 4, ordre de difficulté = numéro du trou.
const trous: Trou[] = Array.from({ length: 18 }, (_, i) => ({ numero: i + 1, par: 4, ordre_difficulte: i + 1 }));
const carte = (nom: string, index_jeu: number, coups: number[] | ((t: number) => number)): CarteJoueur => ({
  inscription_id: nom, nom, index_jeu, statut_carte: "validee",
  scores: Object.fromEntries(trous.map((t) => [t.numero, typeof coups === "function" ? coups(t.numero) : coups[t.numero - 1]])),
});

test("points Stableford", () => {
  assert.equal(pointsStableford(4, 4, 0), 2);
  assert.equal(pointsStableford(5, 4, 1), 2);
  assert.equal(pointsStableford(3, 4, 0), 3);
  assert.equal(pointsStableford(7, 4, 0), 0);
  assert.equal(pointsStableford(9, 4, 0), 0);
});

test("coups reçus : index 20 → 2 coups sur les 2 trous les plus difficiles, 1 ailleurs", () => {
  const recus = coupsRecusCarte(20, trous);
  assert.equal(recus[1], 2);
  assert.equal(recus[2], 2);
  assert.equal(recus[3], 1);
  assert.equal(Object.values(recus).reduce((a, b) => a + b, 0), 20);
});

test("Stableford net : l'index compense, brut : non", () => {
  const scratch = carte("Scratch", 0, () => 4); // 72, 36 points
  const joueur18 = carte("Dix-huit", 18, () => 5); // 90, 36 points net, 18 brut
  const meilleur = carte("Meilleur", 18, (t) => (t === 1 ? 4 : 5)); // 37 points net
  const net = classer([scratch, joueur18, meilleur], trous, "stableford", true);
  assert.deepEqual(net.map((l) => [l.nom, l.points_net, l.rang]), [["Meilleur", 37, 1], ["Dix-huit", 36, 2], ["Scratch", 36, 2]]);
  const brut = classer([scratch, joueur18, meilleur], trous, "stableford", false);
  assert.equal(brut[0].nom, "Scratch");
  assert.equal(brut[0].points_brut, 36);
});

test("départage sur les 9 derniers trous", () => {
  // Même total (36 points), mais A fait mieux sur le retour.
  const a = carte("A", 0, (t) => (t === 1 ? 5 : t === 18 ? 3 : 4));
  const b = carte("B", 0, (t) => (t === 1 ? 3 : t === 18 ? 5 : 4));
  const r = classer([b, a], trous, "stableford", true);
  assert.deepEqual(r.map((l) => [l.nom, l.rang]), [["A", 1], ["B", 2]]);
});

test("stroke play net et cartes incomplètes", () => {
  const a = carte("A", 10, () => 5); // 90 − 10 = 80
  const b = carte("B", 20, () => 5); // 90 − 20 = 70
  const c: CarteJoueur = { ...carte("C", 0, () => 4), scores: { 1: 4, 2: 4 } };
  const r = classer([a, b, c], trous, "stroke_net", true);
  assert.deepEqual(r.map((l) => [l.nom, l.net, l.rang, l.complete]), [["B", 70, 1, true], ["A", 80, 2, true], ["C", -0 + 8, null, false]]);
});

test("scramble à 2 : le handicap d'équipe se retire du total des coups", () => {
  const a = { ...carte("A / B", 7, () => 4), equipe: true }; // 72 − 7 = 65
  const b = { ...carte("C / D", 3, (t) => (t <= 3 ? 3 : 4)), equipe: true }; // 69 − 3 = 66
  assert.deepEqual(classer([b, a], trous, "scramble_2", true).map((l) => [l.nom, l.net, l.rang]), [["A / B", 65, 1], ["C / D", 66, 2]]);
  assert.deepEqual(classer([b, a], trous, "scramble_2", false).map((l) => [l.nom, l.brut, l.rang]), [["C / D", 69, 1], ["A / B", 72, 2]]);
});
