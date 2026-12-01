import type { SmeechData } from "./types";
import { countTraits, makeCtx, unitTraits, type Placement, type TraitCount } from "./traits";

export type SortMode = "cheapest" | "strongest" | "comp";

export interface FindInput {
  /** Champion ids the player owns (board + bench). Stars and duplicates don't matter. */
  owned: string[];
  /** Emblem trait ids, e.g. "DA_Jazz19". Repeats allowed. */
  emblems?: string[];
  /** Locked champions the player has unlocked without owning a copy. */
  unlocked?: string[];
  /** This game's Collab variation id (1-40), or null if not picked yet. */
  collabVariation?: number | null;
  boardSize?: number;
  sort?: SortMode;
  /** Champion ids of the target comp's final board (sort "comp"). */
  compUnits?: string[];
  limit?: number;
}

export interface BoardResult {
  units: string[];
  buy: string[];
  sell: string[];
  buyCost: number;
  traits: TraitCount[];
  traitCount: number;
  placement: Placement[];
  locked: { id: string; unlock: { en: string; pt: string } }[];
  compOverlap?: number;
}

export interface FindOutput {
  boards: BoardResult[];
  /** Fewest buys among the boards found, or null if none within MAX_BUYS. */
  minBuys: number | null;
  /** True when no board is reachable within MAX_BUYS buys: the player should add more units first. */
  tooFar: boolean;
  /** Highest number of buys that was searched in full. */
  searchedBuys: number;
  /** True when the extra level (only used to fill up `limit`) was too big to search quickly and was skipped. */
  fillCut: boolean;
}

export const MAX_BUYS = 4;
/** Search steps allowed for the optional extra level that only fills up `limit` (the closest level is always searched in full). */
export const FILL_BUDGET = 150_000;
export const TRAITS_NEEDED = 9;

export function findBoards(data: SmeechData, input: FindInput): FindOutput {
  const boardSize = input.boardSize ?? 9;
  const sort = input.sort ?? "cheapest";
  const limit = input.limit ?? 20;
  const emblems = input.emblems ?? [];
  const ctx = makeCtx(data, input.collabVariation ?? null);
  const champ = new Map(data.champions.map((c) => [c.id, c]));

  const ownedAll = [...new Set(input.owned)].filter((u) => champ.has(u));
  const have = new Set([...ownedAll, ...(input.unlocked ?? []).filter((u) => champ.has(u))]);
  const blocked = new Set<string>();
  for (const u of have) {
    const other = champ.get(u)!.exclusiveWith;
    if (other) blocked.add(other);
  }
  const owned = ownedAll.filter((u) => !champ.get(u)!.excluded && !blocked.has(u));
  const ownedSet = new Set(owned);
  const pool = data.champions
    .filter((c) => !c.excluded && !ownedSet.has(c.id) && !blocked.has(c.id))
    .map((c) => c.id);

  // Trait index space: non-unique traits only.
  const traitIds = data.traits.filter((t) => !t.unique).map((t) => t.id);
  const tIndex = new Map(traitIds.map((t, i) => [t, i]));
  const T = traitIds.length;
  const minUnits = Int32Array.from(traitIds, (t) => ctx.traitById.get(t)!.minUnits);
  const traitsIdx = (u: string) => unitTraits(ctx, u).map((t) => tIndex.get(t)!);
  const ownedT = owned.map(traitsIdx);
  const poolT = pool.map(traitsIdx);
  if (T > 31) throw new Error("findBoards: more than 31 non-unique traits; bitmask search needs a wider type");
  const mask = (ts: number[]) => ts.reduce((m, t) => m | (1 << t), 0);
  const poolM = Int32Array.from(poolT, mask);
  const popcount = (x: number) => {
    x -= (x >>> 1) & 0x55555555;
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  };
  const maxT = Math.max(1, ...poolT.map((x) => x.length), ...ownedT.map((x) => x.length));

  // suffix[i*T + t] = pool units from index i on that have trait t
  const suffix = new Int32Array((pool.length + 1) * T);
  for (let i = pool.length - 1; i >= 0; i--) {
    for (let t = 0; t < T; t++) suffix[i * T + t] = suffix[(i + 1) * T + t];
    for (const t of poolT[i]) suffix[i * T + t]++;
  }

  // ownedSuffix[i*T + t] = owned units from index i on that have trait t
  const ownedSuffix = new Int32Array((owned.length + 1) * T);
  for (let i = owned.length - 1; i >= 0; i--) {
    for (let t = 0; t < T; t++) ownedSuffix[i * T + t] = ownedSuffix[(i + 1) * T + t];
    for (const t of ownedT[i]) ownedSuffix[i * T + t]++;
  }

  const counts = new Int32Array(T);
  for (const e of emblems) {
    const t = tIndex.get(e);
    if (t !== undefined) counts[t]++; // optimistic: validated per board by countTraits
  }
  let active = 0;
  for (let t = 0; t < T; t++) if (counts[t] >= minUnits[t]) active++;
  const add = (ts: number[]) => {
    for (const t of ts) if (++counts[t] === minUnits[t]) active++;
  };
  const remove = (ts: number[]) => {
    for (const t of ts) if (counts[t]-- === minUnits[t]) active--;
  };

  const buckets = new Int32Array(boardSize + 2);
  const keepAvail = new Int32Array(T);
  /** Upper bound check: with R more units and avail[t] units left that carry trait t, can 9 traits still be active? */
  const canStillReach = (R: number, avail: Int32Array) => {
    buckets.fill(0);
    let n = 0;
    for (let t = 0; t < T; t++) {
      const d = minUnits[t] - counts[t];
      if (d > 0 && d <= R && d <= avail[t]) {
        buckets[d]++;
        n++;
      }
    }
    if (active + n < TRAITS_NEEDED) return false;
    // Cheapest deficits first within a budget of maxT trait slots per unit.
    let budget = maxT * R, extra = 0;
    for (let d = 1; d <= R; d++) {
      const take = Math.min(buckets[d], Math.floor(budget / d));
      extra += take;
      budget -= take * d;
      if (active + extra >= TRAITS_NEEDED) return true;
      if (take < buckets[d]) break;
    }
    return active + extra >= TRAITS_NEEDED;
  };

  const found: string[][] = [];
  const kept: string[] = [];
  const bought: string[] = [];

  let steps = 0, stepLimit = Infinity, stopped = false;
  const buyDfs = (start: number, left: number) => {
    if (stopped || ++steps > stepLimit) return void (stopped = true);
    if (left === 0) {
      if (active >= TRAITS_NEEDED) found.push([...kept, ...bought]);
      return;
    }
    if (left === 1) {
      // Last buy: d1 = traits one unit short; a unit fits if it closes enough of them.
      const gap = TRAITS_NEEDED - active;
      if (gap > maxT) return;
      let d1 = 0;
      for (let t = 0; t < T; t++) if (minUnits[t] - counts[t] === 1) d1 |= 1 << t;
      for (let i = start; i < pool.length; i++) {
        if (popcount(d1 & poolM[i]) < gap) continue;
        const u = pool[i];
        const o = champ.get(u)!.exclusiveWith;
        if (o && (bought.includes(o) || kept.includes(o))) continue;
        found.push([...kept, ...bought, u]);
      }
      return;
    }
    if (!canStillReach(left, suffix.subarray(start * T, start * T + T))) return;
    for (let i = start; i <= pool.length - left; i++) {
      const u = pool[i];
      const other = champ.get(u)!.exclusiveWith;
      if (other && (bought.includes(other) || kept.includes(other))) continue;
      add(poolT[i]);
      bought.push(u);
      buyDfs(i + 1, left - 1);
      bought.pop();
      remove(poolT[i]);
    }
  };
  const keepDfs = (start: number, need: number, buys: number) => {
    if (stopped) return;
    if (need === 0) return buyDfs(0, buys);
    for (let t = 0; t < T; t++) keepAvail[t] = Math.min(need, ownedSuffix[start * T + t]) + Math.min(buys, suffix[t]);
    if (!canStillReach(need + buys, keepAvail)) return;
    for (let i = start; i <= owned.length - need; i++) {
      add(ownedT[i]);
      kept.push(owned[i]);
      keepDfs(i + 1, need - 1, buys);
      kept.pop();
      remove(ownedT[i]);
    }
  };

  let searchedBuys = -1;
  let fillCut = false;
  let minBuys: number | null = null;
  const results: BoardResult[] = [];
  const compSet = new Set(input.compUnits ?? []);
  for (let b = Math.max(0, boardSize - owned.length); b <= Math.min(MAX_BUYS, boardSize); b++) {
    found.length = 0;
    steps = 0;
    stopped = false;
    stepLimit = results.length ? FILL_BUDGET : Infinity; // closest level: exact; fill level: capped
    keepDfs(0, boardSize - b, b);
    if (stopped) {
      fillCut = true;
      found.length = 0; // a partial extra level would be ranked unfairly; drop it
    } else searchedBuys = b;
    for (const units of found) {
      const r = countTraits(ctx, units, emblems);
      if (r.active < TRAITS_NEEDED) continue; // emblems could not all be placed
      const buy = units.filter((u) => !ownedSet.has(u));
      const board: BoardResult = {
        units: [...units].sort(),
        buy: buy.sort(),
        sell: ownedAll.filter((u) => !units.includes(u)).sort(),
        buyCost: buy.reduce((s, u) => s + champ.get(u)!.cost, 0),
        traits: r.traits,
        traitCount: r.active,
        placement: r.placement,
        locked: buy
          .filter((u) => champ.get(u)!.locked && !have.has(u))
          .map((u) => ({ id: u, unlock: champ.get(u)!.unlock! })),
      };
      if (sort === "comp") board.compOverlap = units.filter((u) => compSet.has(u)).length;
      results.push(board);
    }
    if (results.length && minBuys === null) minBuys = b;
    if (results.length >= limit || fillCut) break;
  }

  const modeKey = (a: BoardResult, b: BoardResult) => {
    if (sort === "strongest") return b.buyCost - a.buyCost;
    if (sort === "comp") return (b.compOverlap ?? 0) - (a.compOverlap ?? 0) || a.buyCost - b.buyCost;
    return a.buyCost - b.buyCost;
  };
  results.sort(
    (a, b) =>
      a.buy.length - b.buy.length ||
      Number(a.locked.length > 0) - Number(b.locked.length > 0) ||
      modeKey(a, b) ||
      b.traitCount - a.traitCount ||
      a.units.join(",").localeCompare(b.units.join(",")),
  );

  return { boards: results.slice(0, limit), minBuys, tooFar: minBuys === null, searchedBuys: Math.max(0, searchedBuys), fillCut };
}
