// Builds data/smeech-data.json from the raw snapshots in data/raw/.
// Run: bun run build:data
import { readFileSync, writeFileSync } from "node:fs";
import type { Champion, CollabVariation, SmeechData, Trait } from "../src/types";

const raw = (f: string) => JSON.parse(readFileSync(new URL(`../data/raw/${f}`, import.meta.url), "utf8"));
const snap = raw("metatft-live-snapshot.json");
const cheat: any[] = raw("cheatsheet-champions.json");
const collabRaw = raw("collab-variations.json");
const ov = raw("overrides.json");

const fail = (msg: string): never => {
  throw new Error(`build-data: ${msg}`);
};

// Traits: [id, en, pt, type, "b1/b2/..."]
const drop = new Set<string>(ov.drop);
const emblemSet = new Set<string>(snap.emblemTraits);
const traits: Trait[] = (snap.traits as any[])
  .filter(([id]) => !drop.has(id))
  .map(([id, en, pt, type, bps]) => {
    const minUnits = ov.minUnits[id] ?? Number(String(bps).split("/")[0]);
    if (!(minUnits >= 1)) fail(`trait ${en} has no usable breakpoint (${bps}); add it to overrides.minUnits`);
    return { id, name: { en, pt }, minUnits, unique: type === "unique", emblem: emblemSet.has(id) };
  })
  .sort((a, b) => a.id.localeCompare(b.id));
const traitByName = new Map(traits.map((t) => [t.name.en, t.id]));

// Unlocks from the cheat sheet: condition template + values.
const fill = (tpl: string, values: unknown[]) => tpl.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)]));
const unlockByName = new Map<string, { en: string; pt: string }>();
for (const c of cheat) {
  if (!c.unlock) continue;
  const name = ov.nameAliases[c.name] ?? c.name;
  unlockByName.set(name, { en: fill(c.unlock.condition.en, c.unlock.values), pt: fill(c.unlock.condition.pt, c.unlock.values) });
}

const excluded = new Set<string>(ov.excluded);
const champions: Champion[] = (snap.units as any[])
  .map(([id, en, pt, cost, traitNames]) => {
    const ts = String(traitNames)
      .split("|")
      .filter(Boolean)
      .map((n) => traitByName.get(n) ?? fail(`unknown trait "${n}" on ${en}`));
    const unlock = ov.unlockText[id] ?? unlockByName.get(en);
    const c: Champion = { id, name: { en, pt }, cost, traits: ts, locked: Boolean(unlock), excluded: excluded.has(id) };
    if (unlock) c.unlock = unlock;
    return c;
  })
  .sort((a, b) => a.id.localeCompare(b.id));

for (const name of unlockByName.keys())
  if (!champions.some((c) => c.name.en === name)) fail(`unlock for unknown champion "${name}"`);

const kda = champions.find((c) => c.id === "DA_AkaliKDA19") ?? fail("K/DA Akali missing");
const td = champions.find((c) => c.id === "DA_Akali_TrueDamage19") ?? fail("True Damage Akali missing");
kda.exclusiveWith = td.id;
td.exclusiveWith = kda.id;

const idByName = new Map(champions.map((c) => [c.name.en, c.id]));
const collab: CollabVariation[] = (collabRaw.variations as any[]).map((v) => ({
  id: v.id,
  units: v.units.map((n: string) => idByName.get(n) ?? fail(`unknown Collab champion "${n}"`)),
}));

const data: SmeechData = { release: snap.release, generated: snap.generated, traits, champions, collab };
writeFileSync(new URL("../data/smeech-data.json", import.meta.url), JSON.stringify(data, null, 1) + "\n");
console.log(`smeech-data.json: ${champions.length} champions, ${traits.length} traits, ${collab.length} Collab variations`);
