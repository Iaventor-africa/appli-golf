import { test } from "node:test";
import assert from "node:assert/strict";
import { aRoleDansClub, adresseDeConnexion, cheminDeRetour, libelleCompte, rolesDansClub, type RoleDansClub } from "./roles.ts";

const NKOABE = "11111111-1111-1111-1111-111111111111";
const YAOUNDE = "22222222-2222-2222-2222-222222222222";

const accueilNkoabe: RoleDansClub[] = [{ club_id: NKOABE, role: "accueil" }];

test("un rôle dans un club n'ouvre rien dans l'autre club", () => {
  assert.equal(aRoleDansClub(accueilNkoabe, NKOABE), true);
  assert.equal(aRoleDansClub(accueilNkoabe, YAOUNDE), false);
});

test("l'accueil n'a pas accès à l'espace administrateur", () => {
  assert.equal(aRoleDansClub(accueilNkoabe, NKOABE, ["admin"]), false);
  assert.equal(aRoleDansClub(accueilNkoabe, NKOABE, ["accueil", "admin"]), true);
});

test("un joueur sans rôle n'est pas du personnel", () => {
  assert.equal(aRoleDansClub([], NKOABE), false);
});

test("les rôles d'un club sont listés du plus élevé au plus courant, sans ceux de l'autre club", () => {
  const roles: RoleDansClub[] = [
    { club_id: NKOABE, role: "accueil" },
    { club_id: YAOUNDE, role: "comite" },
    { club_id: NKOABE, role: "admin" },
  ];
  assert.deepEqual(rolesDansClub(roles, NKOABE), ["admin", "accueil"]);
});

test("le retour après connexion refuse les adresses externes", () => {
  assert.equal(cheminDeRetour("/club/abc"), "/club/abc");
  assert.equal(cheminDeRetour("/reserver?club=c1&jour=2026-12-31"), "/reserver?club=c1&jour=2026-12-31");
  assert.equal(cheminDeRetour("//exemple.com"), "/compte");
  assert.equal(cheminDeRetour("https://exemple.com"), "/compte");
  assert.equal(cheminDeRetour("/\\exemple.com"), "/compte");
  assert.equal(cheminDeRetour("/\t/exemple.com"), "/compte");
  assert.equal(cheminDeRetour(null), "/compte");
});

test("un identifiant sans @ devient une adresse de connexion, un e-mail reste tel quel", () => {
  assert.equal(adresseDeConnexion(" AccueilYde "), "accueilyde@appligolf.test");
  assert.equal(adresseDeConnexion("Jean@Exemple.cm"), "jean@exemple.cm");
});

test("le compte à identifiant s'affiche sans le domaine technique", () => {
  assert.equal(libelleCompte("starteryde@appligolf.test"), "starteryde");
  assert.equal(libelleCompte("jean@exemple.cm"), "jean@exemple.cm");
  assert.equal(libelleCompte(null), null);
});

test("le starter fait partie du personnel mais n'est pas administrateur", () => {
  const roles: RoleDansClub[] = [{ club_id: NKOABE, role: "starter" }];
  assert.equal(aRoleDansClub(roles, NKOABE), true);
  assert.equal(aRoleDansClub(roles, NKOABE, ["admin"]), false);
});
