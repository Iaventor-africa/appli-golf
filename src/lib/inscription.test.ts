import { test } from "node:test";
import assert from "node:assert/strict";
import { messageRefusCompte } from "./inscription.ts";
import { cheminDeRetour } from "./roles.ts";

test("chaque refus de création de compte a un message en français", () => {
  assert.match(messageRefusCompte("weak_password"), /trop simple/);
  assert.match(messageRefusCompte("user_already_exists"), /existe déjà/);
  assert.match(messageRefusCompte("over_email_send_rate_limit"), /Patientez/);
  assert.match(messageRefusCompte("code_inconnu"), /a échoué/);
  assert.match(messageRefusCompte(undefined), /a échoué/);
});

test("le retour garde le club et le jour choisis", () => {
  assert.equal(cheminDeRetour("/reserver?club=c1&jour=2026-12-31"), "/reserver?club=c1&jour=2026-12-31");
});
