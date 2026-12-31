// @ts-nocheck -- throwaway e2e proof
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as Http from "node:http"; import * as P from "node:path"; import { it } from "vite-plus/test";
import { out, sleep, startServer } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts"; import * as K from "./e2eKit.ts";
const L = K.LABEL, DRAFT = "fuzz buzz";
const run = (cmd, args, timeout = 25_000) => { const r = CP.spawnSync(cmd, args, { encoding: "utf8", timeout }); return `${r.stdout ?? ""}${r.stderr ?? ""}`.trim(); };
const osa = (s) => run("osascript", ["-e", s]).slice(0, 400);
const type = (t) => osa(`tell application "System Events" to keystroke "${t}"`);
const key = (c, mod = "") => osa(`tell application "System Events" to key code ${c}${mod ? ` using ${mod} down` : ""}`);
const [LEFT, RETURN, SPACE, BACK, ESC] = [123, 36, 49, 51, 53];
// Runs in the page: only reads state and logs where key presses and typed text go.
const HOOK = `<script>(() => {
  const w = window; w.__log = []; w.__ev = []; w.__focusAt = w.__inertAt = 0; w.__strip = false;
  addEventListener("focusin", (e) => { if (!w.__focusAt && e.target.closest?.("[data-app-modal]")) w.__focusAt = performance.now(); }, true);
  new MutationObserver((l) => { for (const m of l) if (m.target.inert && w.__box() && m.target.contains(w.__box())) { if (!w.__inertAt) w.__inertAt = performance.now(); if (w.__strip) m.target.inert = false; } }).observe(document, { subtree: true, attributes: true, attributeFilter: ["inert"] });
  w.__reset = () => { w.__log.length = w.__ev.length = 0; w.__focusAt = w.__inertAt = 0; };
  w.__leaks = () => { const o = { before: 0, leaked: 0, safe: 0, leakAt: [] }; let k = null; const end = () => { if (!k) return; if (k.to === "message box") o.before++; else if (k.box) { o.leaked++; o.leakAt.push(Math.round(k.t - w.__focusAt)); } else o.safe++; }; for (const [t, kind, to, key] of w.__ev) { if (kind === "k") { if (key !== "a") continue; end(); k = { t, to, box: false }; } else if (k && to === "message box") k.box = true; } end(); return { ...o, gap: w.__inertAt && w.__focusAt ? Math.round(w.__inertAt - w.__focusAt) : null }; }; const name = (e) => !e ? "none" : e === document.body ? "body" : e.closest?.('[contenteditable="true"]') ? "message box" : e.matches?.("[data-app-modal]") ? "modal" : e.closest?.("[data-app-modal]") ? "in modal:" + e.tagName + ":" + (e.getAttribute("aria-label") || e.getAttribute("placeholder") || "") : e.tagName + ":" + (e.getAttribute("aria-label") || e.getAttribute("placeholder") || "");
  w.__name = name; for (const t of ["keydown", "beforeinput"]) addEventListener(t, (e) => (w.__log.push(t + " " + (e.key ?? e.inputType) + " > " + name(e.target)), w.__ev.push([performance.now(), t === "keydown" ? "k" : "i", name(e.target), e.key ?? e.data])), true);
  w.__box = () => [...document.querySelectorAll('[contenteditable="true"]')].filter((e) => !e.closest("[data-app-modal]") && e.getBoundingClientRect().width).at(-1);
  w.__state = () => { const box = w.__box(), s = getSelection(); let caret = null; if (box && s.rangeCount && box.contains(s.anchorNode)) { const r = document.createRange(); r.selectNodeContents(box); r.setEnd(s.anchorNode, s.anchorOffset); caret = r.toString().length; } return { modal: document.querySelector("[data-app-modal]")?.getAttribute("aria-label") ?? null, path: location.pathname.split("/")[1], box: box ? box.innerText.trim() : null, active: name(document.activeElement), caret, sel: s.type }; };
  w.__at = (r) => { const left = w.mozInnerScreenX ?? screenX, top = w.mozInnerScreenY ?? screenY + outerHeight - innerHeight; return [Math.round(left + r.x + r.width / 2), Math.round(top + r.y + r.height / 2)]; };
  (async () => { for (;;) { try { const c = await (await fetch("/__e2e/next")).text(); if (!c) continue; let v; try { v = await (0, eval)(c); } catch (e) { v = { threw: String(e) }; } await fetch("/__e2e/done", { method: "POST", body: JSON.stringify(v ?? null) }); } catch { await new Promise((r) => setTimeout(r, 200)); } } })();
})()</script>`;
const proxy = async (port) => {
  let waiting = null, cmd = null, done = null; const pump = () => { if (waiting && cmd) { waiting.end(cmd); waiting = null; cmd = null; } };
  const to = (q) => ({ host: "127.0.0.1", port, path: q.url, method: q.method, headers: { ...q.headers, "accept-encoding": "identity" } });
  const s = Http.createServer((q, r) => {
    if (q.url === "/__e2e/next") { waiting?.end(""); waiting = r; r.on("close", () => { if (waiting === r) waiting = null; }); return pump(); }
    if (q.url === "/__e2e/done") { let b = ""; q.on("data", (d) => (b += d)).on("end", () => { r.end(); done?.(JSON.parse(b)); }); return; }
    const f = Http.request(to(q), (x) => { const h = { ...x.headers }; delete h["content-security-policy"];
      if (!/text\/html/.test(h["content-type"] ?? "")) { r.writeHead(x.statusCode, h); return x.pipe(r); }
      const bs = []; x.on("data", (d) => bs.push(d)).on("end", () => { const t = Buffer.concat(bs).toString().replace(/<head[^>]*>/, (m) => m + HOOK); delete h["content-length"]; delete h.etag; h["cache-control"] = "no-store"; r.writeHead(x.statusCode, h); r.end(t); }); });
    f.on("error", () => r.destroy()); r.on("close", () => f.destroy()); q.pipe(f); });
  s.on("upgrade", (q, c, h) => { const f = Http.request(to(q)); f.on("upgrade", (x, u, uh) => { c.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(x.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n")}\r\n\r\n`); if (uh.length) c.write(uh); if (h.length) u.write(h); u.pipe(c); c.pipe(u); u.on("error", () => c.destroy()); c.on("error", () => u.destroy()); }); f.on("error", () => c.destroy()); f.end(); });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const js = (code, ms = 15_000) => new Promise((res, no) => { const t = setTimeout(() => { cmd = null; done = null; no(new Error(`page did not answer: ${code.slice(0, 80)}`)); }, ms); done = (v) => { clearTimeout(t); done = null; res(v); }; cmd = code; pump(); });
  return { js, origin: `http://127.0.0.1:${s.address().port}`, close: () => { s.closeAllConnections(); s.close(); } };
};
const click = (p) => D.drag([p, p], 0.03);
/** Real key events: opens with Command+U, or leaves opening to a click, then plain a keys at the given times in ms. */
const keysAt = (at, cmdU, pt, c = 0) => run("osascript", ["-l", "JavaScript", "-e", `ObjC.import("CoreGraphics"); const k=(c,d,f)=>{const e=$.CGEventCreateKeyboardEvent($(),c,d); $.CGEventSetFlags(e,f); $.CGEventPost($.kCGHIDEventTap,e);}; const m=(t)=>$.CGEventPost($.kCGHIDEventTap,$.CGEventCreateMouseEvent($(),t,$.CGPointMake(${pt?.[0] ?? 0},${pt?.[1] ?? 0}),$.kCGMouseButtonLeft)); ${cmdU ? "k(32,true,$.kCGEventFlagMaskCommand); k(32,false,$.kCGEventFlagMaskCommand);" : "m($.kCGEventMouseMoved); delay(0.2); m($.kCGEventLeftMouseDown); delay(0.03); m($.kCGEventLeftMouseUp);"} const t0=Date.now(); for (const t of ${JSON.stringify(at)}) { while (Date.now()-t0<t) delay(0.001); k(${c},true,0); k(${c},false,0); } "sent in "+(Date.now()-t0)`]);
const APPS = { safari: "Safari", chrome: "Google Chrome", firefox: "Firefox" };
it("keys typed right after a page opens in the modal", async () => {
  D.os(); const t0 = Date.now(); const env = { ...process.env }; delete env.VITEST; delete env.NODE_ENV;
  D.sh("vp", ["run", "--filter", "@t3tools/web", "build"], { shell: true, env }); out(`${L} web build ${Math.round((Date.now() - t0) / 1000)} s`);
  const root = K.tmp("modal"), home = P.join(root, "home"), md = P.join(root, "reply.md"), ctl = P.join(root, "ctl"); FS.writeFileSync(md, "The cart total now includes the discount. The tests pass.");
  FS.mkdirSync(P.join(home, "userdata"), { recursive: true }); FS.writeFileSync(P.join(home, "userdata", "settings.json"), JSON.stringify({ providerInstances: D.acp(md, ctl) }));
  const proj = K.repo(P.join(root, "acme-shop")), srv = await startServer(home), px = await proxy(srv.port); const { js } = px;
  const prompts = () => (FS.existsSync(`${ctl}.prompts`) ? FS.readFileSync(`${ctl}.prompts`, "utf8").trim().split("\n").length : 0);
  try {
    const thread = await D.startThread(home, proj, "Fix the cart total"); const { environmentId } = await (await fetch(`${srv.origin}/.well-known/t3/environment`)).json();
    for (const [b, app] of (L.endsWith("safari") ? [["safari", "Safari"], ["paint", "Safari"]] : Object.entries(APPS).slice(1))) {
      run("sudo", ["-n", "xattr", "-dr", "com.apple.quarantine", `/Applications/${app}.app`]);
      if (!FS.existsSync(`/Applications/${app}.app`)) { out(`${L} ${b} is not installed`); continue; }
      const S = () => js("__state()"), log = () => js("__log.splice(0)");
      const shot = (n) => D.screen(`${b}-${n}`, 1024);
      try {
        const v = run("defaults", ["read", `/Applications/${app}.app/Contents/Info`, "CFBundleShortVersionString"]);
        const token = /#token=([^\s\x1b]+)/.exec(D.deskCli(home, ["pair"]).stdout)?.[1], url = `${px.origin}/pair#token=${token}`;
        if (b === "paint") for (const k of ["useGPUProcessForDOMRenderingEnabled", "acceleratedDrawingEnabled", "canvasUsesAcceleratedDrawing", "acceleratedCompositingEnabled"]) run("defaults", ["write", "com.apple.Safari", `WebKitPreferences.${k}`, "-bool", "false"]);
        if (app === "Safari") run("open", ["-a", app, url]); else run("open", ["-na", app, "--args", ...(b === "chrome" ? ["--no-first-run", "--no-default-browser-check", "--use-mock-keychain", `--user-data-dir=${P.join(root, "cr")}`] : ["-no-remote", "-profile", (FS.mkdirSync(P.join(root, "ff")), FS.writeFileSync(P.join(root, "ff", "user.js"), 'user_pref("browser.aboutwelcome.enabled", false);user_pref("datareporting.policy.dataSubmissionEnabled", false);user_pref("browser.shell.checkDefaultBrowser", false);user_pref("termsofuse.bypassNotification", true);'), P.join(root, "ff"))]), url]);
        await sleep(9000); osa(`tell application "${app}" to activate`); osa(`tell application "System Events" to tell process "${b === "firefox" ? "firefox" : app}"\nset position of window 1 to {0, 30}\nset size of window 1 to {1024, 720}\nend tell`);
        await K.until(async () => { const p = (await S().catch(() => null))?.path; if (p === environmentId) return true; if (p && p !== "pair") await js(`void setTimeout(() => { location.href = ${JSON.stringify(`/${environmentId}/${thread}`)} }, 50)`).catch(() => {}); await sleep(4000); return false; }, 45_000, "thread page"); D.declineNetwork();
        await K.until(async () => (await S().catch(() => null))?.box !== undefined && (await S()).box !== null, 30_000, "message box"); out(`${L} ${b} ${v} ready ${JSON.stringify(await js("({ua: navigator.userAgent.slice(-40), w: innerWidth, h: innerHeight})"))}`);
        const boxAt = () => js("(() => { const r = __box().getBoundingClientRect(); return __at({ x: r.right - 30, y: r.bottom - 8, width: 0, height: 0 }); })()");
        const draft = async () => { for (let i = 0; i < 3; i++) { click(await boxAt()); await sleep(250); key(0, "command"); key(BACK); type(DRAFT); await sleep(200); for (let n = 0; n < 4; n++) key(LEFT); await sleep(250); const s = await S(); if (s.box === DRAFT && s.caret === 5) return; out(`${L} ${b} draft try ${i}: ${JSON.stringify(s)}`); } throw new Error("no draft"); };
        const settingsAt = () => js(`(() => { const e = [...document.querySelectorAll("button, a")].find((e) => (e.getAttribute("aria-label") ?? e.innerText).trim() === "Settings" && e.getBoundingClientRect().width); return e ? __at(e.getBoundingClientRect()) : [...document.querySelectorAll("button, a")].map((e) => e.getAttribute("aria-label") ?? e.innerText.slice(0, 20)).slice(0, 40); })()`);
        const OPEN = { "Settings, mouse": async () => { const p = await settingsAt(); if (typeof p[0] !== "number") throw new Error(`no Settings button: ${p}`); click(p); }, "Usage, shortcut": async () => { osa('tell application "System Events" to keystroke "u" using command down'); }, "Settings, palette": async () => { osa('tell application "System Events" to keystroke "k" using command down'); await sleep(700); type("open settings"); await sleep(700); key(RETURN); } };
        if (b === "paint") {
          await draft(); await sleep(600); await shot("1-draft"); let l; for (let i = 0; i < 10 && !l?.leaked; i++) { await draft(); await js("__reset()"); keysAt([25 + i * 3], true); await K.until(async () => (await S()).modal, 8000, "modal"); await sleep(1500); l = await js("__leaks()"); if (i === 0 || l.leaked) await shot("2-usage"); for (let k = 0; k < 3 && (await S()).modal; k++) { key(ESC); await sleep(900); } out(`${L} paint ${i} ${JSON.stringify(l)} "${(await S()).box}"`); }
          await shot("3-closed"); click(await settingsAt()); await sleep(2000); await shot("4-settings"); key(ESC); await sleep(900); osa(`tell application "${app}" to quit`); continue;
        }
        const tally = {};
        for (const [name, open] of Object.entries(OPEN)) for (let i = 0; i < 3; i++) {
          try {
            await draft(); const n = prompts(); await js("__reset()"); await open(); await K.until(async () => (await S()).modal, 8000, "modal"); await sleep(600);
            const a = await S(); await log(); if (i === 0) await shot(`${name.replace(/\W+/g, "-")}-open`);
            type("abc"); await sleep(250); const typed = await S(); if (i === 0) await shot(`${name.replace(/\W+/g, "-")}-typed`);
            key(SPACE); key(BACK); key(RETURN); await sleep(1500); const sent = prompts() - n, z = await S(), keys = await log(); if (i === 0) await shot(`${name.replace(/\W+/g, "-")}-enter`);
            const y = (tally[name] ??= { runs: 0, draftChanged: 0, sent: 0, escClosed: 0 }); y.runs++; if (typed.box !== DRAFT || z.box !== DRAFT) y.draftChanged++; if (sent) y.sent++;
            for (let k = 0; k < 3 && (await S()).modal; k++) { key(ESC); await sleep(700); if (k === 0 && !(await S()).modal) y.escClosed++; }
            const closed = await S(); type("z"); await sleep(300); const after = await S();
            out(`${L} ${b} | ${name} ${i + 1} | open ${JSON.stringify(a)} | after abc "${typed.box}" | after Enter "${z.box}" sent ${sent} | closed ${JSON.stringify(closed)} | then z "${after.box}" caret ${after.caret} | ${i === 0 ? keys.join(", ") : ""}`);
            if (sent) await sleep(1500);
          } catch (e) { out(`${L} ${b} STOPPED ${name} ${i + 1}: ${String(e.message ?? e).slice(0, 500)} ${JSON.stringify(await S().catch(() => null))}`); await shot(`stopped-${name.replace(/\W+/g, "-")}-${i}`); for (let k = 0; k < 2; k++) { key(ESC); await sleep(500); } }
        }
        // Keys through the opening itself: a burst every 12 ms, then single keys at a fast typist's pace.
        const sum = {}; const one = async (name, at, mouse) => { try { await draft(); await js("__reset()"); const p = mouse ? await settingsAt() : null; const sent = keysAt(at, !mouse, p); await K.until(async () => (await S()).modal, 8000, "modal"); await sleep(500); const l = await js("__leaks()"), z = await S(); const y = (sum[name] ??= { opens: 0, opensWithLeak: 0, leaked: 0, safe: 0, before: 0, gaps: [] }); y.opens++; y.opensWithLeak += l.leaked ? 1 : 0; y.leaked += l.leaked; y.safe += l.safe; y.before += l.before; y.gaps.push(l.gap); out(`${L} ${b} | ${name} | ${JSON.stringify(l)} | draft "${z.box}" | ${sent}`); } catch (e) { out(`${L} ${b} STOPPED ${name}: ${String(e.message ?? e).slice(0, 300)}`); } for (let k = 0; k < 3 && (await S()).modal; k++) { key(ESC); await sleep(600); } };
        const burst = Array.from({ length: 40 }, (_, i) => i * 12);
        for (let i = 0; i < 6; i++) await one("burst, Usage shortcut", burst, false); for (let i = 0; i < 6; i++) await one("burst, Settings mouse", burst, true);
        for (const d of [30, 60, 90, 120, 150, 200]) for (let i = 0; i < 2; i++) await one("one key, Usage shortcut", [d], false);
        // Enter at the same moment, and text selected in the thread.
        if (b === "safari") for (let i = 0; i < 8; i++) { try { await draft(); const n = prompts(); await js("__reset()"); keysAt([24 + i * 3], true, null, RETURN); await K.until(async () => (await S()).modal, 8000, "modal"); await sleep(1500); out(`${L} ${b} ENTER ${24 + i * 3} ms: sent ${prompts() - n}, draft ${JSON.stringify((await S()).box)}, ${(await log()).join(", ")}`); } catch (e) { out(`${L} ${b} STOPPED enter: ${String(e.message ?? e).slice(0, 200)}`); } for (let k = 0; k < 3 && (await S()).modal; k++) { key(ESC); await sleep(600); } }
        try { const pick = await js(`(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.data.includes("includes the discount")) { getSelection().setBaseAndExtent(n, 0, n, 14); return String(getSelection()); } return null; })()`); osa('tell application "System Events" to keystroke "u" using command down'); await sleep(1500); const m = await S(), under = await js("String(getSelection())"); key(ESC); await sleep(1000); out(`${L} ${b} SELECTED "${pick}" | under ${m.modal} "${under}" | closed "${await js("String(getSelection())")}"`); } catch (e) { out(`${L} ${b} STOPPED selected: ${String(e.message ?? e).slice(0, 200)}`); }
        out(`${L} ${b} SUM ${JSON.stringify(sum)}`);
        // Control: the same slow keys with the thread behind kept usable, to show this rig sees the Safari behavior.
        for (let i = 0; i < 1; i++) { await draft(); await js("__reset(), __strip = true"); osa('tell application "System Events" to keystroke "u" using command down'); await K.until(async () => (await S()).modal, 8000, "modal"); await sleep(900); type("abc"); await sleep(400); const z = await S(); out(`${L} ${b} CONTROL without inert: "${z.box}" ${JSON.stringify(z)} ${(await log()).join(", ")}`); await js("__strip = false"); for (let k = 0; k < 3 && (await S()).modal; k++) { key(ESC); await sleep(600); } }
        out(`${L} ${b} TALLY ${JSON.stringify(tally)}`);
      } catch (e) { out(`${L} ${b} STOPPED: ${String(e.stack ?? e).slice(0, 700)}`); await shot("stopped"); }
      osa(`tell application "${app}" to quit`); await sleep(1500);
    }
  } finally { px.close(); await srv.stop(); }
}, 1_200_000);
