import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const bundles = [
  "static-assets.b64.json",
  "art-foods-b64-1.json",
  "art-foods-b64-2.json",
  "art-categories-b64.json",
  "art-techniques-b64.json",
];

let total = 0;
for (const bundle of bundles) {
  const dataPath = path.join(root, "scripts", bundle);
  if (!fs.existsSync(dataPath)) continue;
  const assets = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  for (const [relPath, b64] of Object.entries(assets)) {
    const dest = path.join(root, relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(b64, "base64"));
    total++;
  }
}
console.log(`Restored ${total} static binary assets.`);

