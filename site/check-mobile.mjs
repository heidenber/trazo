// Mobile check: node site/check-mobile.mjs [outDir]. Run `npm run site:build` first.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("./dist", import.meta.url)));
const out = resolve(process.argv[2] ?? join(root, "..", ".shots"));
const chromePath =
  process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const WIDTHS = [360, 390, 414, 768, 900, 1024, 1280];
const MIN_TAP = 44;
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

// Runs in the page. Measures child rects: .board clips with overflow:hidden, so scrollWidth hides overflow.
function measure(minTap) {
  const vw = document.documentElement.clientWidth;
  const label = (e) => {
    const id = e.id ? `#${e.id}` : "";
    const cls =
      typeof e.className === "string" && e.className.trim()
        ? "." + e.className.trim().split(/\s+/).join(".")
        : "";
    const self = e.tagName.toLowerCase() + id + cls;
    const up = id || cls ? null : e.parentElement?.closest("[id], [class]");
    return up ? `${label(up)} > ${self}` : self;
  };
  const overflow = [],
    tap = [],
    out = new Set();
  for (const e of document.body.querySelectorAll("*")) {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    if (!r.width || !r.height || cs.visibility === "hidden" || cs.display === "none") continue;
    // The skip link parks above the viewport until focused.
    if (e.matches("a.skip") && (r.bottom <= 0 || r.right <= 0)) continue;
    if (r.right > vw + 1 || r.left < -1) {
      out.add(e);
      overflow.push({ e, el: label(e), left: Math.round(r.left), right: Math.round(r.right) });
    }
    // WCAG 2.5.8: inline links within running text are exempt from the target size.
    const inlineText =
      e.matches("a") &&
      cs.display === "inline" &&
      e.parentElement?.closest("p, li, td, figcaption");
    if (
      !inlineText &&
      e.matches("a, button, [role=tab], input, select, textarea") &&
      (r.width < minTap || r.height < minTap)
    )
      tap.push({
        el: label(e),
        w: Math.round(r.width),
        h: Math.round(r.height),
        text: (e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 24),
      });
  }
  // Report root offenders only: a child inside an overflowing ancestor is a symptom.
  const roots = overflow.filter((o) => {
    let p = o.e.parentElement;
    while (p && !out.has(p)) p = p.parentElement;
    return !p;
  });
  return { vw, overflow: roots.map(({ e, ...o }) => o), tap };
}

const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const file = resolve(root, "." + p);
  if (file !== root && !file.startsWith(root + sep)) return res.writeHead(403).end();
  try {
    res
      .writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" })
      .end(readFileSync(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}/`;

const profile = mkdtempSync(join(tmpdir(), "trazo-chrome-"));
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--hide-scrollbars",
    "--no-first-run",
  ],
  { stdio: "ignore" },
);
let ws,
  failed = 0;
try {
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    await new Promise((r) => setTimeout(r, 100));
    try {
      port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
    } catch {}
  }
  if (!port) throw new Error(`Chrome did not start (${chromePath}); set CHROME_PATH`);
  const { webSocketDebuggerUrl } = await (
    await fetch(`http://127.0.0.1:${port}/json/version`)
  ).json();
  ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((ok, no) => {
    ws.onopen = ok;
    ws.onerror = no;
  });
  let id = 0;
  const pending = new Map(),
    events = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.no(new Error(m.error.message)) : p.ok(m.result);
    } else events.push(m);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((ok, no) => {
      pending.set(++id, { ok, no });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const cmd = (m, p) => send(m, p, sessionId);
  const evalJs = async (expr) => {
    const r = await cmd("Runtime.evaluate", {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };
  await cmd("Page.enable");
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (f.endsWith(".png")) rmSync(join(out, f));

  for (const width of WIDTHS) {
    const rows = [];
    for (const lang of ["en", "es"])
      for (const theme of ["light", "dark"]) {
        await cmd("Emulation.setDeviceMetricsOverride", {
          width,
          height: 800,
          deviceScaleFactor: 1,
          mobile: width < 768,
        });
        events.length = 0;
        await cmd("Page.navigate", { url: `${base}?lang=${lang}` });
        while (!events.some((e) => e.method === "Page.loadEventFired"))
          await new Promise((r) => setTimeout(r, 50));
        await evalJs(`document.querySelector('.thm button[data-th="${theme}"]')?.click()`);
        await new Promise((r) => setTimeout(r, 400));
        const res = await evalJs(`(${measure})(${MIN_TAP})`);
        const { contentSize } = await cmd("Page.getLayoutMetrics");
        const shot = await cmd("Page.captureScreenshot", {
          format: "png",
          captureBeyondViewport: true,
          clip: { x: 0, y: 0, width, height: Math.ceil(contentSize.height), scale: 1 },
        });
        writeFileSync(join(out, `${width}-${lang}-${theme}.png`), Buffer.from(shot.data, "base64"));
        rows.push({ lang, theme, ...res });
      }
    const top = (key) => {
      const n = new Map();
      for (const r of rows) for (const v of r[key]) n.set(v.el, (n.get(v.el) ?? 0) + 1);
      return (
        [...n]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([k, c]) => `${k} x${c}`)
          .join(", ") || "-"
      );
    };
    const o = rows.reduce((s, r) => s + r.overflow.length, 0),
      t = rows.reduce((s, r) => s + r.tap.length, 0);
    if (o || t) failed++;
    console.log(
      `${width}px  overflow ${o}  tap<${MIN_TAP} ${t}  (${rows.map((r) => `${r.lang}/${r.theme}:${r.overflow.length}+${r.tap.length}`).join(" ")})`,
    );
    if (o) console.log(`   overflow: ${top("overflow")}`);
    if (t) console.log(`   tap: ${top("tap")}`);
  }
  console.log(`screenshots: ${out}`);
} finally {
  ws?.close();
  chrome.kill();
  server.close();
  await new Promise((r) => setTimeout(r, 300));
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {}
}
process.exit(failed ? 1 : 0);
