import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  chain,
  commit,
  consent,
  makeStore,
  offerTotal,
  quote,
  receipt,
  stepDigest,
  trailOf,
} from "../pact-store.mjs";
import { canonical, digest, sign, verifySignature } from "../lib/canonical.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

function run(store) {
  const offered = quote(store, {
    currency: "EUR",
    items: [{ sku: "KB-87", qty: 2, unit_price: 129, name: "Keyboard" }],
  });
  const approved = consent(store, { offer_digest: offered.offer_digest, approver: "user:local" });
  const committed = commit(store, {
    offer_digest: offered.offer_digest,
    consent_digest: approved.consent_digest,
    idempotency_key: "idem-1",
  });
  const settled = receipt(store, { commit_digest: committed.commit_digest });
  return { offered, approved, committed, settled };
}

test("the canonical encoding sorts keys and drops whitespace", () => {
  assert.equal(canonical({ b: 1, a: 2 }), '{"a":2,"b":1}');
  assert.equal(canonical({ a: [3, { y: 1, x: 2 }] }), '{"a":[3,{"x":2,"y":1}]}');
});

test("a digest is the sha256 of the canonical form", () => {
  assert.equal(digest({ a: 1 }), digest({ a: 1 }));
  assert.notEqual(digest({ a: 1 }), digest({ a: 2 }));
  assert.match(digest({ a: 1 }), /^sha256:[0-9a-f]{64}$/);
});

test("the full loop produces a chained trail", () => {
  const store = makeStore({ merchant: "https://store.test" });
  const parts = run(store);
  assert.equal(parts.offered.kind, "offer");
  assert.equal(parts.approved.offer_digest, parts.offered.offer_digest);
  assert.equal(parts.committed.consent_digest, parts.approved.consent_digest);
  assert.equal(parts.settled.commit_digest, parts.committed.commit_digest);
  assert.equal(parts.settled.settled_amount, offerTotal(parts.offered));
  const trail = trailOf(store, [
    parts.offered.offer_digest,
    parts.approved.consent_digest,
    parts.committed.commit_digest,
    parts.settled.receipt_digest,
  ]);
  assert.equal(trail.steps.length, 4);
  let prev = null;
  for (const step of trail.steps) {
    const d = stepDigest(step);
    assert.equal(step.prev_digest, prev);
    prev = d;
  }
});

test("an idempotency key is honoured exactly once", () => {
  const store = makeStore();
  const offered = quote(store, { items: [{ sku: "A", qty: 1, unit_price: 10 }] });
  const approved = consent(store, { offer_digest: offered.offer_digest });
  const first = commit(store, {
    offer_digest: offered.offer_digest,
    consent_digest: approved.consent_digest,
    idempotency_key: "idem-same",
  });
  const second = commit(store, {
    offer_digest: offered.offer_digest,
    consent_digest: approved.consent_digest,
    idempotency_key: "idem-same",
  });
  assert.equal(first.commit_digest, second.commit_digest);
});

test("a commit without a consent is refused", () => {
  const store = makeStore();
  const offered = quote(store, { items: [{ sku: "A", qty: 1, unit_price: 10 }] });
  const result = commit(store, { offer_digest: offered.offer_digest, consent_digest: "sha256:deadbeef" });
  assert.equal(result.error, "missing_consent");
});

test("a consent for another offer does not authorise the commit", () => {
  const store = makeStore();
  const offered = quote(store, { items: [{ sku: "A", qty: 1, unit_price: 10 }] });
  const other = quote(store, { items: [{ sku: "A", qty: 9, unit_price: 10 }] });
  const approved = consent(store, { offer_digest: other.offer_digest });
  const result = commit(store, {
    offer_digest: offered.offer_digest,
    consent_digest: approved.consent_digest,
  });
  assert.equal(result.error, "consent_not_bound_to_offer");
});

test("a signed consent verifies with the right secret only", () => {
  const store = makeStore({ secret: "s3cret" });
  const offered = quote(store, { items: [{ sku: "A", qty: 1, unit_price: 10 }] });
  const approved = consent(store, { offer_digest: offered.offer_digest, approver: "user:local" });
  assert.ok(approved.signature.startsWith("hmac-sha256:"));
  const body = { ...approved };
  delete body.consent_digest;
  delete body.prev_digest;
  delete body.signature;
  assert.equal(verifySignature(body, approved.signature, "s3cret"), true);
  assert.equal(verifySignature(body, approved.signature, "wrong"), false);
});

test("chaining is deterministic", () => {
  const step = { kind: "offer", merchant: "m", currency: "EUR", items: [] };
  const a = chain([{ ...step }]);
  const b = chain([{ ...step }]);
  assert.equal(a[0].prev_digest, null);
  assert.equal(a[0].offer_digest, b[0].offer_digest);
});

test("the reference vectors agree with this implementation byte for byte", () => {
  const dir = join(HERE, "..", "vectors");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  assert.ok(files.length >= 5, "expected the reference vectors");
  const own = { offer: "offer_digest", consent: "consent_digest", commit: "commit_digest", receipt: "receipt_digest" };
  let checked = 0;
  let tamperedSeen = false;
  for (const name of files) {
    const vector = JSON.parse(readFileSync(join(dir, name), "utf8"));
    for (const step of vector.trail.steps) {
      const recomputed = stepDigest(step);
      const stored = step[own[step.kind]];
      if (name === "tampered.json") {
        if (step.kind === "receipt") {
          assert.notEqual(recomputed, stored, "the tampered vector must not verify");
          tamperedSeen = true;
        }
        continue;
      }
      assert.equal(recomputed, stored, "digest mismatch in " + name);
      checked += 1;
    }
  }
  assert.ok(checked >= 12, "expected the untouched vectors to be checked");
  assert.ok(tamperedSeen, "expected the tampered vector to be detected");
});
