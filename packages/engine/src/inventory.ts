/**
 * Inventory costing (Modules 6 and 8).
 *
 * Perpetual: costs are assigned at every sale, using
 *   - FIFO: oldest layers first
 *   - LIFO: newest layers first
 *   - moving weighted average ('wavg'): one pool, average recomputed after each purchase
 *   - specific identification: the sale names the lot it came from
 * Periodic: costs are assigned once, at the end of the period, from the units on hand.
 *
 * Quantities are whole units; costs are exact integer minor units. A layer
 * keeps its *total* cost, and units taken from it are charged
 * total × taken ÷ quantity (rounded half-up), so the last unit always takes the
 * exact remainder and no cent is ever lost.
 */
import { divRound, type Minor } from './money';

export type CostMethod = 'fifo' | 'lifo' | 'wavg' | 'specific';

export type Movement =
  /** Goods received (purchase, or a sales return back into stock). `id` becomes the lot id. */
  | { id: string; kind: 'in'; qty: number; cost: Minor }
  /**
   * Goods issued (a sale, or a purchase return when `lot` names the purchase).
   * `cost` fixes the amount removed, e.g. a purchase return at the invoice price
   * while the freight stays with the goods kept.
   */
  | { id: string; kind: 'out'; qty: number; lot?: string; cost?: Minor; returnToVendor?: boolean }
  /** Change the cost of a lot without changing quantities (e.g. a purchase discount, negative). */
  | { id: string; kind: 'cost_adjustment'; lot: string; amount: Minor };

export interface Layer {
  lot: string;
  qty: number;
  cost: Minor;
}

export interface PerpetualResult {
  /** Cost assigned to each 'out' movement. */
  issued: Map<string, Minor>;
  /** For each cost adjustment: the part that stayed in inventory and the part that went to cost of goods sold. */
  adjustments: Map<string, { inventory: Minor; cogs: Minor }>;
  onHand: { qty: number; cost: Minor };
  layers: Layer[];
}

export class InventoryError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = 'InventoryError';
  }
}

const take = (layer: Layer, qty: number): Minor => {
  const cost = qty === layer.qty ? layer.cost : divRound(layer.cost * qty, layer.qty);
  layer.qty -= qty;
  layer.cost -= cost;
  return cost;
};

/** Replay movements in order and assign costs (perpetual system). */
export function perpetual(method: CostMethod, movements: readonly Movement[]): PerpetualResult {
  let layers: Layer[] = [];
  /** Units originally received per lot and units already issued from it (for cost adjustments). */
  const received = new Map<string, number>();
  /** Units sent back to the vendor per lot: they were never sold, so a later discount does not touch COGS for them. */
  const returned = new Map<string, number>();
  const issued = new Map<string, Minor>();
  const adjustments = new Map<string, { inventory: Minor; cogs: Minor }>();
  const total = () => layers.reduce((s, l) => s + l.qty, 0);

  for (const m of movements) {
    if (m.kind === 'in') {
      if (!Number.isSafeInteger(m.qty) || m.qty <= 0) throw new InventoryError('Quantity received must be a positive whole number.');
      if (!Number.isSafeInteger(m.cost) || m.cost < 0) throw new InventoryError('Cost must be a non-negative amount.');
      received.set(m.id, m.qty);
      if (method === 'wavg') {
        const pool = layers[0] ?? { lot: 'pool', qty: 0, cost: 0 };
        layers = [{ lot: 'pool', qty: pool.qty + m.qty, cost: pool.cost + m.cost }];
      } else {
        layers.push({ lot: m.id, qty: m.qty, cost: m.cost });
      }
      continue;
    }
    if (m.kind === 'cost_adjustment') {
      // Split the adjustment between units still on hand and units already sold.
      const got = received.get(m.lot);
      if (got === undefined) throw new InventoryError(`Unknown lot ${m.lot}.`);
      const layer = method === 'wavg' ? layers[0] : layers.find((l) => l.lot === m.lot);
      const kept = got - (returned.get(m.lot) ?? 0);
      const remaining = Math.min(kept, method === 'wavg' ? (layer?.qty ?? 0) : (layer?.qty ?? 0));
      const toInventory = kept === 0 ? 0 : divRound(m.amount * remaining, kept);
      if (layer) layer.cost += toInventory;
      adjustments.set(m.id, { inventory: toInventory, cogs: m.amount - toInventory });
      continue;
    }
    // out
    if (!Number.isSafeInteger(m.qty) || m.qty <= 0) throw new InventoryError('Quantity issued must be a positive whole number.');
    if (m.qty > total()) throw new InventoryError(`Only ${total()} units are on hand; cannot issue ${m.qty}.`);
    let cost = 0;
    if (method === 'wavg') {
      const pool = layers[0] as Layer;
      if (m.cost !== undefined) {
        pool.qty -= m.qty;
        pool.cost -= m.cost;
        cost = m.cost;
      } else cost = take(pool, m.qty);
    } else if (m.lot !== undefined || method === 'specific') {
      const layer = layers.find((l) => l.lot === m.lot);
      if (!layer) throw new InventoryError(method === 'specific' ? 'Specific identification needs the lot being sold.' : `Lot ${String(m.lot)} has no units left.`);
      if (layer.qty < m.qty) throw new InventoryError(`Lot ${m.lot} has only ${layer.qty} units.`);
      if (m.cost !== undefined) {
        if (m.cost > layer.cost) throw new InventoryError('Cannot remove more cost than the lot holds.');
        layer.qty -= m.qty;
        layer.cost -= m.cost;
        cost = m.cost;
      } else cost = take(layer, m.qty);
    } else {
      let left = m.qty;
      const order = method === 'fifo' ? layers : [...layers].reverse();
      for (const layer of order) {
        if (left === 0) break;
        const n = Math.min(left, layer.qty);
        if (n > 0) cost += take(layer, n);
        left -= n;
      }
    }
    issued.set(m.id, cost);
    if (m.returnToVendor && m.lot !== undefined) returned.set(m.lot, (returned.get(m.lot) ?? 0) + m.qty);
    layers = layers.filter((l) => l.qty > 0 || method === 'wavg');
  }
  return { issued, adjustments, onHand: { qty: total(), cost: layers.reduce((s, l) => s + l.cost, 0) }, layers };
}

export interface PeriodicInput {
  /** Beginning inventory layers, oldest first. */
  beginning: { qty: number; cost: Minor }[];
  /** Purchases during the period, in date order. */
  purchases: { qty: number; cost: Minor }[];
  /** Units on hand at the end (from a physical count). */
  endingUnits: number;
}

export interface PeriodicResult {
  unitsAvailable: number;
  costAvailable: Minor;
  ending: Minor;
  cogs: Minor;
}

/** Periodic system: value the ending inventory, then cost of goods sold = available − ending. */
export function periodic(method: Exclude<CostMethod, 'specific'>, input: PeriodicInput): PeriodicResult {
  const all = [...input.beginning, ...input.purchases];
  const unitsAvailable = all.reduce((s, l) => s + l.qty, 0);
  const costAvailable = all.reduce((s, l) => s + l.cost, 0);
  if (!Number.isSafeInteger(input.endingUnits) || input.endingUnits < 0 || input.endingUnits > unitsAvailable) {
    throw new InventoryError(`Ending units must be between 0 and the ${unitsAvailable} units available.`);
  }
  let ending = 0;
  if (method === 'wavg') {
    ending = unitsAvailable === 0 ? 0 : divRound(costAvailable * input.endingUnits, unitsAvailable);
  } else {
    // FIFO: ending inventory is the most recent costs; LIFO: the oldest.
    const order = method === 'fifo' ? [...all].reverse() : all;
    let left = input.endingUnits;
    for (const l of order) {
      if (left === 0) break;
      const n = Math.min(left, l.qty);
      ending += n === l.qty ? l.cost : divRound(l.cost * n, l.qty);
      left -= n;
    }
  }
  return { unitsAvailable, costAvailable, ending, cogs: costAvailable - ending };
}

/** Lower of cost or net realizable value (FIFO / average) or market (LIFO, retail). */
export function lowerOfCost(cost: Minor, comparison: Minor): { value: Minor; writeDown: Minor } {
  const value = Math.min(cost, comparison);
  return { value, writeDown: cost - value };
}

export type Misstatement = 'overstated' | 'understated' | 'no effect';

/**
 * Effects of an error in ending inventory (Module 8). An overstatement of
 * ending inventory understates cost of goods sold, so net income and retained
 * earnings are overstated this year. Next year beginning inventory is
 * overstated, so the error reverses: by the end of next year retained earnings
 * are correct again ("counterbalancing").
 */
export function endingInventoryErrorEffects(direction: 'overstated' | 'understated'): {
  thisYear: { endingInventory: Misstatement; cogs: Misstatement; netIncome: Misstatement; retainedEarnings: Misstatement };
  nextYear: { beginningInventory: Misstatement; cogs: Misstatement; netIncome: Misstatement; retainedEarnings: Misstatement };
} {
  const same = direction;
  const opposite: Misstatement = direction === 'overstated' ? 'understated' : 'overstated';
  return {
    thisYear: { endingInventory: same, cogs: opposite, netIncome: same, retainedEarnings: same },
    nextYear: { beginningInventory: same, cogs: same, netIncome: opposite, retainedEarnings: 'no effect' },
  };
}

/** Inventory turnover = COGS ÷ average inventory; days in inventory = 365 ÷ turnover. Rounded to 2 and 1 decimals. */
export function inventoryTurnover(cogs: Minor, beginning: Minor, ending: Minor): { turnover: number; days: number } {
  const average = (beginning + ending) / 2;
  if (average <= 0) throw new InventoryError('Average inventory must be positive.');
  const turnover = cogs / average;
  return { turnover: Math.round(turnover * 100) / 100, days: Math.round((365 / turnover) * 10) / 10 };
}
