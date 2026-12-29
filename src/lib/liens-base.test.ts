import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

// adhesions pointe deux fois vers joueurs (joueur_id et titulaire_id) : sans le nom du lien,
// Supabase refuse la lecture et la page plante.
test("toute lecture d'adhesions avec joueurs nomme le lien joueur_id", () => {
  const fichiers = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"));
  const fautes = fichiers.filter((f) =>
    /from\("adhesions"\)\s*\.select\("[^"]*\bjoueurs\(/.test(readFileSync(`src/${f}`, "utf8")));
  assert.deepEqual(fautes, []);
});
