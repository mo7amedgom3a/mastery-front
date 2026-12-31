// Copies the libraries a lab surface may load (workers/labs-sandbox/libs.json) from node_modules
// into the sandbox Worker's static files: public/lib/<id>@<version>/<file>.
// It fails when an installed version is not the pinned one, so the Worker never serves a build
// nobody looked at. Run by `npm run labs:sandbox`, `labs:sandbox:deploy` and the sandbox tests.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const worker = join(root, "workers", "labs-sandbox");
const { libs } = JSON.parse(readFileSync(join(worker, "libs.json"), "utf8"));
const out = join(worker, "public", "lib");

rmSync(out, { recursive: true, force: true });
let failed = false;
for (const lib of libs) {
  const parts = [];
  for (const source of lib.sources) {
    // "pkg:path" takes a file from another package (htm for the preact bundle).
    const [pkg, path] = source.includes(":") ? source.split(":") : [lib.package, source];
    if (pkg === lib.package) {
      const installed = JSON.parse(readFileSync(join(root, "node_modules", pkg, "package.json"), "utf8")).version;
      if (installed !== lib.version) {
        console.error(`labs sandbox: ${pkg} is ${installed} in node_modules, libs.json pins ${lib.version}`);
        failed = true;
      }
    }
    parts.push(readFileSync(join(root, "node_modules", pkg, path), "utf8").replace(/\n\/\/# sourceMappingURL=.*$/m, ""));
  }
  if (lib.append) parts.push(lib.append);
  const dir = join(out, `${lib.id}@${lib.version}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, lib.file), parts.join("\n;\n"));
}
if (failed) process.exit(1);
console.log(`labs sandbox: ${libs.length} libraries copied to workers/labs-sandbox/public/lib`);
