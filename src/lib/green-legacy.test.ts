import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const DOSSIER = "public/jeux/green-legacy";

test("les réglages de Green Legacy sont lisibles par l'appli et par le site", () => {
  const r = JSON.parse(readFileSync(`${DOSSIER}/reglages.json`, "utf8"));
  assert.match(r.version, /^\d+\.\d+$/);
  assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(typeof r.annonce.texte, "string");
  assert.match(r.annonce.jusquau, /^(\d{4}-\d{2}-\d{2})?$/);
  assert.equal(typeof r.poubelles.merci, "string");
  for (const f of ["jeu.html", "couverture.png"]) assert.ok(existsSync(`${DOSSIER}/${f}`), f);
});
