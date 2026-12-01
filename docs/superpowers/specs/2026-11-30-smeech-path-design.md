# Smeech Path Finder: design

**Date:** 2026-11-30 · **Author:** Tobsss (with Claude) · **For:** Koala (tftlab.com.br) and his Claude Code
**Status:** draft for Tobsss's approval

## 1. Intent

Smeech (7-cost, Jazz + Slayer) unlocks when the player **activates 9 or more non-unique traits at level 9**. Players struggle to reach that naturally while levelling towards a fast 9. The tool answers one question, on a second screen during a game:

> "Given the champions (and emblems) I have right now, which level-9 boards reach 9 non-unique traits, and how few units do I still need to find?"

It is an **unlock helper, not a strength tool**: it doesn't judge how good a board is, and it doesn't care about the comp's average placement. It has to stay useful all set long as comp priorities shift. It will live on tftlab.com.br, built by Koala. Tobsss's contribution is a hand-off package that makes his job as easy as possible.

## 2. Goals, non-goals, anti-goals

**Goals**
- The player enters the champions they own (board + bench), their emblems and the game's Collab variation. As they add units, valid boards appear and update.
- Every suggestion shows units to **buy**, units to **sell / bench**, and the active traits.
- Three sort modes (section 5).
- Correct after every patch by re-running a data script, with no code changes.

**Non-goals (v1)**
- Board strength, placement stats, items, augments, positioning.
- Reading the live game or any Riot API call at runtime. The input is typed by the player.
- What happens after Smeech arrives (which unit he replaces).
- Separate level-7 and level-8 plans. The target is always the level-9 board. Ranking by "fewest units to find" is what makes the path natural.

**Anti-goals (failure even if it "works")**
- Suggesting a board that doesn't actually reach 9 traits (wrong counting of duplicates, unique traits, emblems or Collab).
- Suggesting champions the player can't see in their shop without saying so (locked units).
- Slow enough to lag on a phone or laptop mid-game.

## 3. Game rules the tool must follow

1. **Condition:** at least 9 active **non-unique** traits, player level 9. (The cheat sheet records this kind of unlock as counted in combat; doesn't change the calculation.)
2. **Board size:** 9 by default. A "board slots" input (default 9) covers augments that add a slot.
3. **Non-unique traits (count):**
   - Origins: Beach Pop, Classical, EDM, Gu Feng, Heartsteel, Hyperpop, Illbeats, Ionic Spark, Jazz, K/DA, Pentakill, R&B, Rock, True Damage.
   - Classes: Arcanist, Bodyguard, Choreographer, Collab, Encore, Frontman, Hitmaker, Juggernaut, Manager, Prodigy, Renegade, Slayer, Swiftstriker, Trickshot.
4. **Unique traits (never count):** 8-Bit, Beat Master, Boy Band, Composer, Country, Disco, Emo, Freestyle, Goth, Hype Man, Indie (incl. Rising Star and Superstar), Mariachi, Melodic Heart, One Monster Band, Producer, Record Mogul, Synthwave, Tango, Windblessed.
5. **Active** = number of **distinct** champions with the trait (plus emblems) ≥ the trait's lowest breakpoint. Duplicates of a champion count once. Breakpoints come from game data, not hard-coded.
6. **Emblems:** each emblem gives +1 to its trait, but only if it sits on a board unit that doesn't already have that trait. A unit holds at most 3 items. So for each trait T: usable emblems of T ≤ number of board units without T, and the total emblems placed ≤ 3 × board size. The tool must check that a valid assignment exists and can show it ("put the Rock emblem on X").
7. **Collab:** each game rolls one of 40 fixed variations, each a group of 5–6 champions who have the Collab trait that game. Breakpoints 3 and 5. The player picks their game's variation once (searchable list, each row shows its champions). Until they pick, Collab counts as inactive. Sona is always Collab but unlocks at level 10, so she's never suggested.
8. **Locked champions:** 32 champions start locked (list and conditions in the data). A champion the player entered as owned counts as unlocked. The player can also mark a locked champion as unlocked. Other locked champions **can** appear in suggestions, but tagged with their unlock condition and ranked after unlocked-only boards (section 5).
9. **Exclusions:** Smeech himself; Sona (level 10). **Baron Nashor** (2 slots, separate chain) is excluded in v1 (Claude's call). K/DA Akali and True Damage Akali are mutually exclusive: if one is owned or marked unlocked, the other is never suggested.
10. **Duplicate data entries:** MetaTFT's lookup has duplicate units (e.g. `TFT_Shyvana19`, `TFT19_Nidalee_Cougar`, `TFT19_Elise`). Use only the `DA_` shop units.

## 4. Inputs and outputs

**Inputs (one function call):**
- `owned`: champion ids (board + bench; stars ignored)
- `emblems`: trait ids, repeats allowed
- `unlocked`: extra locked champions the player has unlocked
- `collabVariation`: variation id or null
- `boardSize`: default 9
- `sort`: `"cheapest" | "strongest" | "comp"`
- `compUnits`: champion ids of the target comp (only for `"comp"`)
- `limit`: max boards returned (default 20)

**Output, per board:**
- `units` (the 9), `buy` (units not owned), `sell` (owned units not used)
- `buyCost` (sum of the costs of the units to buy, one copy each)
- `activeTraits` (trait, count, breakpoint reached) and `traitCount`
- `emblemPlacement` (which emblem on which unit)
- `locked` (locked champions in `buy`, with their unlock condition in EN and PT)
- `compOverlap` (in `"comp"` mode)

## 5. Ranking (agreed with Tobsss)

Every mode, in this order:
1. **Fewest units to buy.** Finding units is harder than affording them.
2. **Unlocked-only boards before boards with locked champions**, at the same number of units to buy.
3. The mode's tie-break:
   - `cheapest`: lowest `buyCost`
   - `strongest`: highest `buyCost` (higher cost = stronger, by Tobsss's definition)
   - `comp`: most units shared with `compUnits`, then lowest `buyCost`
4. Final tie-break (Claude's call): more active traits first (more slack), then alphabetical, so results are stable.

Taking units out needs no special case: the owned pool can be bigger than the board, and owned units left off the board show as `sell`.

## 6. Approaches considered

- **A. Plug-in calculation module + data + demo + this spec (chosen by Tobsss).** Logic in one dependency-free TypeScript file with tests; Koala builds the UI in tftlab's style and wires option 3 to his comps database.
- **B. Ready-made React page for his Next.js site.** Rejected: we can't see his codebase, so it'd likely be half rewritten.
- **C. Standalone page he links to or embeds.** Rejected as the main deliverable: outside his site, no access to his comps. The demo page from A can stand in temporarily if he wants something live sooner.

## 7. Hand-off package

1. **`smeech.ts`**: the module. One exported function (section 4), pure, no dependencies, no network.
2. **Tests**: hand-checked boards (incl. emblem, Collab, duplicate, unique-trait, locked and Akali cases) and a performance test.
3. **Data** (`data/*.json`): champions (id, name EN/PT, cost, traits, `locked`, unlock condition EN/PT), traits (id, name EN/PT, breakpoints, unique flag), emblem traits, Collab variations, patch label, generated-at date.
4. **Refresh script**: rebuilds the data from MetaTFT's game data (`TFTSet19_*_en_us.json` / `_pt_br.json`), the unique-trait list above, the unlock list (from the Set 19 cheat sheet's `champions.json`), and the Collab variations. Prints a diff so a human checks each patch.
5. **Demo page**: a plain page using the module, so Koala sees the intended behaviour. Published privately as an artifact; Tobsss decides who sees it.
6. **`SPEC.md`**: this document, trimmed for Koala, plus the list of what is his to decide (section 9).

Champion icons: tftlab already uses `cdn.metatft.com`, so the data stores the MetaTFT api name for icons.

## 8. Performance

Target: results in under 200 ms on a mid-range phone for typical inputs (up to ~15 owned units, up to 3 emblems), updating as each unit is added. The builder picks the search method. Suggested: search by number of units to buy (0, 1, 2, …), which matches the ranking and stops early. Any shortcut must stay exact: never drop a valid board with fewer buys. Measure how many valid boards exist overall; if precomputing turns out smaller and faster, that's allowed, as long as a data refresh regenerates it.

## 9. What is left to Koala

- The interface (champion picker, emblems, Collab variation picker, sort selector, result cards) and its look.
- Option 3: getting each comp's final board from tftlab's database into `compUnits`.
- Hosting, routing, translations of UI text (the data carries EN + PT names).

## 10. Calls Claude made (check these)

- Baron Nashor and Sona excluded; Rakan included as a locked unit.
- Collab counts as inactive until a variation is picked.
- Final tie-break: more active traits, then alphabetical.
- "Board slots" input for augments that add a slot.
- Collab variations from MetaTFT's Collab page (PBE 19.1 Nov-25, read Nov 30); must be rechecked on live 19.1.

## Appendix: Collab variations (MetaTFT, PBE 19.1 Nov-25, read 2026-11-30)

1. Katarina, Lux, Renekton, Evelynn, K'Sante, Rell
2. Gnar, Gragas, Renekton, K'Sante, Mel
3. Lillia, Yunara, Ezreal, Galio, Garen
4. Yunara, Zoe, Illaoi, K'Sante, Jhin
5. Gnar, Camille, Nasus, Shyvana, Yuumi
6. Elise, Karthus, Qiyana, K'Sante, Ahri
7. Kayn, Yunara, Nasus, Evelynn, Senna, Nunu & Willump
8. Kennen, Sett, Karthus, Bard, Evelynn, Twisted Fate
9. Kennen, Zoe, Lux, Evelynn, Galio, Dr. Mundo
10. Lillia, Illaoi, Renata Glasc, Briar, Mel
11. Taric, Varus, Qiyana, Briar, Vayne, Miss Fortune
12. Katarina, Taric, Karthus, Galio, Xayah
13. Sett, Yunara, Qiyana, Braum, Xayah
14. Lillia, Sett, Renata Glasc, Draven, Jinx, Vi
15. Elise, Gnar, Ezreal, Gragas, Qiyana, Jinx
16. Kayn, Renata Glasc, Renekton, Braum, Evelynn, Dr. Mundo
17. Katarina, Lillia, Karthus, Syndra, Jinx, Nunu & Willump
18. Sett, Varus, Nasus, Malzahar, Aurora
19. Kayn, Varus, Illaoi, Karthus, Tibbers, Graves
20. Lillia, Ezreal, Renekton, Malzahar, Jinx, Zeri
21. Varus, Lux, Renekton, Braum, Garen
22. Gnar, Taric, Illaoi, Malzahar, Ahri
23. Sett, Gragas, Karthus, Briar, Yuumi
24. Lillia, Lux, Qiyana, Bard, Yorick
25. Katarina, Varus, Illaoi, Senna, Tibbers, Twisted Fate
26. Katarina, Zoe, Gragas, Malzahar, Garen
27. Kayn, Taric, Renata Glasc, Bard, Shyvana
28. Zoe, Camille, Illaoi, Bard, Xayah
29. Gnar, Kennen, Gragas, Amumu, Aurora
30. Gnar, Yunara, Gragas, Qiyana, Syndra, Vladimir
31. Taric, Camille, Ezreal, Senna, Tibbers, Dr. Mundo
32. Sett, Zoe, Renata Glasc, Senna, Tibbers, Rell
33. Varus, Zoe, Nasus, Bard, Draven
34. Katarina, Yunara, Renekton, Draven, Ahri
35. Lillia, Camille, Karthus, Braum, Aurora
36. Elise, Kayn, Karthus, Malzahar, Jhin
37. Kennen, Karthus, Renekton, Draven, Yone
38. Elise, Gragas, Renata Glasc, Draven, Graves
39. Elise, Zoe, Nasus, Braum, Yone
40. Gnar, Kennen, Ezreal, Renata Glasc, Evelynn, Locke
