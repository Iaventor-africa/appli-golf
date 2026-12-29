import { test } from "node:test";
import assert from "node:assert/strict";
import { compteSansEmail, refusNouveauMotDePasse, vientDUnLienEmail } from "./mot-de-passe.ts";
import { grouperEquipe, lireRole } from "./roles.ts";

test("le nouveau mot de passe fait 8 caractères et est confirmé", () => {
  assert.match(refusNouveauMotDePasse("court", "court") ?? "", /8 caractères/);
  assert.match(refusNouveauMotDePasse("assez-long", "assez-lent") ?? "", /différents/);
  assert.equal(refusNouveauMotDePasse("assez-long", "assez-long"), null);
});

test("un compte à identifiant n'a pas de boîte e-mail", () => {
  assert.equal(compteSansEmail("accueilyde@appligolf.test"), true);
  assert.equal(compteSansEmail("jean@exemple.cm"), false);
});

test("seul un lien e-mail récent dispense de l'ancien mot de passe", () => {
  assert.equal(vientDUnLienEmail([{ method: "recovery", timestamp: 1000 }], 1200), true);
  assert.equal(vientDUnLienEmail([{ method: "otp", timestamp: 1000 }], 1200), true);
  assert.equal(vientDUnLienEmail([{ method: "recovery", timestamp: 1000 }], 4600), false);
  assert.equal(vientDUnLienEmail([{ method: "password", timestamp: 1000 }], 1200), false);
  assert.equal(vientDUnLienEmail(undefined, 1200), false);
});

test("un rôle inconnu est refusé", () => {
  assert.equal(lireRole("starter"), "starter");
  assert.equal(lireRole("president"), null);
  assert.equal(lireRole("toString"), null);
  assert.equal(lireRole(null), null);
});

test("une personne à deux rôles n'apparaît qu'une fois dans l'équipe", () => {
  const p = { joueur_id: "a", prenom: "Awa", nom: "Essai", compte: null };
  assert.deepEqual(grouperEquipe([{ ...p, role: "accueil" }, { ...p, role: "admin" }]), [{ ...p, roles: ["accueil", "admin"] }]);
});
