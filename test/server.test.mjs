import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { createApp } from "../src/server.mjs";
import { simulateRetailStore } from "../src/digital-twin.mjs";

async function withServer(run) {
  const dataDirectory = await mkdtemp(path.join(process.cwd(), ".test-retail-twin-"));
  const server = createApp({ dataDirectory });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(dataDirectory, { recursive: true, force: true });
  }
}

test("the same seed and settings produce an identical bounded simulation", () => {
  const settings = { seed: "week-42", days: 12, initialInventory: 60 };
  const first = simulateRetailStore(settings);
  const second = simulateRetailStore(settings);

  assert.deepEqual(first, second);
  assert.equal(first.days.length, 12);
  assert.equal(first.days.reduce((sum, day) => sum + day.demand, 0), first.summary.totalDemand);
  assert.equal(first.days.reduce((sum, day) => sum + day.lostSales, 0), first.summary.totalLostSales);
  assert.ok(first.days.every((day) => day.fulfilled + day.lostSales === day.demand));
});

test("scheduled replenishment arrives after its lead time and reports stockouts", () => {
  const result = simulateRetailStore({
    seed: "edge-stockout",
    days: 3,
    initialInventory: 0,
    averageDailyDemand: 5,
    demandVariation: 0,
    reorderPoint: 0,
    orderQuantity: 10,
    leadTimeDays: 1,
  });

  assert.deepEqual(result.days.map(({ delivered }) => delivered), [0, 10, 0]);
  assert.equal(result.days[0].lostSales, 5);
  assert.deepEqual(result.days[0].order, { quantity: 10, arrivesOnDay: 2 });
  assert.equal(result.summary.pendingUnits, 10);
  assert.equal(result.summary.totalFulfilled + result.summary.totalLostSales, result.summary.totalDemand);
});

test("zero demand is served fully and a disabled reorder policy places no orders", () => {
  const result = simulateRetailStore({
    days: 2,
    initialInventory: 0,
    averageDailyDemand: 0,
    orderQuantity: 0,
  });

  assert.equal(result.summary.serviceLevel, 1);
  assert.equal(result.summary.totalLostSales, 0);
  assert.ok(result.days.every((day) => day.order === null));
});

test("simulation rejects invalid settings and excessive horizons", () => {
  assert.throws(() => simulateRetailStore({ days: 91 }), /days must be an integer from 1 to 90/);
  assert.throws(() => simulateRetailStore({ demandVariation: 1.1 }), /demandVariation must be a number from 0 to 1/);
  assert.throws(() => simulateRetailStore({ initialInventory: -1 }), /initialInventory must be an integer/);
  assert.throws(() => simulateRetailStore(null), /settings must be an object/);
});

test("HTTP simulation endpoint returns reproducible results and validates input", async () => {
  await withServer(async (baseUrl) => {
    const body = JSON.stringify({ seed: "api", days: 2, averageDailyDemand: 0 });
    const first = await fetch(`${baseUrl}/simulate`, { method: "POST", body });
    const second = await fetch(`${baseUrl}/simulate`, { method: "POST", body });
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), await second.json());

    const invalid = await fetch(`${baseUrl}/simulate`, {
      method: "POST",
      body: JSON.stringify({ days: 0 }),
    });
    assert.equal(invalid.status, 400);
    assert.match((await invalid.json()).error, /days must be an integer/);

    const oversized = await fetch(`${baseUrl}/simulate`, {
      method: "POST",
      body: JSON.stringify({ seed: "x".repeat(17_000) }),
    });
    assert.equal(oversized.status, 413);
  });
});
