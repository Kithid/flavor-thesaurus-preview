import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dataPath = path.join(root, "scripts", "static-assets.b64.json");
const assets = JSON.parse(fs.readFileSync(dataPath, "utf8"));

for (const [relPath, b64] of Object.entries(assets)) {
  const dest = path.join(root, relPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, Buffer.from(b64, "base64"));
  console.log(`Restored ${relPath} (${fs.statSync(dest).size} bytes)`);
}
