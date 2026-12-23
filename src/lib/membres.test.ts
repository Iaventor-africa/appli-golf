import { test } from "node:test";
import assert from "node:assert/strict";
import { afficherIndex, filtrerMembres, trierMembres, type LigneMembre } from "./membres.ts";

const m = (prenom: string, nom: string, telephone: string | null = null): LigneMembre => ({
  joueur_id: `${prenom}-${nom}`, categorie: "membre", statut: "actif", index_courant: null,
  prenom, nom, telephone, a_un_compte: false,
});

test("tri par nom puis prénom, accents ignorés", () => {
  const tries = trierMembres([m("Zoé", "Étoundi"), m("Ana", "Bello"), m("Ali", "Bello")]);
  assert.deepEqual(tries.map((x) => x.prenom), ["Ali", "Ana", "Zoé"]);
});

test("recherche insensible aux accents, à la casse, et sur le téléphone", () => {
  const liste = [m("Aïcha", "Bello", "+237 600 000 002"), m("Samuel", "Ewondo")];
  assert.equal(filtrerMembres(liste, "aicha").length, 1);
  assert.equal(filtrerMembres(liste, "EWON").length, 1);
  assert.equal(filtrerMembres(liste, "000 002")[0].prenom, "Aïcha");
  assert.equal(filtrerMembres(liste, "  ").length, 2);
});

test("index affiché avec une virgule, tiret si absent", () => {
  assert.equal(afficherIndex(12.4), "12,4");
  assert.equal(afficherIndex(36), "36,0");
  assert.equal(afficherIndex(null), "—");
});
