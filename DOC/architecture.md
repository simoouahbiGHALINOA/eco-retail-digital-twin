# Retail inventory twin

## Data flow

`POST /simulate` passes a bounded scenario to `simulateRetailStore`. The pure simulation engine derives a PRNG state from the caller's seed, advances one day at a time, and returns a daily inventory ledger plus aggregate service metrics. It performs no clock reads, network calls, or writes, so identical settings produce byte-for-byte equivalent JSON values.

For each simulated day, the engine:

1. Receives orders scheduled for that day.
2. Derives demand from the configured average and seeded variation.
3. Fulfills demand from on-hand units and records unmet demand as lost sales.
4. Places one fixed-quantity order when on-hand plus inbound stock is at or below the reorder point.

Orders arrive after the configured 1–14 day lead time. Orders arriving beyond the simulation horizon are included in `summary.pendingUnits`. `serviceLevel` is fulfilled demand divided by total demand; a zero-demand run has a service level of 1.

## API

- `GET /health` — liveness response.
- `POST /simulate` — JSON scenario; returns `settings`, one `days` entry per simulated day, and a `summary`.
- `GET /products`, `POST /products` — small local JSON record collection retained from the starter. Its file is atomically replaced under `ECO_DATA_DIR` (defaults to `.data`).

The simulation endpoint accepts at most 16 KiB and no more than 90 days. Inventory and order quantities are capped at 10,000, daily average demand at 1,000, and variation at 0–1. Invalid scenario settings return HTTP 400.

## Deliberate limits

Demand is simulated units rather than a statistical forecast. The engine is single-store and single-SKU, uses a fixed replenishment quantity, and assumes no supplier capacity or delivery failures. It is intended for reproducible scenario comparisons and extension, not production replenishment decisions.
