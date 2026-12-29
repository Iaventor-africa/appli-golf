import assert from "node:assert/strict";
import { test } from "node:test";
import { tarifsAMontrer, type TarifJeu } from "./tarifs-jeu.ts";

const t = (saison: number, rubrique: TarifJeu["rubrique"], montant: number): TarifJeu => ({ saison, rubrique, libelle: "x", montant });

test("tarifs de jeu : saison en cours, regroupés dans l'ordre des rubriques", () => {
  const r = tarifsAMontrer([t(2026, "caddie", 1), t(2026, "green_fee", 2), t(2025, "green_fee", 3)], 2026);
  assert.equal(r?.saison, 2026);
  assert.deepEqual(r?.parRubrique.map(([n, l]) => [n, l.map((x) => x.montant)]), [["green_fee", [2]], ["caddie", [1]]]);
});

test("tarifs de jeu : derniers connus si la saison n'est pas saisie, jamais ceux à venir", () => {
  assert.equal(tarifsAMontrer([t(2026, "practice", 1)], 2027)?.saison, 2026);
  assert.equal(tarifsAMontrer([t(2027, "practice", 1)], 2026), null);
  assert.equal(tarifsAMontrer([], 2026), null);
});
