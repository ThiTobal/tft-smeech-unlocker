import { describe, expect, test } from "bun:test";
import data from "../data/smeech-data.json";
import type { SmeechData } from "../src/types";
import { findBoards, MAX_BUYS, type BoardResult } from "../src/search";

const D = data as SmeechData;
const id = (name: string) => D.champions.find((c) => c.name.en === name)!.id;
const ids = (...names: string[]) => names.map(id);

const SIX = ids("Lucian", "Bard", "Galio", "Katarina", "Kayn", "Nasus");
const groupKey = (b: BoardResult) => `${b.buy.length}|${b.locked.length > 0}`;
function eachGroup(boards: BoardResult[], fn: (prev: BoardResult, cur: BoardResult) => void) {
  for (let i = 1; i < boards.length; i++) if (groupKey(boards[i - 1]) === groupKey(boards[i])) fn(boards[i - 1], boards[i]);
}

describe("findBoards", () => {
  test("a board that already unlocks Smeech needs 0 buys", () => {
    const owned = ids("Annie", "Elise", "Gnar", "Kobuko", "Lulu", "Olaf", "Viego", "Briar", "Mel");
    const r = findBoards(D, { owned });
    expect(r.minBuys).toBe(0);
    expect(r.boards[0].buy).toEqual([]);
    expect(r.boards[0].traitCount).toBeGreaterThanOrEqual(9);
  });

  test("six Jazz-opener units need 3 buys, 6 such boards", () => {
    const r = findBoards(D, { owned: SIX, limit: 1000 });
    expect(r.minBuys).toBe(3);
    expect(r.tooFar).toBe(false);
    const three = r.boards.filter((b) => b.buy.length === 3);
    expect(three.length).toBe(6);
    for (const b of r.boards) {
      expect(b.traitCount).toBeGreaterThanOrEqual(9);
      expect(b.units.length).toBe(9);
      expect(b.buy.length).toBeLessThanOrEqual(MAX_BUYS);
    }
  });

  test("ranking: fewer buys first, unlocked-only before locked", () => {
    const r = findBoards(D, { owned: SIX, limit: 1000 });
    for (let i = 1; i < r.boards.length; i++) {
      const a = r.boards[i - 1], b = r.boards[i];
      expect(a.buy.length).toBeLessThanOrEqual(b.buy.length);
      if (a.buy.length === b.buy.length) expect(Number(a.locked.length > 0)).toBeLessThanOrEqual(Number(b.locked.length > 0));
    }
  });

  test("cheapest sorts buy cost up, strongest sorts it down", () => {
    eachGroup(findBoards(D, { owned: SIX, sort: "cheapest", limit: 1000 }).boards, (a, b) => expect(a.buyCost).toBeLessThanOrEqual(b.buyCost));
    eachGroup(findBoards(D, { owned: SIX, sort: "strongest", limit: 1000 }).boards, (a, b) => expect(a.buyCost).toBeGreaterThanOrEqual(b.buyCost));
  });

  test("comp mode sorts by units shared with the comp", () => {
    const compUnits = ids("Lucian", "Bard", "Galio", "Mel", "Rell", "Leona", "Jax", "Vi", "Illaoi");
    const r = findBoards(D, { owned: SIX, sort: "comp", compUnits, limit: 1000 });
    for (const b of r.boards) expect(b.compOverlap).toBe(b.units.filter((u) => compUnits.includes(u)).length);
    eachGroup(r.boards, (a, b) => expect(a.compOverlap!).toBeGreaterThanOrEqual(b.compOverlap!));
  });

  test("owned units left off the board are listed to sell", () => {
    const owned = [...SIX, ...ids("Ziggs", "Annie", "Elise", "Olaf", "Viego", "Mel")];
    const r = findBoards(D, { owned });
    expect(r.boards.length).toBeGreaterThan(0);
    for (const b of r.boards) {
      expect(b.sell.sort()).toEqual(owned.filter((u) => !b.units.includes(u)).sort());
      expect(b.sell.length).toBeGreaterThanOrEqual(3);
    }
  });

  test("owning K/DA Akali rules out True Damage Akali", () => {
    const kda = id("Akali (K/DA)"), td = id("Akali (True Damage)");
    const r = findBoards(D, { owned: [...SIX, kda], limit: 1000 });
    for (const b of r.boards) expect(b.units).not.toContain(td);
    for (const b of findBoards(D, { owned: SIX, limit: 1000 }).boards) expect(b.units.includes(kda) && b.units.includes(td)).toBe(false);
  });

  test("excluded champions never appear; owned or unlocked champions are not tagged locked", () => {
    const excluded = new Set(D.champions.filter((c) => c.excluded).map((c) => c.id));
    const owned = [...SIX, id("Ashe")];
    const r = findBoards(D, { owned, limit: 1000 });
    for (const b of r.boards) {
      for (const u of b.units) expect(excluded.has(u)).toBe(false);
      expect(b.locked.map((l) => l.id)).not.toContain(id("Ashe"));
      for (const l of b.locked) expect(b.buy).toContain(l.id);
    }
    const lockedBuy = r.boards.flatMap((b) => b.locked.map((l) => l.id));
    if (lockedBuy.length) {
      const again = findBoards(D, { owned, unlocked: [lockedBuy[0]], limit: 1000 });
      for (const b of again.boards) expect(b.locked.map((l) => l.id)).not.toContain(lockedBuy[0]);
    }
  });

  test("too few units: tooFar, fast", () => {
    const t0 = performance.now();
    const r = findBoards(D, { owned: ids("Lucian", "Bard") });
    expect(r.tooFar).toBe(true);
    expect(r.boards).toEqual([]);
    expect(performance.now() - t0).toBeLessThan(500);
  });

  test("six-unit search is fast", () => {
    const t0 = performance.now();
    findBoards(D, { owned: SIX });
    expect(performance.now() - t0).toBeLessThan(300);
  });
});

describe("review fixes", () => {
  test("an unknown id in unlocked is ignored, not a crash", () => {
    expect(() => findBoards(D, { owned: SIX, unlocked: ["nope"] })).not.toThrow();
  });

  test("a full 12-unit bench is fast", () => {
    const owned = ids("Lucian", "Bard", "Galio", "Katarina", "Kayn", "Nasus", "Ziggs", "Annie", "Elise", "Kennen", "Varus", "Taric");
    const t0 = performance.now();
    findBoards(D, { owned, limit: 24 });
    expect(performance.now() - t0).toBeLessThan(300);
  });

  test("a 15-unit bench whose closest board needs 4 buys is fast", () => {
    const owned = ids("Kayn", "Sett", "Ezreal", "K'Sante", "Yone", "Gnar", "Kennen", "Lillia", "Neeko", "Kobuko", "Elise", "Zoe", "Taric", "Varus", "Katarina");
    const t0 = performance.now();
    const r = findBoards(D, { owned, limit: 24 });
    const ms = performance.now() - t0;
    expect(r.boards.length).toBeGreaterThan(0);
    expect(ms).toBeLessThan(300);
  });
});

test("worst case: random 10-12 unit benches (with emblems) stay under 600 ms each", () => {
  const all = D.champions.filter((c) => !c.excluded).map((c) => c.id);
  const emb = D.traits.filter((t) => t.emblem).map((t) => t.id);
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let worst = 0;
  for (const n of [6, 7, 8, 9, 10, 11, 12]) for (let k = 0; k < 6; k++) {
    const o = new Set<string>();
    while (o.size < n) o.add(all[Math.floor(rnd() * all.length)]);
    const e = k % 2 ? [emb[Math.floor(rnd() * emb.length)], emb[Math.floor(rnd() * emb.length)]] : [];
    if (n < 10) continue;
    const t0 = performance.now();
    const r = findBoards(D, { owned: [...o], emblems: e, limit: 20 });
    worst = Math.max(worst, performance.now() - t0);
    for (const b of r.boards) expect(b.traitCount).toBeGreaterThanOrEqual(9);
  }
  expect(worst).toBeLessThan(600);
});
