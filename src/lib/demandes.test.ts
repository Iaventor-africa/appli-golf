import { test } from "node:test";
import assert from "node:assert/strict";
import { dateCourte, demandeAMontrer, fichesProbables, type StatutDemande } from "./demandes.ts";

const f = (id: string, prenom: string, nom: string, telephone: string | null = null) => ({ id, prenom, nom, telephone });

test("fiche probable : même nom sans accents ni casse, même si nom et prénom sont inversés", () => {
  const fiches = [f("1", "Aïcha", "Bello"), f("2", "BELLO", "Aicha"), f("3", "Aïcha", "Mbarga")];
  const ids = fichesProbables({ prenom: "aicha", nom: "bello", telephone: null }, fiches).map((x) => x.id);
  assert.deepEqual(ids, ["1", "2"]);
});

test("fiche probable : même téléphone, avec ou sans indicatif ; un numéro vide ne rapproche personne", () => {
  const fiches = [f("1", "J.P.", "Mbarga", "+237 600 000 001"), f("2", "Autre", "Personne", null)];
  assert.deepEqual(fichesProbables({ prenom: "Jean", nom: "Mbarga", telephone: "600000001" }, fiches).map((x) => x.id), ["1"]);
  assert.deepEqual(fichesProbables({ prenom: "Jean", nom: "Mbarga", telephone: null }, fiches), []);
});

test("demande montrée au joueur : la plus récente, en attente ou refusée", () => {
  const d = (club_id: string, statut: StatutDemande, cree_le: string) => ({ club_id, statut, cree_le });
  const liste = [d("a", "refusee", "2026-12-01"), d("a", "en_attente", "2026-12-05"), d("b", "refusee", "2026-12-01"),
    d("b", "retiree", "2026-12-09"), d("c", "acceptee", "2026-12-01")];
  assert.equal(demandeAMontrer(liste, "a")?.statut, "en_attente");
  assert.equal(demandeAMontrer(liste, "b"), null);
  assert.equal(demandeAMontrer(liste, "c"), null);
});

test("date à l'heure de Douala", () => {
  assert.equal(dateCourte("2026-12-28T23:30:00Z"), "29 déc. 2026");
});
