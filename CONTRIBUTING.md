# Contributing to PACT-STORE

This is a reference merchant for [PACT](https://github.com/Balanov/pact). The point is that somebody
else can copy it.

## What helps most

1. **A port of the store.** Same four operations in another language or framework. Open a pull
   request adding it, or a link to it.
2. **A real merchant adapter.** A PACT adapter for a payment provider or a storefront platform.
   Keep the simulated path intact and put the real one behind a flag.
3. **A clearer error.** If an error code is ambiguous, propose wording two implementations would
   read the same way.

## What does not help

- Dependencies, build steps, registries or hosted services.
- Changes to the canonical encoding.
- A feature that only makes sense for one payment model.

## Pull requests

```bash
npm test
npm run demo
```

Keep the diff focused and describe the conformance impact.

## License

MIT applies to every file here.
