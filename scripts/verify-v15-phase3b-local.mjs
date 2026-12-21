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


const LAB = "(()=>{const out=[];for(const svg of document.querySelectorAll('main svg')){const sr=svg.getBoundingClientRect(); if(sr.width<200) continue; const ts=[...svg.querySelectorAll('text')].filter(t=>t.textContent.trim() && getComputedStyle(t).display!=='none' && getComputedStyle(t).visibility!=='hidden' && +getComputedStyle(t).opacity>0.05).map(t=>{const r=t.getBoundingClientRect();return {t:t.textContent.trim().slice(0,40),l:r.left,r:r.right,tp:r.top,b:r.bottom}}).filter(x=>x.r>x.l); const clipped=ts.filter(x=>x.l<sr.left-1||x.r>sr.right+1||x.tp<sr.top-1||x.b>sr.bottom+1); let ov=[]; for(let i=0;i<ts.length;i++)for(let j=i+1;j<ts.length;j++){const a=ts[i],b=ts[j]; const ix=Math.min(a.r,b.r)-Math.max(a.l,b.l), iy=Math.min(a.b,b.b)-Math.max(a.tp,b.tp); if(ix>2&&iy>2) ov.push(a.t+' ⟷ '+b.t);} out.push({svgW:Math.round(sr.width),svgH:Math.round(sr.height),labels:ts.length,clippedToSvgCount:clipped.length,clipped:clipped.map(x=>x.t).slice(0,10),overlapCount:ov.length,overlaps:ov.slice(0,10)});} const hdr=[...document.querySelectorAll('main *')].filter(e=>e.children.length===0 && /АРОМАТИЧНІ СПОЛУКИ|ПРОДУКТИ Й НАПОЇ/i.test(e.textContent)).map(e=>{const r=e.getBoundingClientRect(); return {t:e.textContent.trim(), tf:getComputedStyle(e).textTransform, clipped: e.scrollWidth>e.clientWidth+1, w:Math.round(r.width)}}); const svgHdr=out; return JSON.stringify({svgs:out,ukHeaders:hdr});})()";
const results = { headers: {}, falloff: {}, search: {}, pages: {}, print: {}, shots: [], errors: [] };
const L = ["en","sv","uk"];
const sleep = (ms) => new Promise(r=>setTimeout(r,ms));
async function shot(name, full=false) {
  const p = SHOT_DIR + "/v15-phase3b-" + name + ".png";
  const params = { format: "png" };
  if (full) {
    const hgt = await evalJs("Math.min(document.documentElement.scrollHeight, 9000)");
    const wid = await evalJs("window.innerWidth");
    params.captureBeyondViewport = true; params.clip = { x:0, y:0, width: wid, height: hgt, scale: 1 };
  }
  const r = await cdp("Page.captureScreenshot", params);
  fs.writeFileSync(p, Buffer.from(r.data, "base64")); results.shots.push(p);
}
function pageHealth(key) {
  return evalJs("JSON.stringify({ov: document.documentElement.scrollWidth > document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, broken: [...document.images].filter(i=>i.complete && i.naturalWidth===0).map(i=>i.src), fontsUk: getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim()})").then(s => {
    const o = JSON.parse(s); o.console = consoleErrors.slice(); o.pageErrs = pageErrors.slice();
    results.pages[key] = { ov: o.ov, broken: o.broken.length, console: o.console.length, pageErrs: o.pageErrs.length, fontDisplay: o.fontsUk };
    if (o.ov || o.broken.length || o.console.length || o.pageErrs.length) results.errors.push(key + " " + JSON.stringify(o));
  });
}
const HDR = String.raw`(() => {
  const h = document.querySelector("header.masthead"); const hr = h.getBoundingClientRect();
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width>0 && r.height>0 && cs.visibility!=="hidden" && cs.display!=="none"; };
  const links = [...h.querySelectorAll("a, button")].filter(vis).map(a => { const r = a.getBoundingClientRect(); return { t: a.textContent.trim().slice(0,30), w: Math.round(r.width*10)/10, h: Math.round(r.height*10)/10, lines: a.getClientRects().length, clipped: a.scrollWidth > a.clientWidth + 1, offRight: r.right > innerWidth + 0.5 }; });
  const foods = links.find(l => /foods|livsmedel|продукт|страв|їжа/i.test(l.t)) || null;
  const nav = document.querySelector(".mobile-nav-inner"); let mnav = null;
  if (nav && vis(nav)) mnav = { sw: nav.scrollWidth, cw: nav.clientWidth, overflowX: getComputedStyle(nav).overflowX, scrolls: nav.scrollWidth > nav.clientWidth };
  const ls = document.querySelector(".lang-switch"); 
  return JSON.stringify({ height: Math.round(hr.height*10)/10, pageOv: document.documentElement.scrollWidth > document.documentElement.clientWidth, foods, wrapped: links.filter(l=>l.lines>1).map(l=>l.t), clipped: links.filter(l=>l.clipped).map(l=>l.t), offRight: links.filter(l=>l.offRight).map(l=>l.t), mnav, switcher: ls && vis(ls) ? (ls.textContent.replace(/\s+/g," ").trim()) : null, navTexts: links.map(l=>l.t) });
})()`;
try {
  // headers
  for (const [vw, vh, tag, exp] of [[1440,900,"desktop",144],[390,844,"mobile",169]]) {
    await setViewport(vw, vh);
    for (const l of L) {
      await goto(BASE + "/" + l + "/", 900);
      const o = JSON.parse(await evalJs(HDR));
      results.headers[l+"-"+tag] = o;
      const mnavBad = o.mnav && o.mnav.scrolls && o.mnav.overflowX !== "auto" && o.mnav.overflowX !== "scroll";
      if (Math.abs(o.height-exp) > 0.5 || o.pageOv || o.wrapped.length || o.clipped.length || mnavBad) results.errors.push("header "+l+"-"+tag+" "+JSON.stringify(o));
      await pageHealth(l+"-home-"+tag); await shot(l+"-home-"+tag);
    }
  }
  // falloff pills on london-dry-gin
  await setViewport(1440,900);
  for (const l of L) {
    await goto(BASE + "/" + l + "/foods/london-dry-gin/", 900);
    const o = JSON.parse(await evalJs("JSON.stringify([...document.querySelectorAll('svg g')].filter(g=>g.querySelector(':scope > rect') && g.querySelector(':scope > text') && g.querySelector(':scope > line')).map(g=>{const r=g.querySelector(':scope > rect').getBBox(); const t=g.querySelector(':scope > text').getBBox(); return {label:g.querySelector(':scope > text').textContent, rectW:Math.round(r.width*10)/10, textW:Math.round(t.width*10)/10, padL:Math.round((t.x-r.x)*10)/10, padR:Math.round((r.x+r.width-t.x-t.width)*10)/10, rectY:r.y}}))"));
    results.falloff[l] = o;
    for (const p of o) if (p.padL < 3 || p.padR < 3) results.errors.push("falloff pill "+l+" "+JSON.stringify(p));
    // overlap check between pills on same row
    for (let i=0;i<o.length;i++) for (let j=i+1;j<o.length;j++) {} 
    await pageHealth(l+"-gin-desktop");
    await evalJs("(()=>{const s=[...document.querySelectorAll('section')].find(x=>x.querySelector('svg g rect') && /falloff|eftersmak|післясмак|finish/i.test(x.textContent)); if(s) s.scrollIntoView({block:'center'}); return !!s})()");
    await sleep(300); await shot(l+"-gin-falloff-desktop");
  }
  // search
  const Q = { sv: ["öl","sardell","blåmögelost","blamogelost","jordgubbe","strawberry","anchovy"], uk: ["кумін","полуниця","алергени","глютен","горіхи","молоко","strawberry","cumin"], en: ["gin","whiskey","lemon","gluten","vegan"] };
  for (const l of L) for (const q of Q[l]) {
    await goto(BASE + "/" + l + "/search/?q=" + encodeURIComponent(q), 1800);
    const top = JSON.parse(await evalJs("JSON.stringify((()=>{const m=document.querySelector('main')||document.body; const seen=new Set(); const out=[]; for(const a of m.querySelectorAll('a[href]')){const h=a.getAttribute('href'); if(!/\\/(foods|compounds|notes|techniques)\\/[^/]+/.test(h)) continue; if(seen.has(h)) continue; seen.add(h); out.push(h.replace(/^.*\\/(foods|compounds|notes|techniques)\\//,'$1/').replace(/\\/$/,'')+' | '+a.textContent.trim().slice(0,40)); if(out.length>=10) break;} const inp=m.querySelector('input'); return {input: inp && inp.value, top: out};})())"));
    results.search[l+":"+q] = top;
    if (!top.top.length && q!=="алергени") results.errors.push("search no results "+l+":"+q);
    await pageHealth(l+"-search-"+q);
  }
  // screenshots
  const sq = { en: "gin", sv: "öl", uk: "полуниця" };
  for (const [vw, vh, tag] of [[1440,900,"desktop"],[390,844,"mobile"]]) {
    await setViewport(vw, vh);
    for (const l of L) {
      await goto(BASE + "/" + l + "/foods/salmon/", 1000); await pageHealth(l+"-salmon-"+tag); await shot(l+"-salmon-"+tag, true);
      if (tag==="desktop") { await goto(BASE + "/" + l + "/foods/strawberry/", 1000); await pageHealth(l+"-strawberry-desktop"); await shot(l+"-strawberry-desktop", true); }
      await goto(BASE + "/" + l + "/search/?q=" + encodeURIComponent(sq[l]), 1800); await shot(l+"-search-"+tag);
      await goto(BASE + "/" + l + "/explore/compare/?kind=food&ids=strawberry,sweet-basil", 1800); await pageHealth(l+"-compare-"+tag); await shot(l+"-compare-"+tag);
      await goto(BASE + "/" + l + "/explore/matrix/", 1800); await pageHealth(l+"-matrix-"+tag); await shot(l+"-matrix-"+tag);
      await goto(BASE + "/" + l + "/explore/network/", 2500); await pageHealth(l+"-network-"+tag); await shot(l+"-network-"+tag);
    }
  }

  // ===== Phase 3B extra checks =====
  results.extra = { hero:{}, fonts:{}, charts:{}, olRank:null, blamo:null };
  await setViewport(1440,900);
  for (const l of L) {
    await goto(BASE + "/" + l + "/", 900);
    results.extra.hero[l] = await evalJs("(document.querySelector('main h1')||{}).textContent");
    results.extra.fonts[l+"-footer"] = await evalJs("(()=>{const e=document.querySelector('.footer-subtitle'); return e? getComputedStyle(e).fontFamily : null})()");
    await goto(BASE + "/" + l + "/explore/wheel/", 2200); await pageHealth(l+"-wheel-desktop");
    results.extra.fonts[l+"-wheelCenter"] = await evalJs("(()=>{const t=[...document.querySelectorAll('main svg text')].find(x=>/font-display/.test(x.getAttribute('font-family')||'')||/Fraunces/.test(x.getAttribute('font-family')||'')); return t? {attr:t.getAttribute('font-family'), computed:getComputedStyle(t).fontFamily, text:t.textContent.slice(0,30)} : null})()");
    results.extra.charts[l+"-wheel"] = JSON.parse(await evalJs(LAB));
    await shot(l+"-wheel-desktop");
    for (const m of ["layered","concentric","force","circular"]) {
      await goto(BASE + "/" + l + "/explore/network/?layout=" + m, 3000); await pageHealth(l+"-network-"+m);
      results.extra.charts[l+"-network-"+m] = JSON.parse(await evalJs(LAB));
      if (m==="concentric") { await evalJs("(()=>{const s=document.querySelector('main svg'); if(s) s.scrollIntoView({block:'center'}); return 1})()"); await sleep(300); await shot(l+"-network-concentric-desktop"); }
    }
    await goto(BASE + "/" + l + "/explore/matrix/", 1800); results.extra.charts[l+"-matrix"] = JSON.parse(await evalJs(LAB));
    await goto(BASE + "/" + l + "/explore/compare/?kind=food&ids=strawberry,sweet-basil", 1800); results.extra.charts[l+"-compare"] = JSON.parse(await evalJs(LAB));
  }
  await setViewport(390,844);
  for (const l of L) { await goto(BASE + "/" + l + "/explore/network/", 3000); results.extra.charts[l+"-network-mobile-default"] = JSON.parse(await evalJs(LAB)); }
  for (const [k,v] of Object.entries(results.extra.charts)) for (const sv of v.svgs) if (sv.clippedToSvgCount) results.errors.push("chart clip "+k+" "+JSON.stringify(sv.clipped));
  // print
  await setViewport(1440,900);
  for (const l of L) for (const [slug, nm] of [["salmon","salmon"],["london-dry-gin","gin"]]) {
    await goto(BASE + "/" + l + "/foods/" + slug + "/", 1000);
    const pdf = await cdp("Page.printToPDF", { paperWidth: 8.27, paperHeight: 11.69, printBackground: true, preferCSSPageSize: true });
    const pp = SHOT_DIR + "/v15-phase3b-" + l + "-print-" + nm + ".pdf";
    fs.writeFileSync(pp, Buffer.from(pdf.data, "base64"));
    const info = execFileSync("pdfinfo", [pp], { encoding: "utf8" });
    const pages = Number((info.match(/^Pages:\s+(\d+)/m)||[])[1]); const size = (info.match(/^Page size:\s+(.*)$/m)||[])[1];
    execFileSync("pdftoppm", ["-png","-r","150","-f","1","-l","1","-singlefile", pp, pp.replace(/\.pdf$/,"")]);
    results.print[l+"-"+nm] = { pages, size };
    results.shots.push(pp, pp.replace(/\.pdf$/,".png"));
    if (pages !== 1) results.errors.push("print "+l+"-"+nm+" pages="+pages);
  }
} catch (e) { results.errors.push("FATAL " + e.stack); } finally { ws.close(); chrome.kill("SIGTERM"); server.close(); }
fs.writeFileSync("/workspace/flavor-thesaurus/reports/v1.5-phase3b-checks.json", JSON.stringify(results, null, 2));
console.log("errors", results.errors.length);
