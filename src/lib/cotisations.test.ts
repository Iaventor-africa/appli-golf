import { test } from "node:test";
import assert from "node:assert/strict";
import { calculerSolde, formaterFCFA, lireMontant, lireSaison, saisonCourante } from "./cotisations.ts";

test("solde : impayée, partielle, payée", () => {
  assert.deepEqual(calculerSolde(150000, []), { paye: 0, reste: 150000, etat: "impayee" });
  assert.deepEqual(calculerSolde(150000, [50000]), { paye: 50000, reste: 100000, etat: "partielle" });
  assert.deepEqual(calculerSolde(150000, [100000, 50000]), { paye: 150000, reste: 0, etat: "payee" });
});

test("solde : un paiement annulé ne compte plus", () => {
  assert.deepEqual(calculerSolde(150000, [150000, -150000]), { paye: 0, reste: 150000, etat: "impayee" });
});

test("solde : une cotisation à 0 est payée", () => {
  assert.equal(calculerSolde(0, []).etat, "payee");
});

test("montants affichés en FCFA avec espaces", () => {
  assert.equal(formaterFCFA(150000), "150 000 FCFA");
  assert.equal(formaterFCFA(1250000), "1 250 000 FCFA");
  assert.equal(formaterFCFA(-20000), "−20 000 FCFA");
  assert.equal(formaterFCFA(0), "0 FCFA");
});

test("lecture des montants saisis", () => {
  assert.equal(lireMontant("150 000"), 150000);
  assert.equal(lireMontant("150.000"), 150000);
  assert.equal(lireMontant("20000 FCFA"), 20000);
  assert.equal(lireMontant("0"), null);
  assert.equal(lireMontant("-5000"), null);
  assert.equal(lireMontant("12,5"), null);
  assert.equal(lireMontant(""), null);
});

test("saison : année de Douala, et valeur d'adresse contrôlée", () => {
  // 31 décembre 23h30 UTC = 1er janvier 0h30 à Douala.
  assert.equal(saisonCourante(new Date("2026-12-31T23:30:00Z")), 2027);
  assert.equal(lireSaison("2026", new Date("2026-06-01")), 2026);
  assert.equal(lireSaison("abc", new Date("2026-06-01")), 2026);
  assert.equal(lireSaison("1990", new Date("2026-06-01")), 2026);
});
