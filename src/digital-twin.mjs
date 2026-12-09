const MAX_DAYS = 90;
const MAX_INVENTORY = 10_000;
const MAX_DAILY_DEMAND = 1_000;
const MAX_LEAD_TIME = 14;

function boundedInteger(value, name, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}`);
  }
  return value;
}

function createRandom(seed) {
  let state = 2_166_136_261;
  for (const character of seed) {
    state ^= character.charCodeAt(0);
    state = Math.imul(state, 16_777_619);
  }
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

function normalizeInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("simulation settings must be an object");
  }

  const settings = {
    seed: input.seed ?? "retail-demo",
    days: input.days ?? 14,
    initialInventory: input.initialInventory ?? 120,
    averageDailyDemand: input.averageDailyDemand ?? 12,
    demandVariation: input.demandVariation ?? 0.25,
    reorderPoint: input.reorderPoint ?? 30,
    orderQuantity: input.orderQuantity ?? 80,
    leadTimeDays: input.leadTimeDays ?? 2,
  };

  if (typeof settings.seed !== "string" || !settings.seed.trim() || settings.seed.length > 64) {
    throw new Error("seed must be a non-empty string of at most 64 characters");
  }
  boundedInteger(settings.days, "days", 1, MAX_DAYS);
  boundedInteger(settings.initialInventory, "initialInventory", 0, MAX_INVENTORY);
  boundedInteger(settings.averageDailyDemand, "averageDailyDemand", 0, MAX_DAILY_DEMAND);
  boundedInteger(settings.reorderPoint, "reorderPoint", 0, MAX_INVENTORY);
  boundedInteger(settings.orderQuantity, "orderQuantity", 0, MAX_INVENTORY);
  boundedInteger(settings.leadTimeDays, "leadTimeDays", 1, MAX_LEAD_TIME);
  if (typeof settings.demandVariation !== "number" ||
      !Number.isFinite(settings.demandVariation) ||
      settings.demandVariation < 0 ||
      settings.demandVariation > 1) {
    throw new Error("demandVariation must be a number from 0 to 1");
  }

  return settings;
}

export function simulateRetailStore(input) {
  const settings = normalizeInput(input);
  const random = createRandom(settings.seed);
  const deliveries = new Map();
  const days = [];
  let inventory = settings.initialInventory;
  let totalDemand = 0;
  let totalFulfilled = 0;
  let totalLostSales = 0;
  let pendingUnits = 0;

  for (let day = 1; day <= settings.days; day += 1) {
    const arriving = deliveries.get(day) ?? 0;
    inventory += arriving;
    pendingUnits -= arriving;

    const swing = Math.floor(settings.averageDailyDemand * settings.demandVariation);
    const demand = Math.max(
      0,
      settings.averageDailyDemand + Math.floor(random() * (swing * 2 + 1)) - swing,
    );
    const openingInventory = inventory;
    const fulfilled = Math.min(inventory, demand);
    const lostSales = demand - fulfilled;
    inventory -= fulfilled;

    totalDemand += demand;
    totalFulfilled += fulfilled;
    totalLostSales += lostSales;

    let order = null;
    if (settings.orderQuantity > 0 && inventory + pendingUnits <= settings.reorderPoint) {
      const arrivesOnDay = day + settings.leadTimeDays;
      deliveries.set(arrivesOnDay, (deliveries.get(arrivesOnDay) ?? 0) + settings.orderQuantity);
      pendingUnits += settings.orderQuantity;
      order = { quantity: settings.orderQuantity, arrivesOnDay };
    }

    days.push({
      day,
      delivered: arriving,
      openingInventory,
      demand,
      fulfilled,
      lostSales,
      closingInventory: inventory,
      onOrder: pendingUnits,
      order,
    });
  }

  return {
    settings,
    days,
    summary: {
      totalDemand,
      totalFulfilled,
      totalLostSales,
      endingInventory: inventory,
      pendingUnits,
      serviceLevel: totalDemand === 0 ? 1 : totalFulfilled / totalDemand,
    },
  };
}
