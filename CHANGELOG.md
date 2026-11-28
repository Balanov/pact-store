# Changelog

## 0.1.0 — 2026-11-28

First release.

- Four PACT operations over HTTP: `/quote`, `/consent`, `/commit`, `/receipt`, plus
  `/trail` and `/.well-known/pact.json`.
- Canonical JSON and SHA-256 digests, byte-compatible with the PACT reference implementation.
- Chained steps via `prev_digest`.
- Idempotency enforced by the store: one key, one commit.
- Optional HMAC-SHA256 consent signature.
- Browser demo that runs the whole loop client-side, plus a self-contained static copy in `app/`.
- Nine tests, including parity against the reference vectors.
- Node.js 20+, zero runtime dependencies, MIT.
