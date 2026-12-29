import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ajouterJours, aujourdhui, genererCreneaux, greenFeesARegler, grouperParCreneau, heureActuelle, joursReservables, lireJour,
  libelleDelai, limite18Trous, motifBlocage, parcoursPossibles, peutAnnulerSoiMeme, trousDepart, type LigneFeuille,
} from "./departs.ts";

test("créneaux au pas de l'intervalle, bornes incluses", () => {
  assert.deepEqual(
    genererCreneaux({ heure_premier_depart: "07:00:00", heure_dernier_depart: "07:30:00", intervalle_departs_min: 10 }),
    ["07:00", "07:10", "07:20", "07:30"],
  );
  assert.deepEqual(
    genererCreneaux({ heure_premier_depart: "07:00", heure_dernier_depart: "07:25", intervalle_departs_min: 12 }),
    ["07:00", "07:12", "07:24"],
  );
  assert.deepEqual(genererCreneaux({ heure_premier_depart: "08:00", heure_dernier_depart: "07:00", intervalle_departs_min: 10 }), []);
});

test("dates à l'heure de Douala", () => {
  // 23h30 UTC le 31 = 0h30 le 1er à Douala (UTC+1).
  assert.equal(aujourdhui(new Date("2026-12-31T23:30:00Z")), "2027-01-01");
  assert.equal(heureActuelle(new Date("2026-12-23T06:05:00Z")), "07:05");
  assert.equal(ajouterJours("2026-12-30", 3), "2027-01-02");
  assert.deepEqual(joursReservables("2026-12-23", 2), ["2026-12-23", "2026-12-24", "2026-12-25"]);
});

test("jour lu dans l'adresse", () => {
  assert.equal(lireJour("2026-12-24", "x"), "2026-12-24");
  assert.equal(lireJour("2026-02-30", "x"), "x");
  assert.equal(lireJour("demain", "x"), "x");
  assert.equal(lireJour(undefined, "x"), "x");
});

test("annulation libre jusqu'à la veille", () => {
  // Départ à 09:00, délai d'une heure.
  assert.equal(peutAnnulerSoiMeme("2026-12-24", "09:00:00", "2026-12-24", "07:59", 60), true);
  assert.equal(peutAnnulerSoiMeme("2026-12-24", "09:00:00", "2026-12-24", "08:00", 60), true);
  assert.equal(peutAnnulerSoiMeme("2026-12-24", "09:00:00", "2026-12-24", "08:01", 60), false);
  // Veille au soir pour un départ matinal, et passage de minuit.
  assert.equal(peutAnnulerSoiMeme("2026-12-25", "07:00", "2026-12-24", "23:30", 60), true);
  assert.equal(peutAnnulerSoiMeme("2026-12-25", "00:30", "2026-12-24", "23:45", 60), false);
  assert.equal(peutAnnulerSoiMeme("2026-12-24", "09:00", "2026-12-24", "09:00", 0), true);
});

test("regroupement par créneau et blocages", () => {
  const l = (heure: string, nom: string): LigneFeuille => ({
    reservation_id: nom, heure, trou_depart: 1, nb_trous: 18, joueur_id: null, nom, statut: "reservee", invite: true, reserve_par_moi: false, est_moi: false, visiteur: false, green_fee_du: null, green_fee_paye: false,
  });
  const g = grouperParCreneau(["07:00", "07:10"], [l("07:10:00", "A"), l("07:10:00", "B")]);
  assert.deepEqual([...g.keys()], ["07:00", "07:10"]);
  assert.deepEqual(g.get("07:10")!.map((x) => x.nom), ["A", "B"]);
  const blocages = [{ heure_debut: "08:00:00", heure_fin: "09:00:00", motif: "Compétition" }];
  assert.equal(motifBlocage("08:30", blocages), "Compétition");
  assert.equal(motifBlocage("09:10", blocages), null);
});

test("délai d'annulation lisible et trous de départ", () => {
  assert.equal(libelleDelai(60), "1 h");
  assert.equal(libelleDelai(30), "30 min");
  assert.equal(libelleDelai(90), "1 h 30");
  assert.deepEqual(trousDepart(true), [1, 10]);
  assert.deepEqual(trousDepart(false), [1]);
});

test("9 ou 18 trous selon l'heure limite des 18 trous", () => {
  assert.equal(limite18Trous({ heure_dernier_depart: "17:00:00", heure_dernier_depart_18: null }), "17:00");
  assert.equal(limite18Trous({ heure_dernier_depart: "17:00:00", heure_dernier_depart_18: "15:30:00" }), "15:30");
  assert.deepEqual(parcoursPossibles("15:30", "15:30"), [18, 9]);
  assert.deepEqual(parcoursPossibles("15:40:00", "15:30"), [9]);
});

test("green fees à régler : ni les payés, ni les absents, ni les membres", () => {
  const l = (statut: LigneFeuille["statut"], green_fee_du: number | null, green_fee_paye = false) => ({ statut, green_fee_du, green_fee_paye });
  assert.equal(greenFeesARegler([l("reservee", 25000), l("arrivee", 30000), l("arrivee", 25000, true), l("absente", 25000), l("reservee", null)]), 55000);
});
