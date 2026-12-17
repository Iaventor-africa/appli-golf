import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculerIndex,
  coupsRecusParTrou,
  differentiel,
  indexDeJeu,
  nbCartesRetenues,
  scoreBrutAjuste,
} from "./index-club.ts";

const ordre = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
const pars = Array(18).fill(4);

test("coups reçus : 18 donne un coup par trou, 20 en donne deux sur les deux trous les plus difficiles", () => {
  assert.deepEqual(coupsRecusParTrou(18, ordre), Array(18).fill(1));
  const c = coupsRecusParTrou(20, ordre);
  assert.equal(c[0], 2);
  assert.equal(c[1], 2);
  assert.equal(c[2], 1);
  assert.equal(c.reduce((a, b) => a + b, 0), 20);
});

test("score ajusté : un 12 sur un par 4 avec un coup reçu est ramené à 7", () => {
  const scores = [12, ...Array(17).fill(5)];
  assert.equal(scoreBrutAjuste(scores, pars, Array(18).fill(1)), 7 + 17 * 5);
});

test("différentiel : brut ajusté moins par, doublé sur 9 trous", () => {
  assert.equal(differentiel(92, 72, 18), 20);
  assert.equal(differentiel(46, 36, 9), 20);
});

test("exemple de la spécification : index 18, 34 points Stableford, différentiel 20", () => {
  // 34 points avec 18 coups reçus sur un par 72 = 92 coups bruts
  assert.equal(differentiel(72 + 18 + (36 - 34), 72, 18), 20);
});

test("barème du nombre de cartes retenues", () => {
  assert.deepEqual(
    [0, 2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 16, 17, 18, 19, 20, 35].map(nbCartesRetenues),
    [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 8],
  );
});

test("index : null avant 3 cartes, meilleur différentiel de 3 à 5", () => {
  assert.equal(calculerIndex([20, 22]), null);
  assert.equal(calculerIndex([25, 19, 22]), 19);
});

test("index : moyenne des 8 meilleurs des 20 dernières cartes, les plus anciennes sont ignorées", () => {
  const vingt = [10, 11, 12, 13, 14, 15, 16, 17, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
  assert.equal(calculerIndex(vingt), 13.5);
  // les trois 0 sortent de la fenêtre : (13+14+15+16+17+30+30+30) / 8 = 20,625
  assert.equal(calculerIndex([0, 0, 0, ...vingt.slice(3), 30, 30, 30]), 20.6);
});

test("index : arrondi à 0,1, plafonné à 54 et à plancher + 5", () => {
  assert.equal(calculerIndex([10, 11, 30, 30, 30, 30]), 10.5);
  assert.equal(calculerIndex([70, 80, 90]), 54);
  assert.equal(calculerIndex([30, 31, 32], 20), 25);
});

test("index de jeu : arrondi à l'entier puis pourcentage", () => {
  assert.equal(indexDeJeu(18.4), 18);
  assert.equal(indexDeJeu(18.5), 19);
  assert.equal(indexDeJeu(20, 85), 17);
});
