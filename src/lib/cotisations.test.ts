import { test } from "node:test";
import assert from "node:assert/strict";
import { calculerSolde, cotisationsAMontrer, dateEnLettres, echeanceCotisation, etatAffiche, formaterFCFA, lireMontant, lireSaison, planifierCotisations, saisonCourante } from "./cotisations.ts";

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
  assert.equal(saisonCourante(new Date("2028-06-01")), 2028);
  assert.equal(lireSaison("2028", new Date("2027-06-01")), 2028);
  assert.equal(lireSaison("abc", new Date("2028-06-01")), 2028);
});

test("saison : rien avant 2027, même en décembre 2026", () => {
  assert.equal(saisonCourante(new Date("2026-12-29T12:00:00Z")), 2027);
  assert.equal(lireSaison("2026", new Date("2026-12-29T12:00:00Z")), 2027);
});

test("période de grâce : à régler jusqu'au dernier jour inclus, en retard le lendemain", () => {
  assert.equal(echeanceCotisation(2027, 100, "2027-02-28", "2027-02-28"), "grace");
  assert.equal(echeanceCotisation(2027, 100, "2027-02-28", "2027-03-01"), "retard");
  assert.equal(echeanceCotisation(2027, 0, "2027-02-28", "2027-03-01"), null);
  // Sans date, ou pour une autre saison que celle de la date : aucun retard signalé.
  assert.equal(echeanceCotisation(2027, 100, null, "2027-03-01"), null);
  assert.equal(echeanceCotisation(2028, 100, "2027-02-28", "2028-03-01"), null);
  assert.equal(etatAffiche("impayee", "grace").libelle, "À régler");
  assert.equal(etatAffiche("partielle", "grace").libelle, "Partiellement payée");
  assert.equal(etatAffiche("partielle", "retard").libelle, "En retard");
  assert.equal(etatAffiche("impayee", null).libelle, "Impayée");
  assert.equal(dateEnLettres("2027-02-28"), "28 février 2027");
});

test("planification : titulaires au tarif de leur formule, rattachés et suspendus exclus", () => {
  const formules = [{ libelle: "National · seul", montant: 420000 }, { libelle: "National · famille", montant: 680000 }];
  const p = planifierCotisations([
    { joueur_id: "a", statut: "actif", formule: "National · famille", titulaire_id: null },
    { joueur_id: "b", statut: "actif", formule: "National · famille", titulaire_id: "a" },
    { joueur_id: "c", statut: "actif", formule: "National · seul", titulaire_id: null },
    { joueur_id: "d", statut: "suspendu", formule: "National · seul", titulaire_id: null },
    { joueur_id: "e", statut: "actif", formule: null, titulaire_id: null },
    { joueur_id: "f", statut: "actif", formule: "Ancienne formule", titulaire_id: null },
  ], formules);
  assert.deepEqual(p.lignes, [
    { joueur_id: "a", libelle: "National · famille", montant_du: 680000 },
    { joueur_id: "c", libelle: "National · seul", montant_du: 420000 },
  ]);
  assert.deepEqual(p.sansTarif, ["e", "f"]);
  assert.equal(p.rattaches, 1);
});

test("écran du membre : saison en cours et suivantes, et anciennes saisons seulement s'il reste à payer", () => {
  const c = (saison: number, montants: number[]) => ({ saison, montant_du: 100, paiements_cotisation: montants.map((montant) => ({ montant })) });
  const liste = [c(2030, []), c(2029, [100]), c(2028, [100]), c(2027, [100, -100]), c(2026, [])];
  assert.deepEqual(cotisationsAMontrer(liste, 2029).map((x) => x.saison), [2030, 2029, 2027]);
});
