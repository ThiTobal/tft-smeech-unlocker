import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";

// Smoke test: run the built demo's script against a tiny stub DOM and check the opening state renders boards.
test("built demo renders 3-buy boards for its sample Jazz opener", () => {
  const path = new URL("../dist/demo.html", import.meta.url);
  expect(existsSync(path)).toBe(true);
  const html = readFileSync(path, "utf8");
  const script = html.slice(html.lastIndexOf("<script>") + 8, html.lastIndexOf("</script>"));
  const els = new Map<string, any>();
  const el = (id: string) => {
    if (!els.has(id)) els.set(id, { id, textContent: "", innerHTML: "", value: "", placeholder: "", dataset: {}, setAttribute() {}, addEventListener() {} });
    return els.get(id);
  };
  const g: any = globalThis;
  g.document = { getElementById: el, documentElement: { lang: "" } };
  g.localStorage = { getItem: () => null, setItem() {} };
  const timers: Function[] = [];
  const realTimeout = g.setTimeout;
  g.setTimeout = (f: Function) => timers.push(f);
  new Function(script)();
  while (timers.length) timers.shift()!();
  g.setTimeout = realTimeout;
  expect(el("status").textContent).toBe("Closest boards: 3 units to find");
  expect(el("cards").innerHTML).toContain("Buy 3");
  expect(el("picker").innerHTML).toContain("Lucian");
});
