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
  /** Highest number of buys that was searched. */
  searchedBuys: number;
}

export const MAX_BUYS = 4;
export const TRAITS_NEEDED = 9;

export function findBoards(data: SmeechData, input: FindInput): FindOutput {
  const boardSize = input.boardSize ?? 9;
  const sort = input.sort ?? "cheapest";
  const limit = input.limit ?? 20;
  const emblems = input.emblems ?? [];
  const ctx = makeCtx(data, input.collabVariation ?? null);
  const champ = new Map(data.champions.map((c) => [c.id, c]));

  const ownedAll = [...new Set(input.owned)].filter((u) => champ.has(u));
  const have = new Set([...ownedAll, ...(input.unlocked ?? [])]);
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
  const maxT = Math.max(1, ...poolT.map((x) => x.length));

  // suffix[i*T + t] = pool units from index i on that have trait t
  const suffix = new Int32Array((pool.length + 1) * T);
  for (let i = pool.length - 1; i >= 0; i--) {
    for (let t = 0; t < T; t++) suffix[i * T + t] = suffix[(i + 1) * T + t];
    for (const t of poolT[i]) suffix[i * T + t]++;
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

  const deficits: number[] = [];
  const canStillReach = (R: number, from: number) => {
    deficits.length = 0;
    for (let t = 0; t < T; t++) {
      const d = minUnits[t] - counts[t];
      if (d > 0 && d <= R && d <= suffix[from * T + t]) deficits.push(d);
    }
    if (active + deficits.length < TRAITS_NEEDED) return false;
    deficits.sort((a, b) => a - b);
    let budget = maxT * R, extra = 0;
    for (const d of deficits) {
      if (d > budget) break;
      budget -= d;
      extra++;
      if (active + extra >= TRAITS_NEEDED) return true;
    }
    return active + extra >= TRAITS_NEEDED;
  };

  const found: string[][] = [];
  const kept: string[] = [];
  const bought: string[] = [];

  const buyDfs = (start: number, left: number) => {
    if (left === 0) {
      if (active >= TRAITS_NEEDED) found.push([...kept, ...bought]);
      return;
    }
    if (!canStillReach(left, start)) return;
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
    if (need === 0) return buyDfs(0, buys);
    for (let i = start; i <= owned.length - need; i++) {
      add(ownedT[i]);
      kept.push(owned[i]);
      keepDfs(i + 1, need - 1, buys);
      kept.pop();
      remove(ownedT[i]);
    }
  };

  let searchedBuys = -1;
  let minBuys: number | null = null;
  const results: BoardResult[] = [];
  const compSet = new Set(input.compUnits ?? []);
  for (let b = Math.max(0, boardSize - owned.length); b <= Math.min(MAX_BUYS, boardSize); b++) {
    searchedBuys = b;
    found.length = 0;
    keepDfs(0, boardSize - b, b);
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
    if (results.length >= limit) break;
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

  return { boards: results.slice(0, limit), minBuys, tooFar: minBuys === null, searchedBuys: Math.max(0, searchedBuys) };
}
