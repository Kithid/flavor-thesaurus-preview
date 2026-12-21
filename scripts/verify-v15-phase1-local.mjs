import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";

const OUT_DIR = "/workspace/flavor-thesaurus/app/out";
const SHOT_DIR = "/workspace/flavor-thesaurus/visual-checks";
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

const cdpPort = 19222 + Math.floor(Math.random() * 500);
const chrome = spawn("/usr/bin/google-chrome", [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  "--disable-dev-shm-usage",
  "--remote-debugging-port=" + cdpPort,
  "about:blank",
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

async function evalJs(expr) {
  const r = await cdp("Runtime.evaluate", { expression: "(" + expr + ")", returnByValue: true, awaitPromise: true });
  return r?.result?.value;
}

async function goto(url, waitMs = 600) {
  consoleErrors = [];
  pageErrors = [];
  await cdp("Page.navigate", { url });
  await new Promise((r) => setTimeout(r, waitMs));
  for (let i = 0; i < 20; i++) {
    const state = await evalJs("document.readyState");
    if (state === "complete") break;
    await new Promise((r) => setTimeout(r, 100));
  }
  await new Promise((r) => setTimeout(r, 250));
}

async function setViewport(width, height) {
  await cdp("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 768,
  });
}

async function screenshot(filePath) {
  const r = await cdp("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(filePath, Buffer.from(r.data, "base64"));
}

const results = { redirects: {}, switcher: {}, viewports: {}, explorers: {}, print_brief: {}, errors: [] };

try {
  await setViewport(1440, 900);

  // 1. Redirect tests
  for (const [src, expected] of [
    ["/", BASE + "/en/"],
    ["/foods/strawberry/", BASE + "/en/foods/strawberry/"],
    ["/search/?q=gin", BASE + "/en/search/?q=gin"],
  ]) {
    await goto(BASE + src, 500);
    const finalUrl = await evalJs("window.location.href");
    const ok = finalUrl === expected;
    results.redirects[src] = { finalUrl, ok };
    if (!ok) results.errors.push("Redirect " + src + ": got " + finalUrl + ", expected " + expected);
  }

  // 2. Language switcher click test on /en/foods/strawberry/
  await goto(BASE + "/en/foods/strawberry/", 450);
  await evalJs("document.querySelector('.lang-switch a[hreflang=sv]').click()");
  await new Promise((r) => setTimeout(r, 500));
  const svUrl = await evalJs("window.location.href");
  await evalJs("document.querySelector('.lang-switch a[hreflang=uk]').click()");
  await new Promise((r) => setTimeout(r, 500));
  const ukUrl = await evalJs("window.location.href");
  await evalJs("document.querySelector('.lang-switch a[hreflang=en]').click()");
  await new Promise((r) => setTimeout(r, 500));
  const enUrl = await evalJs("window.location.href");
  const swOk = svUrl.endsWith("/sv/foods/strawberry/") && ukUrl.endsWith("/uk/foods/strawberry/") && enUrl.endsWith("/en/foods/strawberry/");
  results.switcher = { svUrl, ukUrl, enUrl, ok: swOk };
  if (!swOk) results.errors.push("Switcher failed: " + JSON.stringify(results.switcher));

  // 3. Desktop (1440x900) and Mobile (390x844) checks across /en/, /sv/, /uk/
  const inspectExpr = [
    "(() => {",
    "  const html = document.documentElement;",
    "  const header = document.querySelector('header.masthead');",
    "  const hRect = header ? header.getBoundingClientRect() : null;",
    "  const cs = getComputedStyle(html);",
    "  const wm = document.querySelector('.masthead-wordmark');",
    "  const wmFont = wm ? getComputedStyle(wm).fontFamily : '';",
    "  const brokenImgs = [...document.querySelectorAll('img')].filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src'));",
    "  return {",
    "    lang: html.getAttribute('lang'),",
    "    title: document.title,",
    "    headerHeight: hRect ? Math.round(hRect.height) : null,",
    "    overflowX: document.documentElement.scrollWidth > window.innerWidth,",
    "    scrollW: document.documentElement.scrollWidth,",
    "    innerW: window.innerWidth,",
    "    fontDisplay: cs.getPropertyValue('--font-display').trim(),",
    "    fontSans: cs.getPropertyValue('--font-sans').trim(),",
    "    wordmarkFont: wmFont,",
    "    brokenImgs,",
    "  };",
    "})()",
  ].join("\n");

  for (const [vpName, w, h] of [["desktop", 1440, 900], ["mobile", 390, 844]]) {
    await setViewport(w, h);
    for (const loc of ["en", "sv", "uk"]) {
      for (const [rKey, route] of [["home", "/" + loc + "/"], ["strawberry", "/" + loc + "/foods/strawberry/"]]) {
        await goto(BASE + route, 450);
        const info = await evalJs(inspectExpr);
        const key = vpName + "_" + loc + "_" + rKey;
        results.viewports[key] = { ...info, consoleErrs: consoleErrors.length, pageErrs: pageErrors.length };
        if (consoleErrors.length || pageErrors.length || info.brokenImgs.length || info.overflowX) {
          results.errors.push(key + ": console=" + JSON.stringify(consoleErrors) + " page=" + JSON.stringify(pageErrors) + " imgs=" + JSON.stringify(info.brokenImgs) + " overflow=" + info.overflowX);
        }
        if (rKey === "home" || (loc !== "sv" && rKey === "strawberry")) {
          await screenshot(path.join(SHOT_DIR, "v15-phase1-local-" + loc + "-" + rKey + "-" + vpName + ".png"));
        }
      }
    }
  }

  // 4. Explorers & Search on /en/ (desktop)
  await setViewport(1440, 900);
  for (const route of ["/en/search/?q=gin", "/en/explore/network/", "/en/explore/wheel/", "/en/explore/matrix/", "/en/explore/compare/"]) {
    await goto(BASE + route, 600);
    const ov = await evalJs("document.documentElement.scrollWidth > window.innerWidth");
    results.explorers[route] = { consoleErrs: consoleErrors.length, pageErrs: pageErrors.length, overflowX: ov };
    if (consoleErrors.length || pageErrors.length || ov) {
      results.errors.push("explorer " + route + ": console=" + JSON.stringify(consoleErrors) + " page=" + JSON.stringify(pageErrors) + " ov=" + ov);
    }
  }

  // 5. Print Staff Brief 1-page check (Salmon & London Dry Gin on A4)
  for (const slug of ["salmon", "london-dry-gin"]) {
    await goto(BASE + "/en/foods/" + slug + "/", 450);
    const pdf = await cdp("Page.printToPDF", {
      paperWidth: 8.27,
      paperHeight: 11.69,
      printBackground: true,
      preferCSSPageSize: true,
    });
    const tmpPdf = "/tmp/v15-brief-" + slug + ".pdf";
    fs.writeFileSync(tmpPdf, Buffer.from(pdf.data, "base64"));
    const pdfInfo = execFileSync("pdfinfo", [tmpPdf], { encoding: "utf8" });
    fs.unlinkSync(tmpPdf);
    const m = pdfInfo.match(/^Pages:\s+(\d+)/m);
    const pages = m ? Number(m[1]) : -1;
    results.print_brief[slug] = { a4_pages: pages, ok: pages === 1 };
    if (pages !== 1) results.errors.push("Print brief " + slug + ": " + pages + " pages (expected 1)");
  }
} finally {
  ws.close();
  chrome.kill("SIGTERM");
  server.close();
}

console.log(JSON.stringify(results, null, 2));
if (results.errors.length) process.exit(1);
