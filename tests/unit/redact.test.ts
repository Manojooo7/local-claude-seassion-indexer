import { test } from "vitest";
import assert from "node:assert/strict";
import { redact } from "../../lib/redact";

test("masks common secret formats", () => {
  const cases: [string, RegExp][] = [
    ["key sk-ant-api03-abcdefghijklmnopqrstuv", /sk-ant-•••/],
    ["ghp_abcdefghijklmnopqrstuvwxyz0123", /gh•_•••/],
    ["AKIAABCDEFGHIJKLMNOP", /AKIA•••/],
    ["export API_KEY=\"abc123xyz\"", /API_KEY="•••"/],
    ["postgres://me:hunter22@db:5432/app", /me:•••@db/],
    ["-----BEGIN RSA PRIVATE KEY-----\nMIIE\n-----END RSA PRIVATE KEY-----", /<private key •••>/],
  ];
  for (const [input, expected] of cases) {
    const out = redact(input);
    assert.match(out, expected, input);
  }
  assert.doesNotMatch(redact("postgres://me:hunter22@db"), /hunter22/);
});

test("masks a secret value cut short by a search snippet", () => {
  assert.equal(redact("STRIPE_SECRET_KEY=sk…"), "STRIPE_SECRET_KEY=•••…");
});

test("leaves ordinary text alone", () => {
  for (const t of ["normal text with key=value", "token count is high", "see https://example.com/a:b"]) {
    assert.equal(redact(t), t);
  }
});
