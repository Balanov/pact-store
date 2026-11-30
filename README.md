<div align="center">
  <img src="docs/readme/poster.webp" alt="A receipt sheet with four chained hash tiles: a receipt is not proof, the chain is" width="100%">
  <p><a href="https://github.com/Balanov/pact-store/actions/workflows/ci.yml"><img src="https://github.com/Balanov/pact-store/actions/workflows/ci.yml/badge.svg" alt="CI"></a> <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="MIT license"></a> <a href="https://github.com/Balanov/pact-store"><img src="https://img.shields.io/github/stars/Balanov/pact-store?style=flat-square&label=stars" alt="Stars"></a> <a href="https://www.npmjs.com/package/pact-store"><img src="https://img.shields.io/npm/v/pact-store.svg" alt="npm"></a></p>
  <p><strong>The reference merchant for PACT.</strong></p>
  <p>four operations · zero dependencies · browser demo · MIT</p>
  <p>
    <a href="#run">Run</a> ·
    <a href="#endpoints">Endpoints</a> ·
    <a href="#demo">Demo</a> ·
    <a href="#boundaries">Boundaries</a> ·
    <a href="README_RU.md">Русский</a>
  </p>
</div>

A merchant that speaks PACT, in one file, with nothing installed. Quote, consent, commit,
receipt, all hashed and chained, so you can see the whole loop and then break it on purpose.

PACT here means Protocol for Agent-initiated Commerce Transactions - the format in [github.com/Balanov/pact](https://github.com/Balanov/pact), not the unrelated PACT by openpactprotocol.

## Run

```bash
npm i -g pact-store

pact-store serve      # http://127.0.0.1:8787
pact-store demo       # offline, writes examples/trail.json
```

Or run it from a clone, with no install step at all:

```bash
git clone https://github.com/Balanov/pact-store
cd pact-store

node pact-store.mjs serve      # http://127.0.0.1:8787
node pact-store.mjs demo       # offline, writes examples/trail.json
node --test test/store.test.mjs
```

Node.js 20+. No dependencies.

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/.well-known/pact.json` | discovery: version, merchant, endpoints |
| POST | `/quote` | returns an offer and its digest |
| POST | `/consent` | approves exactly one offer digest |
| POST | `/commit` | commits once, guarded by the idempotency key |
| POST | `/receipt` | settles the commit, returns a receipt |
| POST | `/trail` | returns the chained trail |
| GET | `/health` | liveness |
| GET | `/openapi.json` | OpenAPI 3.1 description of this surface |

Errors are explicit: `unknown_offer`, `missing_consent`, `consent_not_bound_to_offer`. The store
refuses instead of guessing.

## Demo

`node pact-store.mjs serve` then open `http://127.0.0.1:8787/`. The page walks the four steps,
shows every digest, and tells you whether the chain verified. It runs client side, so nothing
leaves the machine.

`app/index.html` also works on its own, opened straight from disk.

## Boundaries

Simulated. No payment rail, no card handling, no identity, no authorisation of the human payer, no
refunds, no delivery, no registry, no account, no telemetry, no hosted service. The money never
moves.

- A receipt is not proof of settlement.
- An approver is an opaque identifier, not an identity claim.
- The consent signature authenticates content, not a person.

## Related

- [PACT](https://github.com/Balanov/pact) - the format and the spec.
- [attest](https://github.com/Balanov/attest) - independent Go verifier.
- [pact-conformance](https://github.com/Balanov/pact-conformance) - verify a trail in CI.
- [awesome-pact](https://github.com/Balanov/awesome-pact) - implementations and adapters.

## Related projects

- [readiness-probe](https://github.com/Balanov/readiness-probe) - measures what an AI shopping agent can actually read from a storefront.
- [latch](https://github.com/Balanov/latch) - one tiny HTTPS contract between any agent and any service.
- [equal](https://github.com/Balanov/equal) - turns real API traffic into a local sandbox and an OpenAPI spec.
- [agent-roi](https://github.com/Balanov/agent-roi) - an open ROI calculator for agentic automation.

- [balanov.pro](https://balanov.pro/ai-agent-platform/) - the wider ecosystem: practical pages on AI agents, contracts and verification (in Russian).

## License

MIT. See [LICENSE](LICENSE). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).
