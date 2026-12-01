// Bundles demo/main.ts (with the data) into one self-contained dist/demo.html.
// Run: bun run build:demo
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const out = await Bun.build({ entrypoints: [new URL("../demo/main.ts", import.meta.url).pathname], minify: true, format: "iife", target: "browser" });
if (!out.success) {
  console.error(out.logs);
  process.exit(1);
}
const js = (await out.outputs[0].text()).replace(/<\/script/gi, "<\\/script");
const html = readFileSync(new URL("../demo/index.html", import.meta.url), "utf8").replace("/*APP*/", () => js);
mkdirSync(new URL("../dist/", import.meta.url), { recursive: true });
writeFileSync(new URL("../dist/demo.html", import.meta.url), html);
console.log(`dist/demo.html: ${(html.length / 1024).toFixed(0)} KB`);
