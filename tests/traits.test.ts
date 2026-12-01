import { describe, expect, test } from "bun:test";
import data from "../data/smeech-data.json";
import type { SmeechData } from "../src/types";
import { countTraits, makeCtx, unitTraits } from "../src/traits";

const D = data as SmeechData;
const ctx = makeCtx(D, null);
const count = (r: ReturnType<typeof countTraits>, trait: string) => r.traits.find((t) => t.trait === trait);

describe("countTraits", () => {
  test("Lucian + Bard: Jazz active, Hitmaker and Swiftstriker inactive", () => {
    const r = countTraits(ctx, ["DA_Lucian19", "DA_Bard19"], []);
    expect(count(r, "DA_Jazz19")).toEqual({ trait: "DA_Jazz19", count: 2, active: true });
    expect(count(r, "DA_Hitmaker19")).toEqual({ trait: "DA_Hitmaker19", count: 1, active: false });
    expect(count(r, "DA_Swiftstriker19")).toEqual({ trait: "DA_Swiftstriker19", count: 1, active: false });
    expect(r.active).toBe(1);
  });

  test("a duplicate champion counts once", () => {
    const a = countTraits(ctx, ["DA_Lucian19", "DA_Bard19"], []);
    const b = countTraits(ctx, ["DA_Lucian19", "DA_Lucian19", "DA_Bard19"], []);
    expect(b).toEqual(a);
  });

  test("unique traits never appear", () => {
    const r = countTraits(ctx, ["DA_Amumu19", "DA_Lucian19"], []);
    expect(r.traits.some((t) => t.trait === "DA_Amumu19_UniqueTrait")).toBe(false);
    expect(unitTraits(ctx, "DA_Amumu19")).toEqual([]);
  });

  test("an emblem on a board where everyone already has the trait adds nothing", () => {
    const r = countTraits(ctx, ["DA_Lucian19", "DA_Galio19"], ["DA_Jazz19"]);
    expect(count(r, "DA_Jazz19")!.count).toBe(2);
    expect(r.placement).toEqual([]);
  });

  test("an emblem goes on a unit without the trait", () => {
    const r = countTraits(ctx, ["DA_Lucian19", "DA_Katarina19"], ["DA_Jazz19"]);
    expect(count(r, "DA_Jazz19")).toEqual({ trait: "DA_Jazz19", count: 2, active: true });
    expect(r.placement).toEqual([{ emblem: "DA_Jazz19", unit: "DA_Katarina19" }]);
  });

  test("a unit holds at most 3 emblems", () => {
    const r = countTraits(ctx, ["DA_Amumu19"], ["DA_Jazz19", "DA_Mosher19", "DA_DemonVision19", "DA_Arcanist19"]);
    expect(r.placement.length).toBe(3);
  });

  test("Collab counts only for the picked variation", () => {
    const board = ["DA_Lillia19", "DA_Yunara19", "DA_Ezreal19"];
    const v3 = countTraits(makeCtx(D, 3), board, []);
    expect(count(v3, "DA_Collab19")).toEqual({ trait: "DA_Collab19", count: 3, active: true });
    expect(count(countTraits(ctx, board, []), "DA_Collab19")).toBeUndefined();
  });
});
