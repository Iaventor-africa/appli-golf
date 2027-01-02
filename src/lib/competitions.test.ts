import { test } from "node:test";
import assert from "node:assert/strict";
import { classer, coupsRecusCarte, libelleFormule, pointsStableford, type CarteJoueur, type Trou, lireHandicap } from "./competitions.ts";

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

test("cross de 5 trous, sans index : classement brut, départage sur les derniers trous", () => {
  const cross: Trou[] = [4, 5, 6, 5, 6].map((par, i) => ({ numero: i + 1, par, ordre_difficulte: i + 1 }));
  const c = (nom: string, coups: number[]): CarteJoueur => ({
    inscription_id: nom, nom, index_jeu: 0, statut_carte: "validee", scores: Object.fromEntries(coups.map((n, i) => [i + 1, n])),
  });
  const r = classer([c("A", [4, 5, 6, 5, 7]), c("B", [5, 5, 6, 5, 6]), c("C", [4, 5, 6, 5, 6])], cross, "stroke_net", false);
  assert.deepEqual(r.map((l) => [l.nom, l.brut, l.rang]), [["C", 26, 1], ["B", 27, 2], ["A", 27, 3]]);
  assert.equal(libelleFormule("stroke_net", 0), "Stroke play brut");
  assert.equal(libelleFormule("stroke_net", 100), "Stroke play net");
});

test("parcours spécial en net : l'index se retire du total, sans coups reçus par trou", () => {
  const cross: Trou[] = [4, 5, 6, 5, 6].map((par, i) => ({ numero: i + 1, par, ordre_difficulte: i + 1 }));
  const c = (nom: string, index_jeu: number, coups: number[]): CarteJoueur => ({
    inscription_id: nom, nom, index_jeu, statut_carte: "validee", scores: Object.fromEntries(coups.map((n, i) => [i + 1, n])),
  });
  const r = classer([c("A", 2, [5, 5, 6, 5, 7]), c("B", 7, [6, 6, 7, 6, 7])], cross, "stroke_net", true);
  assert.deepEqual(r.map((l) => [l.nom, l.brut, l.net, l.rang]), [["B", 32, 25, 1], ["A", 28, 26, 2]]);
  assert.deepEqual(Object.values(coupsRecusCarte(7, cross, "stroke_net")), [0, 0, 0, 0, 0]);
});

test("handicap tapé à la main : virgule, vide, valeurs refusées", () => {
  assert.deepEqual(["12,4", "0", "54", " ", "55", "54,5", "abc", "-2", "12,45"].map(lireHandicap), [12.4, 0, 54, null, undefined, undefined, undefined, undefined, undefined]);
});
