# TFT Smeech Unlocker

Smeech (Set 19, 7-cost, Jazz + Slayer) unlocks when you **activate 9 or more non-unique traits at level 9**. This tool takes the champions a player owns (board + bench), their emblems and the game's Collab variation, and lists the level-9 boards that reach 9 traits with the **fewest units left to find**.

It's an unlock helper, not a strength tool: it doesn't judge boards or use placement stats. Built by Tobsss for [tftlab.com.br](https://tftlab.com.br).

- Logic: `src/` (TypeScript, no dependencies, no network, no DOM)
- Data: `data/smeech-data.json` (built from `data/raw/`)
- Demo page: `demo/` → `dist/demo.html`
- Design and plan: `docs/superpowers/specs/`, `docs/superpowers/plans/`

## Use

```ts
import data from "./data/smeech-data.json";
import { findBoards } from "./src";

const result = findBoards(data, {
  owned: ["DA_Lucian19", "DA_Bard19", "DA_Galio19", "DA_Katarina19", "DA_Kayn19", "DA_Nasus19"],
  emblems: ["DA_Jazz19"],        // trait ids; repeats allowed
  unlocked: [],                  // locked champions unlocked without owning a copy
  collabVariation: 12,           // 1-40, or null until the player picks
  sort: "cheapest",              // "cheapest" | "strongest" | "comp"
  compUnits: [],                 // target comp's final board, for sort "comp"
  boardSize: 9,                  // 10 with a +1 slot augment
  limit: 20,
});
// result.boards[i]: units, buy, sell, buyCost, traits, traitCount, placement (emblem → unit),
//                   locked (champions to buy that are still locked, with their unlock text EN/PT), compOverlap
// result.minBuys, result.tooFar, result.searchedBuys, result.fillCut
```

Ids are MetaTFT api names (`DA_<Name>19`), so MetaTFT's CDN icons map directly. Champion and trait names are in the data in EN and PT (Riot's PT names).

## Rules it follows

- **Counts:** a trait is active when distinct champions with it (plus emblems) reach its first breakpoint. Duplicates count once. Unique traits (8-Bit, Indie, Emo, …) never count.
- **Emblems:** +1 to the trait only on a unit without that trait, max 3 per unit; the result shows where to put each one.
- **Collab:** each game rolls one of 40 variations (5–6 champions get Collab). It counts only after the player picks theirs. Sona (always Collab) unlocks at level 10, so she's never suggested.
- **Locked champions:** owned or `unlocked` ones count as unlocked. Others can be suggested but are tagged with their unlock condition and ranked after unlocked-only boards.
- **Never suggested:** Smeech, Sona, Baron Nashor (2 slots, separate chain). The two Akalis exclude each other.
- **Ranking (every mode):** fewest units to buy → unlocked-only first → mode (`cheapest`: lowest gold of units to buy, one copy each; `strongest`: highest; `comp`: most units shared with `compUnits`, then cheapest) → more active traits → alphabetical.
- **4-buy cap (`MAX_BUYS`):** boards needing more than 4 units to buy aren't searched; `tooFar: true` means "add more units first". The closest level is always searched in full (exact). If it has fewer boards than `limit`, the next level is added only when it fits a fixed step budget (`FILL_BUDGET`); otherwise `fillCut: true`.
- **Speed (desktop, Bun):** coherent benches of 6–15 units take well under 300 ms; the worst random 10–12-unit bench with emblems takes ~0.4 s. Run it in a Web Worker (or at least after the UI has painted, as the demo does) so taps stay smooth on phones.

## Commands (Bun 1.4)

```sh
bun run build:data   # data/raw/* → data/smeech-data.json
bun run build:demo   # → dist/demo.html (self-contained)
bun test             # run build:demo first; tests/demo.test.ts checks the built page
```

## Refreshing data each patch

All in `data/raw/`; the build fails loudly on unknown names or missing breakpoints, so a bad refresh can't ship silently.

| File | Source |
|---|---|
| `metatft-live-snapshot.json` | `data.metatft.com/lookups/TFTSet19_latest_en_us.json` + `_pt_br.json` (traits with first breakpoint, `DA_` shop units, emblem traits). `latest` = the build on live servers (19.1); `pbe` = the next patch on PBE. |
| `cheatsheet-champions.json` | Unlock conditions (EN/PT) from the Set 19 cheat sheet's `data/champions.json`. |
| `collab-variations.json` | metatft.com/collab?set=TFTSet19 |
| `overrides.json` | Hand fixes: Beach Pop activates at 3 (MetaTFT has a placeholder), Smeech's current condition, exclusions. |

## What's left for tftlab

- The interface in tftlab's style (the demo shows the intended behaviour).
- Sort "comp": pass each comp's final board from tftlab's database as `compUnits`.
- Hosting and routing.

## Status

- Data: 19.1 live build (`rls-19.1.0.6056524`). Collab variations, Smeech's condition, the Beach Pop breakpoint (3) and the emblem list were checked against live 19.1 by Tobsss on Dec 5. The game data includes a Pentakill Emblem.
- Recheck on every patch (19.2: Dec 15).

Not endorsed by Riot Games. Game data via MetaTFT.
