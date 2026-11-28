<div align="center">
  <img src="docs/readme/hero.png" alt="PACT-STORE: a reference merchant - run the loop locally, then break it on purpose" width="100%">
</div>

<div align="center">
  <h1>PACT-STORE</h1>
  <p><strong>A reference merchant for the PACT wire format.</strong></p>
  <p>four operations · canonical JSON · chained digests · browser demo in 30 seconds</p>
  <p>
    <a href="#run">Run</a> ·
    <a href="#endpoints">Endpoints</a> ·
    <a href="#demo">Browser demo</a> ·
    <a href="https://github.com/Balanov/pact">PACT format</a> ·
    <a href="README_RU.md">Русский</a>
  </p>
</div>

<div align="center">
  <p><strong>A receipt is not proof. The chain is.</strong></p>
</div>

Most formats are documented. Few are <em>runnable</em>. This is a merchant that implements
[PACT](https://github.com/Balanov/pact) end to end, in one file, with no dependencies — so you can
see the whole loop, break it, and copy the code into your own stack.

It moves no money. It is a format demo, and it says so in every response.

## Run

Node.js 20+. No install, no dependencies, no account.

```bash
git clone https://github.com/Balanov/pact-store
cd pact-store

node pact-store.mjs serve
# -> PACT store listening on http://127.0.0.1:8787
# -> Browser demo: http://127.0.0.1:8787/

node pact-store.mjs demo --out examples/trail.json
node --test test/store.test.mjs
```

## The loop

```text
POST /quote     exact offer + offer_digest       no effects
POST /consent   approval bound to that digest     no effects
POST /commit    offer_digest + consent_digest    one effect, exactly once
POST /receipt   reference + settled amount       evidence, not proof
```

Each step is hashed and carries `prev_digest`, the digest of the step before it. Change one amount
anywhere in the trail and the chain stops verifying.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/.well-known/pact.json` | discovery: version, merchant, endpoints |
| POST | `/quote` | returns an offer and its digest |
| POST | `/consent` | approves exactly one offer digest |
| POST | `/commit` | commits once, guarded by an idempotency key |
| POST | `/receipt` | settles the commit and returns a receipt |
| POST | `/trail` | returns the chained trail for a set of digests |
| GET | `/health` | liveness |

Errors are explicit and machine-readable: `unknown_offer`, `missing_consent`,
`consent_not_bound_to_offer`. The store refuses rather than guesses.

## Browser demo

`node pact-store.mjs serve` and open `http://127.0.0.1:8787/`. The page runs the whole loop in
your browser, shows every digest, and tells you whether the chain verified. Nothing leaves the
machine: the page is self-contained and the store is local.

There is also a static copy of the demo under `app/` — open `app/index.html` directly and it works
without a server.

## Why a reference implementation exists

A format is only real when somebody else can implement it without reading the author's head. This
store is that check: it is written to be copied. The canonical encoding is the only subtle part,
and the reference vectors from [PACT](https://github.com/Balanov/pact) are copied verbatim into
`vectors/` so any implementation can be checked against the same evidence.

```bash
node --test test/store.test.mjs
```

## Boundaries

This store is a simulation. It has no payment rail, no card handling, no identity, no
authorisation of a human payer, no refunds, no delivery, no registry, no account, no telemetry and
no hosted service. The money never moves.

- A receipt is **not** proof of settlement.
- A `provider_assertion` is a reference to evidence held elsewhere, not that evidence.
- A digest binds content, **not a person**.
- An `approver` is an opaque identifier chosen by the payer, not an identity claim.

## Related

- [PACT](https://github.com/Balanov/pact) — the format, the reference CLI and the vectors.
- [attest](https://github.com/Balanov/attest) — independent Go verifier, offline, fail-closed.

- [pact-conformance](https://github.com/Balanov/pact-conformance) — a GitHub Action that verifies a payment trail in CI and ships a badge.
- [awesome-pact](https://github.com/Balanov/awesome-pact) — implementations, merchants, adapters and writing about verifiable agent payments. Add yours in one line.
- [LATCH](https://github.com/Balanov/latch) — the same four-step shape for calls that move no money.

## License

MIT. See [LICENSE](LICENSE). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).
