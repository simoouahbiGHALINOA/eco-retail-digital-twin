# eco-retail-digital-twin

A deterministic, bounded store-inventory digital twin. Run repeatable demand scenarios, track stockouts, and see when replenishment orders arrive without connecting to a live store or forecasting service.

## What it does

- Simulates 1–90 retail days using a seeded demand generator.
- Tracks starting/ending stock, fulfilled demand, lost sales, inbound orders, and service level per run.
- Applies a reorder point, fixed order quantity, and 1–14 day replenishment lead time.
- Provides a small HTTP API and preserves the starter's local `GET/POST /products` JSON collection.

## Run locally

Requires Node.js 22 or later; there are no runtime dependencies.

```powershell
npm ci
npm run lint
npm run build
npm test
npm start
```

The service listens on `http://127.0.0.1:4173` by default. Set `PORT` to change the port and `ECO_DATA_DIR` to choose where the optional products collection is stored.

### Simulate inventory

```powershell
curl.exe -H "Content-Type: application/json" -d "{\"seed\":\"week-42\",\"days\":14,\"initialInventory\":60,\"averageDailyDemand\":12,\"demandVariation\":0.25,\"reorderPoint\":20,\"orderQuantity\":50,\"leadTimeDays\":2}" http://127.0.0.1:4173/simulate
```

`POST /simulate` accepts an optional JSON object. Defaults are `seed=retail-demo`, 14 days, 120 units on hand, average demand of 12/day, 25% demand variation, reorder point 30, order quantity 80, and a two-day lead time. The same seed and settings always return the same daily ledger.

Bounds are enforced: demand is 0–1,000/day, on-hand/reorder/order quantities are 0–10,000, the simulation horizon is 1–90 days, and demand variation is 0–1. Invalid input returns HTTP 400; request bodies are limited to 16 KiB.

### Other endpoints

- `GET /health` — service status.
- `GET /products` — read the local product-record collection.
- `POST /products` — append a record with unique string `id` and non-empty `status`.

## Architecture

See [docs/architecture.md](docs/architecture.md) for the simulation model, API contract, limits, and design boundaries. The [project guide](https://simoouahbiGHALINOA.github.io/eco-retail-digital-twin/) is published from `docs/`.

## Validate

```powershell
npm run check
npm test
```

Tests cover deterministic replay, replenishment timing, stockout accounting, invalid bounds, and the HTTP simulation endpoint.

## Scope

This is a local planning/demo model, not a live operational twin. Demand variation is synthetic, replenishment arrives in whole fixed quantities, and the model does not include multi-store routing, supplier constraints, pricing, or external telemetry.
