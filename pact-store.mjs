#!/usr/bin/env node
/**
 * PACT-STORE — a reference merchant for the PACT wire format.
 *
 * Four operations, canonical JSON, content digests, one chained trail.
 * Zero runtime dependencies. Node.js 20+.
 *
 * MIT.
 */
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { canonical, digest, sign, verifySignature } from "./lib/canonical.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const VERSION = "0.1.0";
const OWN_DIGEST_KEY = {
  offer: "offer_digest",
  consent: "consent_digest",
  commit: "commit_digest",
  receipt: "receipt_digest",
};

/* ------------------------------------------------------------------ model */

export function makeStore(options = {}) {
  const state = {
    offers: new Map(),
    consents: new Map(),
    commits: new Map(),
    receipts: new Map(),
    idempotency: new Map(),
    secret: options.secret || null,
    merchant: options.merchant || "https://store.pact.local",
  };
  return state;
}

export function offerBody(input) {
  return {
    kind: "offer",
    merchant: input.merchant,
    currency: input.currency || "EUR",
    items: (input.items || []).map((i) => ({
      sku: i.sku,
      qty: Number(i.qty),
      unit_price: Number(i.unit_price),
      name: i.name ?? null,
    })),
    expires_at: input.expires_at || null,
    idempotency_key: input.idempotency_key || null,
    created_at: input.created_at || new Date().toISOString(),
  };
}

export function consentBody(input) {
  return {
    kind: "consent",
    offer_digest: input.offer_digest,
    approver: input.approver || null,
    decided_at: input.decided_at || new Date().toISOString(),
    scope: "commit",
  };
}

export function commitBody(input) {
  return {
    kind: "commit",
    offer_digest: input.offer_digest,
    consent_digest: input.consent_digest,
    idempotency_key: input.idempotency_key || null,
    at: input.at || new Date().toISOString(),
  };
}

export function receiptBody(input) {
  return {
    kind: "receipt",
    commit_digest: input.commit_digest,
    merchant: input.merchant,
    reference: input.reference,
    settled_amount: Number(input.settled_amount),
    currency: input.currency,
    at: input.at || new Date().toISOString(),
    provider_assertion: input.provider_assertion || null,
  };
}

export function stepBody(step) {
  const copy = { ...step };
  delete copy.prev_digest;
  const own = OWN_DIGEST_KEY[step.kind];
  if (own) delete copy[own];
  return copy;
}

export function stepDigest(step) {
  return digest(stepBody(step));
}

export function offerTotal(offer) {
  return (offer.items || []).reduce((sum, i) => sum + Number(i.unit_price) * Number(i.qty), 0);
}

function seal(step) {
  const d = stepDigest(step);
  const own = OWN_DIGEST_KEY[step.kind];
  if (own) step[own] = d;
  return step;
}

export function chain(steps) {
  let prev = null;
  const out = [];
  for (const step of steps) {
    step.prev_digest = prev;
    seal(step);
    out.push(step);
    prev = stepDigest(step);
  }
  return out;
}

/* --------------------------------------------------------------- the store */

export function quote(store, input) {
  const body = offerBody({ ...input, merchant: store.merchant });
  const offer = seal({ ...body });
  store.offers.set(offer.offer_digest, offer);
  return offer;
}

export function consent(store, input) {
  const offer = store.offers.get(input.offer_digest);
  if (!offer) return { error: "unknown_offer" };
  const body = consentBody(input);
  const record = seal({ ...body });
  if (store.secret) record.signature = sign(body, store.secret);
  store.consents.set(record.consent_digest, record);
  return record;
}

export function commit(store, input) {
  const key = input.idempotency_key || null;
  if (key && store.idempotency.has(key)) return store.idempotency.get(key);
  const offer = store.offers.get(input.offer_digest);
  if (!offer) return { error: "unknown_offer" };
  const approval = store.consents.get(input.consent_digest);
  if (!approval) return { error: "missing_consent" };
  if (approval.offer_digest !== input.offer_digest) return { error: "consent_not_bound_to_offer" };
  const record = seal({ ...commitBody(input) });
  store.commits.set(record.commit_digest, record);
  if (key) store.idempotency.set(key, record);
  return record;
}

export function receipt(store, input) {
  const settled = store.commits.get(input.commit_digest);
  if (!settled) return { error: "unknown_commit" };
  const offer = store.offers.get(settled.offer_digest);
  const body = receiptBody({
    commit_digest: settled.commit_digest,
    merchant: store.merchant,
    reference: input.reference || "PSP-" + Date.now(),
    settled_amount: offer ? offerTotal(offer) : Number(input.settled_amount || 0),
    currency: offer ? offer.currency : "EUR",
    provider_assertion: input.provider_assertion || null,
  });
  const record = seal({ ...body });
  store.receipts.set(record.receipt_digest, record);
  return record;
}

export function trailOf(store, digests) {
  const steps = [];
  for (const d of digests) {
    const step = store.offers.get(d) || store.consents.get(d) || store.commits.get(d) || store.receipts.get(d);
    if (step) steps.push(step);
  }
  return { kind: "trail", version: VERSION, steps: chain(steps) };
}

/* --------------------------------------------------------------- the http */

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1e6) reject(new Error("body too large"));
    });
    req.on("end", () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function send(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

export function createStoreServer(options = {}) {
  const store = options.store || makeStore(options);
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    try {
      if (req.method === "GET" && url.pathname === "/.well-known/pact.json") {
        return send(res, 200, {
          pact: "0.1",
          implementation: VERSION,
          merchant: store.merchant,
          endpoints: {
            quote: "POST /quote",
            consent: "POST /consent",
            commit: "POST /commit",
            receipt: "POST /receipt",
            trail: "POST /trail",
          },
          notes: "Simulated merchant. No payment rail, no money moves.",
        });
      }
      if (req.method === "GET" && url.pathname === "/openapi.json") {
        const spec = existsSync(join(HERE, "openapi.json"))
          ? readFileSync(join(HERE, "openapi.json"), "utf8")
          : JSON.stringify({ openapi: "3.1.0", info: { title: "PACT-STORE", version: "0.1.0" } });
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        return res.end(spec);
      }
      if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true });
      if (req.method === "GET" && url.pathname === "/") {
        const html = existsSync(join(HERE, "app", "index.html"))
          ? readFileSync(join(HERE, "app", "index.html"))
          : "<!doctype html><title>PACT store</title><p>Run the demo: node pact-store.mjs demo</p>";
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end(html);
      }
      if (req.method === "POST") {
        const body = await readBody(req);
        if (url.pathname === "/quote") return send(res, 200, quote(store, body));
        if (url.pathname === "/consent") {
          const result = consent(store, body);
          return send(res, result.error ? 400 : 200, result);
        }
        if (url.pathname === "/commit") {
          const result = commit(store, body);
          return send(res, result.error ? 400 : 200, result);
        }
        if (url.pathname === "/receipt") {
          const result = receipt(store, body);
          return send(res, result.error ? 400 : 200, result);
        }
        if (url.pathname === "/trail") {
          const digests = (body.digests || []).slice();
          if (body.offer_digest) digests.push(body.offer_digest);
          if (body.consent_digest) digests.push(body.consent_digest);
          if (body.commit_digest) digests.push(body.commit_digest);
          if (body.receipt_digest) digests.push(body.receipt_digest);
          return send(res, 200, trailOf(store, digests));
        }
      }
      return send(res, 404, { error: "not_found" });
    } catch (error) {
      return send(res, 400, { error: "bad_request", detail: String(error && error.message) });
    }
  });
  return { server, store };
}

export function startServer(port, options = {}) {
  const { server, store } = createStoreServer(options);
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve({ server, store, port: server.address().port }));
  });
}

/* ------------------------------------------------------------------ cli */

async function runDemo(options = {}) {
  const { server, store, port } = await startServer(options.port || 0, options);
  const base = "http://127.0.0.1:" + port;
  const post = async (path, payload) => {
    const response = await fetch(base + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    return response.json();
  };
  const offered = await post("/quote", {
    currency: options.currency || "EUR",
    items: options.items || [
      { sku: "KB-87", qty: 1, unit_price: 129.0, name: "Keyboard 87" },
      { sku: "CABLE-2M", qty: 2, unit_price: 8.5, name: "Cable 2m" },
    ],
    expires_at: options.expires_at || null,
  });
  const approved = await post("/consent", { offer_digest: offered.offer_digest, approver: "user:local" });
  const committed = await post("/commit", {
    offer_digest: offered.offer_digest,
    consent_digest: approved.consent_digest,
    idempotency_key: options.idempotency_key || "idem-0001",
  });
  const settled = await post("/receipt", { commit_digest: committed.commit_digest });
  const trail = await post("/trail", {
    offer_digest: offered.offer_digest,
    consent_digest: approved.consent_digest,
    commit_digest: committed.commit_digest,
    receipt_digest: settled.receipt_digest,
  });
  server.close();
  if (options.out) {
    mkdirSync(dirname(options.out), { recursive: true });
    writeFileSync(options.out, JSON.stringify(trail, null, 2) + "\n", "utf8");
  }
  return trail;
}

function flagValue(args, name, fallback = null) {
  const index = args.indexOf("--" + name);
  if (index === -1) return fallback;
  const value = args[index + 1];
  if (value === undefined || value.startsWith("--")) return true;
  return value;
}

const HELP = [
  "pact-store " + VERSION + " - a reference merchant for the PACT wire format.",
  "",
  "Usage:",
  "  node pact-store.mjs serve [--port 8787] [--secret S]",
  "  node pact-store.mjs demo  [--out examples/trail.json]",
  "",
  "Open http://127.0.0.1:8787 for the browser demo.",
  "Simulated merchant: no payment rail, no money moves.",
].join("\n");

async function main(argv) {
  const [command, ...args] = argv;
  if (!command || command === "help" || command === "--help") {
    process.stdout.write(HELP + "\n");
    return 0;
  }
  if (command === "demo") {
    const trail = await runDemo({
      out: flagValue(args, "out", join(HERE, "examples", "trail.json")),
      secret: flagValue(args, "secret", null),
    });
    process.stdout.write("trail written: " + trail.steps.length + " steps\n");
    for (const step of trail.steps) {
      process.stdout.write("  " + step.kind + "  " + (step[OWN_DIGEST_KEY[step.kind]] || "").slice(0, 23) + "\n");
    }
    return 0;
  }
  if (command === "serve") {
    const port = Number(flagValue(args, "port", 8787));
    const secret = flagValue(args, "secret", null);
    const { port: actual } = await startServer(port, { secret });
    process.stdout.write("PACT store listening on http://127.0.0.1:" + actual + "\n");
    process.stdout.write("Browser demo: http://127.0.0.1:" + actual + "/\n");
    return new Promise(() => {});
  }
  process.stderr.write("unknown command: " + command + "\n\n" + HELP + "\n");
  return 2;
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  }).catch((error) => {
    process.stderr.write("pact-store: " + (error && error.message ? error.message : String(error)) + "\n");
    process.exitCode = 2;
  });
}
