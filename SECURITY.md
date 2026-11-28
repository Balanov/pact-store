# Security policy

## Reporting

Report a vulnerability privately through GitHub's security advisory form for this repository.

## Threat model

PACT-STORE is a local demonstration server. It holds no credentials, moves no money, talks to no
payment provider and writes nothing outside its working directory unless you point `--out` at a
file. It listens on 127.0.0.1 only.

## Known boundaries

- The store is a simulation. A receipt is not proof of settlement.
- `approver` is an opaque identifier, not an identity claim.
- A consent signature authenticates content, not a person.
- There is no transport security in the demo; do not expose it to a network.

## Guidance for anyone embedding it

- Bind to loopback.
- Do not treat a `receipt` response as settlement.
- Reject on unknown step kinds and on policy violations rather than repairing them.
