import test from "node:test";
import assert from "node:assert/strict";
import { buildResultText, nextPassword, parseAccounts } from "../desktop/rotator.js";

test("nextPassword appends 1", () => {
  assert.equal(nextPassword("Abc9"), "Abc91");
});

test("parseAccounts supports labelled and csv formats", () => {
  assert.deepEqual(
    parseAccounts([
      "Email: one@example.com Pass: OldPass1",
      "Username: two@example.com Password: Another Pass",
      "three@example.com, ThirdPass1"
    ].join("\n")),
    [
      { email: "one@example.com", password: "OldPass1", newPassword: "OldPass11" },
      { email: "two@example.com", password: "Another Pass", newPassword: "Another Pass1" },
      { email: "three@example.com", password: "ThirdPass1", newPassword: "ThirdPass11" }
    ]
  );
});

test("parseAccounts rejects malformed lines", () => {
  assert.throws(() => parseAccounts("badline"), /Could not parse this line/);
});

test("buildResultText includes only successful accounts once", () => {
  assert.equal(
    buildResultText([
      { email: "one@example.com", newPassword: "One1", status: "DONE" },
      { email: "skip@example.com", newPassword: "Skip1", status: "SKIPPED: password was not changed" },
      { email: "two@example.com", newPassword: "Two1", status: "FAILED: login" }
    ]),
    Array.from({ length: 5 }, () => "Email: one@example.com Password: One1").join("\n")
  );
});
