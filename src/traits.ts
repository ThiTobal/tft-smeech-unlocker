import type { SmeechData, Trait } from "./types";

export const COLLAB = "DA_Collab19";
const MAX_ITEMS = 3;

export interface Ctx {
  data: SmeechData;
  /** Champion ids that have the Collab trait this game. */
  collabUnits: Set<string>;
  traitById: Map<string, Trait>;
  traitsOf: Map<string, string[]>;
}

export interface TraitCount {
  trait: string;
  count: number;
  active: boolean;
}

export interface Placement {
  emblem: string;
  unit: string;
}

export function makeCtx(data: SmeechData, collabVariation: number | null): Ctx {
  const traitById = new Map(data.traits.map((t) => [t.id, t]));
  const variation = collabVariation == null ? undefined : data.collab.find((v) => v.id === collabVariation);
  const collabUnits = new Set(variation?.units ?? []);
  const traitsOf = new Map<string, string[]>();
  for (const c of data.champions) {
    const own = c.traits.filter((t) => traitById.get(t) && !traitById.get(t)!.unique && t !== COLLAB);
    if (collabUnits.has(c.id)) own.push(COLLAB);
    traitsOf.set(c.id, own);
  }
  return { data, collabUnits, traitById, traitsOf };
}

/** Non-unique traits of a champion this game (Collab added if it is in the picked variation). */
export function unitTraits(ctx: Ctx, championId: string): string[] {
  return ctx.traitsOf.get(championId) ?? [];
}

/** Assign emblems to units that lack the emblem's trait, max 3 per unit (bipartite matching, augmenting paths). */
export function placeEmblems(ctx: Ctx, board: string[], emblems: string[]): Placement[] {
  const units = [...new Set(board)];
  const holders = units.map(() => [] as number[]); // emblem indexes held by each unit
  const canHold = (e: number, u: number) => !unitTraits(ctx, units[u]).includes(emblems[e]) && !holders[u].some((x) => emblems[x] === emblems[e]);

  const tryPlace = (e: number, seen: Set<number>): boolean => {
    for (let u = 0; u < units.length; u++) {
      if (seen.has(u) || !canHold(e, u)) continue;
      seen.add(u);
      if (holders[u].length < MAX_ITEMS) {
        holders[u].push(e);
        return true;
      }
      for (let k = 0; k < holders[u].length; k++) {
        const other = holders[u][k];
        holders[u].splice(k, 1);
        if (tryPlace(other, seen)) {
          holders[u].push(e);
          return true;
        }
        holders[u].splice(k, 0, other);
      }
    }
    return false;
  };

  for (let e = 0; e < emblems.length; e++) tryPlace(e, new Set());
  const out: Placement[] = [];
  units.forEach((u, i) => holders[i].sort((a, b) => a - b).forEach((e) => out.push({ emblem: emblems[e], unit: u })));
  return out.sort((a, b) => emblems.indexOf(a.emblem) - emblems.indexOf(b.emblem) || a.unit.localeCompare(b.unit));
}

export function countTraits(
  ctx: Ctx,
  board: string[],
  emblems: string[],
): { traits: TraitCount[]; active: number; placement: Placement[] } {
  const units = [...new Set(board)];
  const counts = new Map<string, number>();
  for (const u of units) for (const t of unitTraits(ctx, u)) counts.set(t, (counts.get(t) ?? 0) + 1);
  const placement = placeEmblems(ctx, units, emblems);
  for (const p of placement) counts.set(p.emblem, (counts.get(p.emblem) ?? 0) + 1);

  const traits: TraitCount[] = [...counts.entries()]
    .map(([trait, count]) => ({ trait, count, active: count >= (ctx.traitById.get(trait)?.minUnits ?? Infinity) }))
    .sort((a, b) => Number(b.active) - Number(a.active) || b.count - a.count || a.trait.localeCompare(b.trait));
  return { traits, active: traits.filter((t) => t.active).length, placement };
}
