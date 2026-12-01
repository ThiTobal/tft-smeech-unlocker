# Smeech Path Finder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A pure TypeScript module that, given the champions, emblems and Collab variation a TFT Set 19 player has, returns ranked level-9 boards with 9+ active non-unique traits (the Smeech unlock), plus its data, a data build script, a demo page and a hand-off README for Koala (tftlab.com.br).

**Architecture:** `scripts/build-data.ts` turns raw snapshots (MetaTFT game data, the Set 19 cheat sheet's unlock list, MetaTFT's Collab variations, hand overrides) into `data/smeech-data.json`. `src/traits.ts` counts active traits and places emblems; `src/search.ts` enumerates boards by number of units to buy with an exact upper-bound prune, then ranks them. `demo/` is a plain page bundled with Bun into one HTML file.

**Tech Stack:** TypeScript, Bun 1.4 (`bun test`, `bun build`), no runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-11-30-smeech-path-design.md`

## Global Constraints

- No runtime dependencies; `src/` has no network or DOM access.
- Public-facing text and README credit "Tobsss", never any other name.
- Condition: ≥ 9 active non-unique traits; board size default 9.
- Excluded from suggestions: Smeech, Sona, Baron Nashor.
- Ranking order (every mode): fewest buys → unlocked-only first → mode tie-break → more active traits → alphabetical (joined unit ids).
- `MAX_BUYS = 4`: boards needing more than 4 units to buy are not searched; the result says so (`tooFar: true`). Measured Nov 30: 4 buys ≈ 120 ms on desktop Node; 5 ≈ 1 s; 6 ≈ 15 s.
- Data ids are MetaTFT api names (`DA_Lucian19`, `DA_Jazz19`); only `DA_` shop units.

## Review Focus

1. Duplicate input (same champion entered twice) must count once and not crash → test in Task 2.
2. Emblem on a board where every unit already has that trait adds nothing → test in Task 2.
3. Owned units > board size (bench full) → `sell` lists the rest; test in Task 3.
4. Both Akalis can never appear together, and owning one excludes the other → test in Task 3.
5. Fewer than ~5 owned units → `tooFar: true` fast, never a long hang → test in Task 3 (time limit 500 ms).

---

### Task 1: Data build

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`
- Create: `data/raw/metatft-pbe-snapshot.json` (exists), `data/raw/cheatsheet-champions.json` (exists), `data/raw/collab-variations.json`, `data/raw/overrides.json`
- Create: `scripts/build-data.ts`, `src/types.ts`
- Output: `data/smeech-data.json`
- Test: `tests/data.test.ts`

**Interfaces:**
- Produces (`src/types.ts`):
```ts
export interface Trait { id: string; name: { en: string; pt: string }; minUnits: number; unique: boolean; emblem: boolean }
export interface Champion { id: string; name: { en: string; pt: string }; cost: number; traits: string[]; locked: boolean;
  unlock?: { en: string; pt: string }; excluded: boolean; exclusiveWith?: string }
export interface CollabVariation { id: number; units: string[] }
export interface SmeechData { release: string; generated: string; traits: Trait[]; champions: Champion[]; collab: CollabVariation[] }
```

- [ ] **Step 1:** `collab-variations.json` = the 40 variations in the spec appendix, as `{id, units: [names]}`; the build maps names to ids and fails on an unknown name. `overrides.json` = `{"minUnits": {"DA_OceanSong19": <Tobsss's answer>}, "drop": ["DA_MysticInstrument19"], "nameAliases": {"Akali (TD)": "Akali (True Damage)"}}`.
- [ ] **Step 2: Write failing tests** in `tests/data.test.ts` reading `data/smeech-data.json`:
  - 94 champions; `excluded` true for exactly Smeech, Sona, Baron Nashor.
  - 29 champions with `locked && !excluded`; every locked one has `unlock.en` and `unlock.pt` with no `{0}` left.
  - 21 traits `unique: true` (the spec's 19 + Rising Star + Superstar), 28 non-unique (spec list), Mystical Instrument absent.
  - `minUnits`: Jazz 2, Ionic Spark 3, K/DA 3, Heartsteel 1, R&B 1, Collab 3, Beach Pop = override value, no trait with 0.
  - 21 traits `emblem: true` (all non-unique traits except Gu Feng, Collab, EDM, Encore, Prodigy, R&B, Trickshot).
  - Akali K/DA and True Damage have `exclusiveWith` pointing at each other.
  - 40 collab variations, each 5–6 known champion ids.
- [ ] **Step 3:** Run `bun test tests/data.test.ts` → FAIL (file missing).
- [ ] **Step 4:** Implement `scripts/build-data.ts` (`bun run build:data`): unlock text = cheat sheet `condition` with `{i}` replaced by `values[i]`; Smeech's text overridden to "Activate 9 or more non-unique traits at level 9". Writes stable, sorted JSON.
- [ ] **Step 5:** `bun run build:data && bun test tests/data.test.ts` → PASS.
- [ ] **Step 6:** Commit `feat: data build for Smeech path finder`.

### Task 2: Trait counting and emblem placement

**Files:** Create `src/traits.ts`; Test `tests/traits.test.ts`

**Interfaces:**
- Consumes: `SmeechData`, `Champion`, `Trait` (Task 1).
- Produces:
```ts
export interface Ctx { data: SmeechData; collabUnits: Set<string> }   // champion ids with Collab this game
export function makeCtx(data: SmeechData, collabVariation: number | null): Ctx
export function unitTraits(ctx: Ctx, championId: string): string[]      // own traits + "DA_Collab19" if in collabUnits; non-unique only
export interface TraitCount { trait: string; count: number; active: boolean }
export function countTraits(ctx: Ctx, board: string[], emblems: string[]): { traits: TraitCount[]; active: number; placement: { emblem: string; unit: string }[] }
```

- [ ] **Step 1: Failing tests:**
  - `["DA_Lucian19","DA_Bard19"]` → Jazz count 2 active; Hitmaker 1 inactive; Swiftstriker 1 inactive.
  - Same board with `DA_Lucian19` twice → identical result (Review Focus 1).
  - Unique traits never appear: board with Amumu → no `DA_Amumu19_UniqueTrait`.
  - Emblem `DA_Jazz19` on `["DA_Lucian19","DA_Galio19"]` (both already Jazz) → Jazz stays 2, placement empty (Review Focus 2).
  - Emblem `DA_Jazz19` on `["DA_Lucian19","DA_Katarina19"]` → Jazz 2 active, placement `{emblem:"DA_Jazz19", unit:"DA_Katarina19"}`.
  - 4 emblems of different traits on a 1-unit board → at most 3 placed.
  - Collab: variation 3 (Lillia, Yunara, Ezreal, Galio, Garen) and board Lillia+Yunara+Ezreal → Collab count 3 active; with `collabVariation: null` → Collab absent.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Emblem placement is a small bipartite matching (emblem → unit lacking that trait, unit capacity 3); use augmenting paths, emblems in input order.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat: trait counting with emblems and collab`.

### Task 3: Search and ranking

**Files:** Create `src/search.ts`, `src/index.ts` (re-exports); Test `tests/search.test.ts`

**Interfaces:**
- Consumes: Task 2 exports.
- Produces:
```ts
export type SortMode = "cheapest" | "strongest" | "comp";
export interface FindInput { owned: string[]; emblems?: string[]; unlocked?: string[]; collabVariation?: number | null;
  boardSize?: number; sort?: SortMode; compUnits?: string[]; limit?: number }
export interface BoardResult { units: string[]; buy: string[]; sell: string[]; buyCost: number; traits: TraitCount[];
  traitCount: number; placement: { emblem: string; unit: string }[]; locked: { id: string; unlock: { en: string; pt: string } }[]; compOverlap?: number }
export interface FindOutput { boards: BoardResult[]; minBuys: number | null; tooFar: boolean; searchedBuys: number }
export const MAX_BUYS = 4;
export function findBoards(data: SmeechData, input: FindInput): FindOutput
```

- [ ] **Step 1: Failing tests:**
  - Owned = Annie, Elise, Gnar, Kobuko, Lulu, Olaf, Viego, Briar, Mel (Ionic Spark 3, Arcanist, Juggernaut, Frontman, Pentakill 3, Hyperpop, Choreographer, Slayer, R&B = 9) → first result `buy: []`, `minBuys: 0`.
  - Owned Lucian, Bard, Galio, Katarina, Kayn, Nasus → `minBuys: 3` (measured with Beach Pop active at 1; re-measure once the override is set and pin that value), every board has `traitCount >= 9`, `buy.length === 3`.
  - Ranking: in `cheapest`, buyCost non-decreasing within equal buys and lock status; in `strongest`, non-increasing; boards with `locked.length === 0` come before locked at equal buys.
  - `comp` mode with `compUnits` → `compOverlap` non-increasing within equal buys/lock.
  - 12 owned units → `sell` = owned minus `units`, length ≥ 3 (Review Focus 3).
  - Owning `DA_AkaliKDA19` → no board contains `DA_Akali_TrueDamage19`; no board has both (Review Focus 4).
  - Excluded champions never appear; owned locked champions are not in `locked`; `unlocked` input removes the tag.
  - Owned = 2 units → `tooFar: true`, `boards: []`, finishes < 500 ms (Review Focus 5).
  - Perf: the 6-unit case above < 300 ms.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. For `b` from `max(0, boardSize − |owned|)` to `MAX_BUYS`: choose `boardSize − b` kept owned units, then `b` buys from the pool (non-owned, non-excluded, Akali rule) by DFS in index order. Prune when `active + bound(remaining) < 9`, where `bound(R)` = how many currently inactive traits could still activate: take deficits `d = minUnits − count` with `1 ≤ d ≤ min(R, units left in pool with that trait)`, sort ascending, count how many fit in a budget of `maxT·R`, where `maxT` = the most non-unique traits any pool unit has in this ctx (Collab included). Emblems are added to counts before the search as optimistic extra units, then validated per board with `countTraits`. Collect every valid board at the first `b` with results; if fewer than `limit`, continue to `b+1` while ≤ `MAX_BUYS`. Sort with the Global Constraints order. `tooFar` = no board within `MAX_BUYS`.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat: board search and ranking`.

### Task 4: Demo page

**Files:** Create `demo/index.html`, `demo/main.ts`; Output `dist/demo.html` (`bun run build:demo`, inlines the bundle and data)

- [ ] **Step 1:** Page: champion picker grouped by cost (MetaTFT icons `https://cdn.metatft.com/file/metatft/champions/<api lowercase>.png`, text fallback), selected list with remove, emblem picker, Collab variation dropdown (shows its 5–6 names), sort selector, optional comp picker (free multi-select for the demo), EN/PT toggle. Results update on every change: cards with buy (with cost), sell, active traits, emblem placement, lock tags with condition. `tooFar` shows "Add more units: no board within 4 buys yet."
- [ ] **Step 2:** `bun run build:demo` → one self-contained HTML; open it and check the 6-unit example shows 3-buy boards.
- [ ] **Step 3:** Publish as a private artifact for Tobsss; commit `feat: demo page`.

### Task 5: Hand-off

**Files:** Create `README.md` (for Koala and his Claude Code)

- [ ] **Step 1:** README: what it does, `findBoards` usage, data refresh (`bun run build:data` after updating `data/raw/*`; how to get each raw file), ranking rules, `MAX_BUYS` and why, "run it in a Web Worker" note, what's Koala's (UI, comps → `compUnits`, hosting), open items (Beach Pop breakpoint, recheck Collab variations and Smeech condition on live 19.1). Credit Tobsss.
- [ ] **Step 2:** `bun test` → all pass. Commit `docs: hand-off README`; push to the GitHub repo.
