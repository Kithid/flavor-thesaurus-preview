import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";

const OUT_DIR = "/workspace/flavor-thesaurus/app/out";
const SHOT_DIR = "/workspace/flavor-thesaurus/visual-checks";
const REPORT_JSON = "/workspace/flavor-thesaurus/reports/v1.5-wave2-checks.json";
fs.mkdirSync(SHOT_DIR, { recursive: true });
const PREFIX = "/flavor-thesaurus-preview";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

const server = http.createServer((req, res) => {
  const clean = decodeURIComponent((req.url || "/").split("?")[0].split("#")[0]);
  let rel = clean.startsWith(PREFIX) ? clean.slice(PREFIX.length) || "/" : clean;
  let full = path.join(OUT_DIR, rel.replace(/^\/+/, ""));
  if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
    full = path.join(full, "index.html");
  }
  if (!fs.existsSync(full)) {
    res.writeHead(404);
    res.end("Not found: " + full);
    return;
  }
  const ext = path.extname(full);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(full).pipe(res);
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const BASE = "http://127.0.0.1:" + port + PREFIX;

const cdpPort = 19322 + Math.floor(Math.random() * 500);
const chrome = spawn("/usr/bin/google-chrome", [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
  "--hide-scrollbars", "--remote-debugging-port=" + cdpPort, "about:blank",
], { stdio: "ignore" });

async function waitForCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch("http://127.0.0.1:" + cdpPort + "/json/list");
      const list = await r.json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("Chrome CDP did not start");
}

const wsUrl = await waitForCdp();
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));

let msgId = 0;
const pending = new Map();
let consoleErrors = [];
let pageErrors = [];

ws.addEventListener("message", (ev) => {
  const data = JSON.parse(ev.data);
  if (data.id && pending.has(data.id)) {
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) reject(new Error(data.error.message));
    else resolve(data.result);
  } else if (data.method === "Runtime.consoleAPICalled" && data.params?.type === "error") {
    consoleErrors.push(data.params.args.map((a) => a.value ?? a.description).join(" "));
  } else if (data.method === "Runtime.exceptionThrown") {
    pageErrors.push(data.params?.exceptionDetails?.text || "exception");
  }
});

function cdp(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

await cdp("Page.enable");
await cdp("Runtime.enable");
await cdp("Network.enable");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function evalJs(expr) {
  const r = await cdp("Runtime.evaluate", { expression: "(" + expr + ")", returnByValue: true, awaitPromise: true });
  if (r?.exceptionDetails) throw new Error("evalJs error: " + r.exceptionDetails.text);
  return r?.result?.value;
}

async function setViewport(width, height, dpr = 2) {
  await cdp("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: dpr, mobile: width < 768,
  });
}

async function goto(url, waitMs = 1100) {
  consoleErrors = [];
  pageErrors = [];
  await cdp("Page.navigate", { url });
  await sleep(waitMs);
  await evalJs("document.fonts ? document.fonts.ready.then(() => true) : true");
  await sleep(150);
}

const results = { headers: {}, wave2: {}, search: {}, print: {}, pages: {}, shots: [], errors: [] };

async function shot(name) {
  const p = path.join(SHOT_DIR, "v15-wave2-" + name + ".png");
  const r = await cdp("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(p, Buffer.from(r.data, "base64"));
  results.shots.push(p);
  return p;
}

async function checkHealth(key) {
  const o = await evalJs("(() => ({ ov: document.documentElement.scrollWidth > document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, broken: [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src), lang: document.documentElement.lang }))()");
  o.console = consoleErrors.slice();
  o.pageErrs = pageErrors.slice();
  results.pages[key] = { ov: o.ov, broken: o.broken.length, console: o.console.length, pageErrs: o.pageErrs.length };
  if (o.ov || o.broken.length || o.console.length || o.pageErrs.length) {
    results.errors.push("health " + key + ": " + JSON.stringify(o));
  }
  return o;
}

const HDR_EXPR = [
  "(() => {",
  "  const vis = (e) => e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none';",
  "  const hdr = document.querySelector('header.masthead');",
  "  const sw = [...document.querySelectorAll('.lang-switch, .lang-switch-mobile')].find(vis);",
  "  const flags = sw ? [...sw.querySelectorAll('.lang-flag')].map(f => { const r = f.getBoundingClientRect(); return Math.round(r.width*10)/10 + 'x' + Math.round(r.height*10)/10; }) : [];",
  "  let volRow = null;",
  "  if (sw && sw.classList.contains('lang-switch-mobile')) { const p = sw.parentElement; const pr = p.getBoundingClientRect(); volRow = { h: Math.round(pr.height*10)/10, sw: p.scrollWidth, cw: p.clientWidth, wraps: pr.height > 18 }; }",
  "  return { hdrH: hdr ? Math.round(hdr.getBoundingClientRect().height*10)/10 : null, swClass: sw ? sw.className : null, swW: sw ? Math.round(sw.getBoundingClientRect().width*10)/10 : null, flags, volRow, ovX: document.documentElement.scrollWidth > window.innerWidth, swOv: sw ? sw.scrollWidth > sw.clientWidth + 1 : null };",
  "})()"
].join("\n");

const LOCALES = ["en", "sv", "uk"];

try {
  // 1. Headers & flags
  const viewports = [
    [1440, 900, "desktop-1440", 144, "15x10"],
    [1280, 800, "desktop-1280", 144, "15x10"],
    [1024, 800, "desktop-1024", 144, "15x10"],
    [390, 844, "mobile-390", 169, "12x8"],
    [360, 800, "mobile-360", 169, "12x8"],
  ];
  for (const [w, h, tag, expH, expFlag] of viewports) {
    await setViewport(w, h, 2);
    for (const l of LOCALES) {
      await goto(BASE + "/" + l + "/", 900);
      const info = await evalJs(HDR_EXPR);
      results.headers[l + "-" + tag] = info;
      const flagsOk = info.flags.length === 3 && info.flags.every((f) => f === expFlag);
      const volOk = !info.volRow || (Math.abs(info.volRow.h - 15) <= 0.5 && !info.volRow.wraps && info.volRow.sw <= info.volRow.cw + 1);
      if (Math.abs(info.hdrH - expH) > 0.5 || !flagsOk || !volOk || info.ovX || info.swOv) {
        results.errors.push("header " + l + "-" + tag + ": " + JSON.stringify(info));
      }
      await checkHealth(l + "-home-" + tag);
      if (tag === "desktop-1440") await shot("home-desktop-" + l);
      if (tag === "mobile-390") await shot("home-mobile-" + l);
    }
  }

  // 2. Wave 2 prose checks at 1440x900 (2x)
  await setViewport(1440, 900, 2);

  // 2a. Home & Daily Spotlight
  const homeTexts = {};
  for (const l of LOCALES) {
    await goto(BASE + "/" + l + "/", 900);
    homeTexts[l] = await evalJs("(() => ({ kickers: [...document.querySelectorAll('main .kicker')].map(e => e.textContent.trim()), deks: [...document.querySelectorAll('main .dek, main article p')].map(e => e.textContent.trim()).filter(Boolean).slice(0, 8) }))()");
  }
  results.wave2.homeSpotlight = {
    enDek0: homeTexts.en.deks[1]?.slice(0, 80),
    svDek0: homeTexts.sv.deks[1]?.slice(0, 80),
    ukDek0: homeTexts.uk.deks[1]?.slice(0, 80),
    svDiffersFromEn: homeTexts.sv.deks[1] !== homeTexts.en.deks[1],
    ukDiffersFromEn: homeTexts.uk.deks[1] !== homeTexts.en.deks[1],
    svHasRawContrasting: homeTexts.sv.kickers.some((k) => /^contrasting$/i.test(k)),
    ukHasRawContrasting: homeTexts.uk.kickers.some((k) => /^contrasting$/i.test(k)),
  };
  if (!results.wave2.homeSpotlight.svDiffersFromEn || !results.wave2.homeSpotlight.ukDiffersFromEn) {
    results.errors.push("homeSpotlight prose not localized: " + JSON.stringify(results.wave2.homeSpotlight));
  }
  if (results.wave2.homeSpotlight.svHasRawContrasting || results.wave2.homeSpotlight.ukHasRawContrasting) {
    results.errors.push("homeSpotlight raw contrasting kicker still present");
  }

  // 2b. Food pages: strawberry, saffron, dark-chocolate
  for (const slug of ["strawberry", "saffron", "dark-chocolate"]) {
    const snaps = {};
    for (const l of LOCALES) {
      await goto(BASE + "/" + l + "/foods/" + slug + "/", 1000);
      await checkHealth(l + "-food-" + slug);
      snaps[l] = await evalJs("(() => ({ dek: document.querySelector('main .dek')?.textContent.trim() || '', desc: document.querySelector('main .print-hide-brief')?.textContent.trim() || '', svgLabels: [...document.querySelectorAll('svg text')].map(t => t.textContent.trim()).filter(Boolean), sampleTd: [...document.querySelectorAll('main table td')].map(td => td.textContent.trim()).filter(Boolean).slice(0, 8) }))()");
      if (slug === "strawberry" && (l === "sv" || l === "uk")) {
        await shot("food-strawberry-" + l);
        const hasTongue = await evalJs("(() => { const el = document.querySelector('.tongue-svg-wrap'); if (el) { el.closest('section, .card')?.scrollIntoView({ block: 'center' }); return true; } return false; })()");
        if (hasTongue) { await sleep(300); await shot("tongue-" + l); }
      }
    }
    const check = {
      svDekOk: Boolean(snaps.sv.dek && snaps.sv.dek !== snaps.en.dek),
      ukDekOk: Boolean(snaps.uk.dek && snaps.uk.dek !== snaps.en.dek),
      svDescOk: Boolean(snaps.sv.desc && snaps.sv.desc !== snaps.en.desc),
      ukDescOk: Boolean(snaps.uk.desc && snaps.uk.desc !== snaps.en.desc),
      svTdDiffers: JSON.stringify(snaps.sv.sampleTd) !== JSON.stringify(snaps.en.sampleTd),
      ukTdDiffers: JSON.stringify(snaps.uk.sampleTd) !== JSON.stringify(snaps.en.sampleTd),
      svTongueEnglishLeak: snaps.sv.svgLabels.filter((s) => /^(Soft palate|Circumvallate|Foliate|Trigeminal|Fungiform|ANTERIOR TIP)/i.test(s)),
      ukTongueEnglishLeak: snaps.uk.svgLabels.filter((s) => /^(Soft palate|Circumvallate|Foliate|Trigeminal|Fungiform|ANTERIOR TIP)/i.test(s)),
    };
    results.wave2["food_" + slug] = check;
    if (!check.svDekOk || !check.ukDekOk || !check.svDescOk || !check.ukDescOk || !check.svTdDiffers || !check.ukTdDiffers || check.svTongueEnglishLeak.length || check.ukTongueEnglishLeak.length) {
      results.errors.push("food_" + slug + ": " + JSON.stringify(check));
    }
  }

  // 2c. Compound page: vanillin
  {
    const snaps = {};
    for (const l of LOCALES) {
      await goto(BASE + "/" + l + "/compounds/vanillin/", 1000);
      await checkHealth(l + "-compound-vanillin");
      snaps[l] = await evalJs("(() => { const txt = document.querySelector('main')?.innerText || ''; return { kicker: document.querySelector('main .kicker')?.textContent.trim() || '', dek: document.querySelector('main .dek')?.textContent.trim() || '', hasFormula: /C8H8O3|C\u2088H\u2088O\u2083/.test(txt), hasCas: txt.includes('121-33-5'), hasCid: txt.includes('1183') }; })()");
      if (l === "sv" || l === "uk") await shot("compound-vanillin-" + l);
    }
    const check = {
      svKickerDiff: snaps.sv.kicker !== snaps.en.kicker,
      ukKickerDiff: snaps.uk.kicker !== snaps.en.kicker,
      svDekDiff: snaps.sv.dek !== snaps.en.dek,
      ukDekDiff: snaps.uk.dek !== snaps.en.dek,
      universalOk: snaps.sv.hasFormula && snaps.sv.hasCas && snaps.sv.hasCid && snaps.uk.hasFormula && snaps.uk.hasCas && snaps.uk.hasCid,
    };
    results.wave2.compound_vanillin = check;
    if (!check.svKickerDiff || !check.ukKickerDiff || !check.svDekDiff || !check.ukDekDiff || !check.universalOk) {
      results.errors.push("compound_vanillin: " + JSON.stringify(check));
    }
  }

  // 2d. Flavor Note page: floral
  {
    const snaps = {};
    for (const l of LOCALES) {
      await goto(BASE + "/" + l + "/notes/floral/", 900);
      await checkHealth(l + "-note-floral");
      snaps[l] = await evalJs("document.querySelector('main .dek')?.textContent.trim() || ''");
    }
    results.wave2.note_floral = { svOk: Boolean(snaps.sv && snaps.sv !== snaps.en), ukOk: Boolean(snaps.uk && snaps.uk !== snaps.en) };
    if (!results.wave2.note_floral.svOk || !results.wave2.note_floral.ukOk) results.errors.push("note_floral: " + JSON.stringify(results.wave2.note_floral));
  }

  // 2e. Technique page: maillard-browning
  {
    const snaps = {};
    for (const l of LOCALES) {
      await goto(BASE + "/" + l + "/techniques/maillard-browning/", 900);
      await checkHealth(l + "-technique-maillard");
      snaps[l] = await evalJs("(() => { const txt = document.querySelector('main')?.innerText || ''; return { dek: document.querySelector('main .dek')?.textContent.trim() || '', hasEngMechLabel: txt.includes('How the chemistry works:'), paramLabels: [...document.querySelectorAll('.param-box > div:first-child')].map(e => e.textContent.trim()), paramVals: [...document.querySelectorAll('.param-box > div:last-child')].map(e => e.textContent.trim()) }; })()");
      if (l === "sv" || l === "uk") await shot("technique-maillard-" + l);
    }
    const check = {
      svDekOk: snaps.sv.dek !== snaps.en.dek,
      ukDekOk: snaps.uk.dek !== snaps.en.dek,
      svMechLocalized: !snaps.sv.hasEngMechLabel,
      ukMechLocalized: !snaps.uk.hasEngMechLabel,
      svParamsDiff: JSON.stringify(snaps.sv.paramLabels) !== JSON.stringify(snaps.en.paramLabels) && JSON.stringify(snaps.sv.paramVals) !== JSON.stringify(snaps.en.paramVals),
      ukParamsDiff: JSON.stringify(snaps.uk.paramLabels) !== JSON.stringify(snaps.en.paramLabels) && JSON.stringify(snaps.uk.paramVals) !== JSON.stringify(snaps.en.paramVals),
    };
    results.wave2.technique_maillard = check;
    if (!check.svDekOk || !check.ukDekOk || !check.svMechLocalized || !check.ukMechLocalized || !check.svParamsDiff || !check.ukParamsDiff) {
      results.errors.push("technique_maillard: " + JSON.stringify(check));
    }
  }

  // 2f. Explorers: Wheel, Network, Matrix, Compare
  {
    await goto(BASE + "/uk/explore/wheel/", 2200);
    await checkHealth("uk-wheel");
    const wheelUk = await evalJs("(() => { const pills = [...document.querySelectorAll('.toolbar .pill, .toolbar .btn')].map(e => e.textContent.trim()); const cap = document.querySelector('.score-caption')?.textContent.trim() || ''; const row = [...document.querySelectorAll('.ranked-family-label')].find(l => l.textContent.includes('Солодкий')); const g = row ? row.querySelector('svg')?.getBoundingClientRect() : null; return { pills, cap, sweetGlyph: g ? Math.round(g.width) + 'x' + Math.round(g.height) : null }; })()");
    results.wave2.wheel_uk = wheelUk;
    await shot("wheel-uk");
    if (wheelUk.sweetGlyph !== "15x15" || wheelUk.pills.includes("Foods") || wheelUk.pills.includes("View full page") || /Ranked 0/.test(wheelUk.cap)) {
      results.errors.push("wheel_uk: " + JSON.stringify(wheelUk));
    }
    for (const l of ["sv", "uk"]) {
      await goto(BASE + "/" + l + "/explore/network/", 2200);
      await checkHealth(l + "-network");
      await goto(BASE + "/" + l + "/explore/matrix/", 1800);
      await checkHealth(l + "-matrix");
      await goto(BASE + "/" + l + "/explore/compare/?kind=food&ids=strawberry,sweet-basil", 1800);
      await checkHealth(l + "-compare");
      const cmp = await evalJs("(() => { const txt = document.querySelector('main')?.innerText || ''; return { hasEngAligned: txt.includes('Aligned flavor profile'), hasEngTech: /\\bTechniques\\b/.test(txt), hasEngSubs: /\\bSubstitutions\\b/.test(txt), hasEngRationale: txt.includes('Shared methyl cinnamate') }; })()");
      results.wave2["compare_" + l] = cmp;
      await shot("compare-" + l);
      if (cmp.hasEngAligned || cmp.hasEngTech || cmp.hasEngSubs || cmp.hasEngRationale) {
        results.errors.push("compare_" + l + ": " + JSON.stringify(cmp));
      }
    }
  }

  // 2g. Search with Swedish & Ukrainian Wave 2 text
  {
    const queries = [
      ["sv", "öl", "/foods/"],
      ["sv", "fenolaldehyd", "/compounds/vanillin"],
      ["uk", "фенольний альдегід", "/compounds/vanillin"],
      ["uk", "полуниця", "/foods/strawberry"],
    ];
    for (const [l, q, expectSub] of queries) {
      await goto(BASE + "/" + l + "/search/?q=" + encodeURIComponent(q), 1500);
      await checkHealth(l + "-search-" + q);
      const hits = await evalJs("(() => { const out = []; for (const a of document.querySelectorAll('main a[href]')) { const h = a.getAttribute('href'); if (/\\/(foods|compounds|notes|techniques)\\/[^/]+/.test(h)) out.push(h); if (out.length >= 10) break; } return out; })()");
      const matched = hits.some((h) => h.includes(expectSub));
      results.search[l + ":" + q] = { count: hits.length, matched, top3: hits.slice(0, 3) };
      if (!matched) results.errors.push("search miss " + l + ":" + q + " -> " + JSON.stringify(hits.slice(0, 5)));
    }
  }

  // 3. 1-page A4 Print Staff Briefs (9 briefs: en/sv/uk x strawberry, saffron, salmon)
  await setViewport(1440, 900, 1);
  for (const l of LOCALES) {
    for (const slug of ["strawberry", "saffron", "salmon"]) {
      await goto(BASE + "/" + l + "/foods/" + slug + "/", 1000);
      const pdf = await cdp("Page.printToPDF", {
        paperWidth: 8.27, paperHeight: 11.69, printBackground: true, preferCSSPageSize: true,
      });
      const pp = path.join(SHOT_DIR, "v15-wave2-print-" + l + "-" + slug + ".pdf");
      fs.writeFileSync(pp, Buffer.from(pdf.data, "base64"));
      const info = execFileSync("pdfinfo", [pp], { encoding: "utf8" });
      const pages = Number((info.match(/^Pages:\s+(\d+)/m) || [])[1]);
      const size = (info.match(/^Page size:\s+(.*)$/m) || [])[1];
      results.print[l + "-" + slug] = { pages, size, path: pp };
      if (pages !== 1) results.errors.push("print " + l + "-" + slug + " pages=" + pages);
    }
  }
} catch (e) {
  results.errors.push("FATAL " + (e?.stack || String(e)));
} finally {
  ws.close();
  chrome.kill("SIGTERM");
  server.close();
}

fs.writeFileSync(REPORT_JSON, JSON.stringify(results, null, 2));
console.log("ERRORS:", results.errors.length);
if (results.errors.length) console.log(results.errors.join("\n"));
console.log("PRINT:", JSON.stringify(results.print));
console.log("SHOTS:", results.shots.length);
