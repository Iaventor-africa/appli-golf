import assert from "node:assert/strict";
import { test } from "node:test";
import { identiteClub } from "./identite-club.ts";

test("Yaoundé reçoit son logo et ses couleurs, avec ou sans accent", () => {
  assert.equal(identiteClub("Yaoundé Golf & Country Club").couleurs, "yaounde");
  assert.equal(identiteClub("YAOUNDE GOLF").logo, "/clubs/yaounde-logo.png");
});

test("un club sans logo connu garde une identité neutre", () => {
  assert.deepEqual(identiteClub("Nkoabe Golf Club"), { couleurs: "neutre", logo: null, embleme: null, initiale: "N" });
});
