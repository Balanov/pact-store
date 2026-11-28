// Canonical JSON and content digests for the PACT wire format.
//
// The canonical encoding is defined by the PACT specification and is shared
// byte for byte with every other implementation. See:
// https://github.com/Balanov/pact/blob/main/SPEC.md
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function canonical(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
}

export function digest(value) {
  return "sha256:" + createHash("sha256").update(canonical(value), "utf8").digest("hex");
}

export function sign(body, secret) {
  return "hmac-sha256:" + createHmac("sha256", secret).update(canonical(body), "utf8").digest("hex");
}

export function verifySignature(body, signature, secret) {
  if (!signature) return false;
  const a = Buffer.from(sign(body, secret));
  const b = Buffer.from(String(signature));
  return a.length === b.length && timingSafeEqual(a, b);
}
