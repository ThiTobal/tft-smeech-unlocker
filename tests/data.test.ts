import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import type { SmeechData } from "../src/types";

const PATH = new URL("../data/smeech-data.json", import.meta.url);
const load = (): SmeechData => JSON.parse(readFileSync(PATH, "utf8"));

const NON_UNIQUE = [
  "Beach Pop", "Classical", "EDM", "Gu Feng", "Heartsteel", "Hyperpop", "Illbeats", "Ionic Spark", "Jazz", "K/DA",
  "Pentakill", "R&B", "Rock", "True Damage", "Arcanist", "Bodyguard", "Choreographer", "Collab", "Encore", "Frontman",
  "Hitmaker", "Juggernaut", "Manager", "Prodigy", "Renegade", "Slayer", "Swiftstriker", "Trickshot",
];
const UNIQUE = [
  "8-Bit", "Beat Master", "Boy Band", "Composer", "Country", "Disco", "Emo", "Freestyle", "Goth", "Hype Man", "Indie",
  "Rising Star", "Superstar", "Mariachi", "Melodic Heart", "One Monster Band", "Producer", "Record Mogul", "Synthwave",
  "Tango", "Windblessed",
];
const NO_EMBLEM = ["Gu Feng", "Collab", "EDM", "Encore", "Prodigy", "R&B", "Trickshot"];

describe("smeech-data.json", () => {
  test("exists", () => expect(existsSync(PATH)).toBe(true));

  test("94 champions, exactly Smeech, Sona and Baron excluded", () => {
    const d = load();
    expect(d.champions.length).toBe(94);
    expect(d.champions.filter((c) => c.excluded).map((c) => c.name.en).sort()).toEqual(["Baron Nashor", "Smeech", "Sona"]);
  });

  test("29 locked champions you can be suggested, all with filled unlock text", () => {
    const d = load();
    const locked = d.champions.filter((c) => c.locked && !c.excluded);
    expect(locked.length).toBe(29);
    for (const c of d.champions.filter((c) => c.locked)) {
      expect(c.unlock?.en).toBeTruthy();
      expect(c.unlock?.pt).toBeTruthy();
      expect(c.unlock!.en).not.toContain("{");
      expect(c.unlock!.pt).not.toContain("{");
    }
  });

  test("unique and non-unique trait lists match the spec", () => {
    const d = load();
    const name = (id: string) => d.traits.find((t) => t.id === id)!.name.en;
    expect(d.traits.filter((t) => t.unique).map((t) => name(t.id)).sort()).toEqual([...UNIQUE].sort());
    expect(d.traits.filter((t) => !t.unique).map((t) => name(t.id)).sort()).toEqual([...NON_UNIQUE].sort());
    expect(d.traits.some((t) => t.name.en === "Mystical Instrument")).toBe(false);
  });

  test("activation breakpoints", () => {
    const d = load();
    const min = (n: string) => d.traits.find((t) => t.name.en === n)!.minUnits;
    expect(min("Jazz")).toBe(2);
    expect(min("Ionic Spark")).toBe(3);
    expect(min("K/DA")).toBe(3);
    expect(min("Heartsteel")).toBe(1);
    expect(min("R&B")).toBe(1);
    expect(min("Collab")).toBe(3);
    expect(min("Beach Pop")).toBe(3);
    expect(d.traits.every((t) => t.minUnits >= 1)).toBe(true);
  });

  test("21 emblem traits", () => {
    const d = load();
    const emblem = d.traits.filter((t) => t.emblem).map((t) => t.name.en).sort();
    expect(emblem).toEqual(NON_UNIQUE.filter((n) => !NO_EMBLEM.includes(n)).sort());
  });

  test("the two Akalis exclude each other", () => {
    const d = load();
    const kda = d.champions.find((c) => c.id === "DA_AkaliKDA19")!;
    const td = d.champions.find((c) => c.id === "DA_Akali_TrueDamage19")!;
    expect(kda.exclusiveWith).toBe(td.id);
    expect(td.exclusiveWith).toBe(kda.id);
  });

  test("40 Collab variations of 5-6 known champions", () => {
    const d = load();
    const ids = new Set(d.champions.map((c) => c.id));
    expect(d.collab.length).toBe(40);
    for (const v of d.collab) {
      expect(v.units.length).toBeGreaterThanOrEqual(5);
      expect(v.units.length).toBeLessThanOrEqual(6);
      for (const u of v.units) expect(ids.has(u)).toBe(true);
    }
  });
});

test("data is the 19.1 live build, not PBE", () => {
  const d = load();
  expect(d.release).toStartWith("rls-19.1.");
  expect(d.release).not.toContain("pbe");
  expect(d.traits.find((t) => t.id === "DA_Swiftstriker19")!.name.pt).toBe("Acelerado");
});
