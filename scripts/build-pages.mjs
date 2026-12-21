import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const apiDir = path.join(root, "src", "app", "api");
const tmpDir = path.join(root, ".pages-build-tmp");
const apiBackup = path.join(tmpDir, "api");

// Find all page.tsx files containing force-dynamic
function findPages(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "api") continue;
      findPages(full, acc);
    } else if (entry.name === "page.tsx") {
      acc.push(full);
    }
  }
  return acc;
}

const backups = new Map();

try {
  // 0. Sync canonical locales from ../locales into app/locales if present
  const parentLocales = path.resolve(root, "..", "locales");
  const appLocales = path.join(root, "locales");
  if (fs.existsSync(parentLocales)) {
    fs.rmSync(appLocales, { recursive: true, force: true });
    fs.cpSync(parentLocales, appLocales, { recursive: true });
  }

  // 1. Restore static assets
  execFileSync(process.execPath, [path.join(root, "scripts", "restore-assets.mjs")], {
    stdio: "inherit",
    cwd: root,
  });

  // 2. Temporarily move src/app/api out of the way (output: "export" forbids API route handlers)
  if (fs.existsSync(apiDir)) {
    fs.mkdirSync(tmpDir, { recursive: true });
    if (fs.existsSync(apiBackup)) fs.rmSync(apiBackup, { recursive: true, force: true });
    fs.renameSync(apiDir, apiBackup);
  }

  // 3. Temporarily strip export const dynamic = "force-dynamic" from pages
  const pages = findPages(path.join(root, "src", "app"));
  for (const pagePath of pages) {
    const original = fs.readFileSync(pagePath, "utf8");
    if (original.includes('export const dynamic = "force-dynamic";')) {
      backups.set(pagePath, original);
      const patched = original.replace(
        'export const dynamic = "force-dynamic";',
        'export const dynamic = "force-static";',
      );
      fs.writeFileSync(pagePath, patched, "utf8");
    }
  }

  // 4. Clean previous out/ and .next/
  fs.rmSync(path.join(root, "out"), { recursive: true, force: true });
  fs.rmSync(path.join(root, ".next"), { recursive: true, force: true });

  // 5. Run Next.js static export build
  const nextBin = path.join(root, "node_modules", ".bin", "next");
  execFileSync(nextBin, ["build"], {
    stdio: "inherit",
    cwd: root,
    env: {
      ...process.env,
      NEXT_STATIC_EXPORT: "1",
    },
  });

  // 6. Add .nojekyll to out/
  fs.writeFileSync(path.join(root, "out", ".nojekyll"), "");
  console.log("Static GitHub Pages build completed in out/");
} finally {
  // Restore patched pages
  for (const [pagePath, original] of backups.entries()) {
    fs.writeFileSync(pagePath, original, "utf8");
  }
  // Restore src/app/api
  if (fs.existsSync(apiBackup)) {
    fs.renameSync(apiBackup, apiDir);
  }
  if (fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

