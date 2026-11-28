# PACT-STORE contributor contract

## Commands

- Run tests: `npm test`
- Run the demo: `npm run demo`
- Start the store: `npm run serve`
- Open the browser demo: `http://127.0.0.1:8787/`

## Engineering rules

- Node.js 20+ only; runtime dependencies must remain zero.
- Keep the server, the store and the CLI in `pact-store.mjs` unless a measured constraint forces a split.
- The canonical encoding must stay byte-compatible with the PACT reference implementation.
  `lib/canonical.mjs` and `test/store.test.mjs` exist to prove that, not to decorate it.
- The store refuses rather than guesses: unknown offer, missing consent and unbound consent are
  explicit errors.
- Idempotency is enforced by the store, not by the caller.
- Never claim the demo moves money, settles anything or proves delivery.
- Update `vectors/` and `test/` together. The vectors are copied from PACT unmodified.

## Pull requests

Run `npm test` before submitting. Security reports follow `SECURITY.md`, not public issues.
MIT applies without a CLA.
