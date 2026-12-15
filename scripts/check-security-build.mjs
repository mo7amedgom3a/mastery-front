import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const targets = [".open-next/assets", ".next/static"].filter((path) => existsSync(resolve(root, path)));
assert.ok(targets.length > 0, "no build output found; run the production build first");
for (const target of targets) {
  const maps = readdirSync(resolve(root, target), { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(".map"));
  assert.deepEqual(maps, [], `${target} still contains source maps: ${maps.slice(0, 5).join(", ")}`);
}
console.log(`storefront build security: no source maps in ${targets.join(", ")}`);
