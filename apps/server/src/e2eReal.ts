// @ts-nocheck -- throwaway e2e proof: real key, mouse and clipboard events on macOS, Windows and Linux
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as OS from "node:os"; import * as P from "node:path"; import * as RL from "node:readline";
import { out, sleep } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts";
export const MAC = process.platform === "darwin", WIN = process.platform === "win32", MOD = MAC ? "cmd" : "ctrl";
const run = (c, a, o = {}) => { const r = CP.spawnSync(c, a, { encoding: "utf8", timeout: 30_000, ...o }); return { code: r.status, text: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() }; };
export async function real(root) {
  let app, page, ps, wait = [], caps = false, mouseDown;
  const send = (s) => new Promise((r) => { wait.push(r); ps.stdin.write(`${s}\n`); });
  const X = { ...process.env };
  if (WIN) { ps = CP.spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", P.join(import.meta.dirname, "e2eKeys.ps1")], { stdio: ["pipe", "pipe", "inherit"], env: D.cleanEnv({ PSModulePath: "" }) }); const ready = new Promise((r) => wait.push(r)); RL.createInterface({ input: ps.stdout }).on("line", (l) => wait.shift()?.(l)); out(`key helper ${await ready}`); }
  const WAY = !!process.env.E2E_WAY, RU = process.env.E2E_LAYOUT === "ru";
  if (WAY) { ps = CP.spawn("sudo", ["-n", "python3", "/home/user/kit/way/uinputd.py", "1440", "900"], { stdio: ["pipe", "pipe", "inherit"] }); const ready = new Promise((r) => wait.push(r)); RL.createInterface({ input: ps.stdout }).on("line", (l) => wait.shift()?.(l)); out(`kernel input devices ${await ready}`); }
  const gdbus = (path, method, ...a) => run("gdbus", ["call", "--session", "--dest", "org.gnome.Shell" + (path.endsWith("Screenshot") ? ".Screenshot" : ""), "--object-path", path, "--method", method, ...a]).text, shell = (js) => gdbus("/org/gnome/Shell", "org.gnome.Shell.Eval", js);
  const WIN0 = "global.get_window_actors().map(a=>a.meta_window).filter(w=>w.get_window_type()===0).pop()";
  const PHYS = Object.fromEntries([..."qwertyuiop"].map((c, i) => [c, 24 + i]).concat([..."asdfghjkl"].map((c, i) => [c, 38 + i]), [..."zxcvbnm"].map((c, i) => [c, 52 + i]), [["ctrl", 37], ["shift", 50], ["BackSpace", 22], ["Return", 36], ["Caps_Lock", 66], [" ", 65]]));
  const RUS = Object.fromEntries([..."qwertyuiopasdfghjklzxcvbnm"].map((c, i) => [c, [..."йцукенгшщзфывапролдячсмить"][i]])), says = (s) => (RU ? [...s].map((c) => RUS[c] ?? c).join("") : s);
  const capsBin = P.join(root, "caps");
  if (MAC) {
    FS.writeFileSync(`${capsBin}.swift`, `import Foundation\nimport CoreGraphics\nimport IOKit\nimport IOKit.hid\nimport IOKit.hidsystem\nvar c: io_connect_t = 0\nlet s = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("IOHIDSystem"))\nlet o = IOServiceOpen(s, mach_task_self_, UInt32(kIOHIDParamConnectType), &c)\nvar r: kern_return_t = -1\nif CommandLine.arguments.count > 1 { r = IOHIDSetModifierLockState(c, Int32(kIOHIDCapsLockState), CommandLine.arguments[1] == "on") }\nusleep(200000)\nvar b = false\nlet g = IOHIDGetModifierLockState(c, Int32(kIOHIDCapsLockState), &b)\nprint("open", o, "set", r, "get", g, "caps", b, "flags", CGEventSource.flagsState(.combinedSessionState).contains(.maskAlphaShift))\n`);
    const b = run("swiftc", ["-O", `${capsBin}.swift`, "-o", capsBin], { timeout: 180_000 }); out(`caps helper ${b.code} ${b.text.slice(0, 300)}`);
    const sw = P.join(root, "mode.swift"); FS.writeFileSync(sw, `import CoreGraphics\nlet d = CGMainDisplayID()\nlet o = [kCGDisplayShowDuplicateLowResolutionModes as String: true] as CFDictionary\nlet all = (CGDisplayCopyAllDisplayModes(d, o) as! [CGDisplayMode]).sorted { $0.width < $1.width }\nif let m = all.first(where: { $0.width >= 1440 && $0.height >= 860 }) { var c: CGDisplayConfigRef?; CGBeginDisplayConfiguration(&c); CGConfigureDisplayWithDisplayMode(c, d, m, nil); print("set", CGCompleteDisplayConfiguration(c, .forSession).rawValue, m.width, m.height) }\n`); out(`display ${run("swift", [sw], { timeout: 120_000 }).text.slice(0, 200)}`);
  }
  const osa = (s) => { const r = run("osascript", ["-e", s]); if (r.code) out(`osascript ${r.text.slice(0, 200)}`); return r.text; }, jxa = (s) => { const r = run("osascript", ["-l", "JavaScript", "-e", s]); if (r.code) out(`jxa ${r.text.slice(0, 300)}`); return r.text; };
  const CODE = { a: 0, b: 11, f: 3, j: 38, u: 32, v: 9, y: 16, z: 6, Return: 36, BackSpace: 51, End: 119, Tab: 48 }, VK = { ctrl: 17, alt: 18, shift: 16 }, BIT = { shift: 0x20000, ctrl: 0x40000, alt: 0x80000, cmd: 0x100000 }, MK = { shift: 56, ctrl: 59, alt: 58, cmd: 55 };
  const bind = (a) => { app = a.app; page = a.page; };
  const front = async () => {
    if (MAC) { await app.evaluate(({ app, BrowserWindow }) => { app.focus({ steal: true }); BrowserWindow.getAllWindows()[0].focus(); }); osa(`tell application "System Events" to set frontmost of (first process whose unix id is ${app.process().pid}) to true`); await sleep(500); return; }
    if (WIN) { const h = await (await app.browserWindow(page)).evaluate((b) => { b.setPosition(0, 0); b.show(); b.focus(); const x = b.getNativeWindowHandle(); return String(x.length === 8 ? x.readBigUInt64LE() : x.readUInt32LE()); }); const r = await send(`front ${h}`); if (r.split(" ")[2] !== h) out(`NOT IN FRONT: wanted ${h}, got ${r}`); await sleep(200); return; }
    if (WAY) { shell(`Main.overview.hide(); (()=>{const w=${WIN0}; w.activate(global.get_current_time())})()`); await sleep(400); return; }
    await (await app.browserWindow(page)).evaluate((b) => { b.show(); b.focus(); }); await sleep(300);
  };
  const key = async (k, gap = 450) => { const p = k.split("+"), c = p.pop();
    if (MAC) { let f = caps ? 0x10000 : 0; const steps = []; for (const m of p) { f |= BIT[m]; steps.push([MK[m], true, f]); } steps.push([CODE[c], true, f], [CODE[c], false, f]); for (const m of p.toReversed()) { f &= ~BIT[m]; steps.push([MK[m], false, f]); }
      jxa(`ObjC.import("CoreGraphics"); for (const [c,d,f] of ${JSON.stringify(steps)}) { const e=$.CGEventCreateKeyboardEvent($(), c, d); $.CGEventSetFlags(e, f); $.CGEventPost($.kCGHIDEventTap, e); delay(0.02); }`); }
    else if (WIN) { const code = { Return: 13, BackSpace: 8, End: 35 }[c] ?? c.toUpperCase().charCodeAt(0); await send(p.length ? `combo ${p.map((x) => VK[x]).join(",")} ${code} 0 1 20` : `tap ${code}`); }
    else if (WAY) { const r = await send(`key ${k}`); if (r !== "ok") out(`key ${k}: ${r}`); }
    else if (RU) { const r = run("xdotool", ["key", [...p, c].map((x) => PHYS[x]).join("+")]); if (r.code || r.text) out(`xdotool ${r.text}`); }
    else run("xdotool", ["key", k]);
    await sleep(gap); };
  const type = async (s) => { if (MAC) osa(`tell application "System Events" to keystroke ${JSON.stringify(s)}`); else if (WIN) await send(`type ${s}`); else if (WAY) { const r = await send(`type ${s}`); if (r !== "ok") out(`type: ${r}`); } else if (RU) run("xdotool", ["key", "--delay", "25", ...[...s].map((x) => String(PHYS[x]))]); else run("xdotool", ["type", "--delay", "25", s]); await sleep(350); };
  const setCaps = async (on) => { if (caps === on) return caps; let say;
    if (MAC) { say = run(capsBin, [on ? "on" : "off"]).text; caps = on; } else if (WIN) { say = await send("tap 20"); caps = / caps=True$/.test(say); } else { run("xdotool", ["key", RU ? "66" : "Caps_Lock"]); say = /Caps Lock:\s+(on|off)/.exec(run("xset", ["q"]).text)?.[1]; caps = say === "on"; }
    await sleep(300); out(`caps lock ${on ? "on" : "off"}: ${say}`); return caps; };
  const frame = () => (shell(`(()=>{const w=${WIN0}, r=w.get_frame_rect(); return [r.x,r.y,r.width,r.height].join(" ")})()`).match(/(-?\d+) (-?\d+) (\d+) (\d+)/) ?? []).slice(1).map(Number);
  const click = async (x, y) => { if (WAY) { const [fx, fy, fw, fh] = frame(), [iw, ih] = await page.evaluate(() => [innerWidth, innerHeight]); await send(`click ${Math.round(fx + (fw - iw) / 2 + x)} ${Math.round(fy + fh - ih + y)}`); await sleep(450); return; }
    const o = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentBounds()), X1 = Math.round(o.x + x), Y1 = Math.round(o.y + y);
    if (MAC) D.drag([[X1, Y1], [X1, Y1]]); else if (WIN) await send(`click ${X1} ${Y1}`); else run("xdotool", ["mousemove", String(X1), String(Y1), "click", "1"]); await sleep(450); };
  const center = async (loc) => { const b = await loc.boundingBox(); await click(b.x + b.width / 2, b.y + b.height / 2); };
  let clipper; const clip = async (f) => {
    if (MAC) { for (let i = 0; i < 5; i++) { const got = jxa(`ObjC.import("AppKit"); const pb=$.NSPasteboard.generalPasteboard; pb.clearContents; pb.writeObjects($([$.NSURL.fileURLWithPath(${JSON.stringify(f)})])); delay(1.5); (pb.pasteboardItems.js||[]).map(i=>ObjC.unwrap(i.stringForType("public.file-url"))).join()`); if (got.includes("note.txt")) return; out(`clipboard try ${i + 1}: ${got.slice(0, 200)}`); } throw new Error("clipboard"); }
    if (WIN) { const r = run("powershell", ["-NoProfile", "-STA", "-Command", `Set-Clipboard -Path '${f}'; (Get-Clipboard -Format FileDropList | % { $_.Name })`], { env: D.cleanEnv({ PSModulePath: "" }) }); if (!r.text.includes("note.txt")) throw new Error(`clipboard ${r.text}`); return; }
    clipper?.kill(); clipper = CP.spawn("xclip", ["-selection", "clipboard", "-t", "text/uri-list", "-quiet"], { stdio: ["pipe", "ignore", "ignore"] }); clipper.stdin.end(`file://${f}\r\n`); await sleep(500); };
  const screen = async (n) => { const f = P.join(root, `${n}.png`);
    if (MAC) { run("screencapture", ["-x", f]); run("sips", ["-Z", "1300", f]); } else if (WIN) run("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${f}')`], { env: D.cleanEnv({ PSModulePath: "" }) }); else if (WAY) gdbus("/org/gnome/Shell/Screenshot", "org.gnome.Shell.Screenshot.Screenshot", "false", "false", f); else run("import", ["-window", "root", f]);
    if (FS.existsSync(f)) await D.png(`${D.LABEL}-${n}`, FS.readFileSync(f)); else out(`no screen picture for ${n}`); };
  /** Largest window that fits this screen, at its top left. */
  const place = async () => { if (WAY) { shell(`Main.overview.hide(); (()=>{const w=${WIN0}; try{w.maximize()}catch(e){w.maximize(3)}})()`); await sleep(1500); await send("key shift"); return { frame: frame(), page: await page.evaluate(() => [innerWidth, innerHeight]), session: shell(`global.get_window_actors().map(a=>a.meta_window).map(w=>w.get_title()+" wayland="+(w.get_client_type()===0)).join()`), display: process.env.DISPLAY ?? "none", shell: run("gnome-shell", ["--version"]).text }; } return placeX(); };
  const placeX = () => app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows()[0], b = screen.getPrimaryDisplay().workArea; w.setBounds({ x: b.x, y: b.y, width: Math.min(1440, b.width), height: Math.min(880, b.height) }); return { screen: b, window: w.getBounds(), scale: screen.getPrimaryDisplay().scaleFactor }; });
  // Several keys in one go, so the gap between them is real and not the cost of starting a program.
  const NAMES = { up: [126, 38, "Up"], down: [125, 40, "Down"], esc: [53, 27, "Escape"], space: [49, 32, "space"], tab: [48, 9, "Tab"] };
  const burst = async (keys, gap = 0) => {
    if (MAC) jxa(`ObjC.import("CoreGraphics"); for (const c of ${JSON.stringify(keys.map((k) => NAMES[k][0]))}) { for (const d of [true, false]) { const e=$.CGEventCreateKeyboardEvent($(), c, d); $.CGEventSetFlags(e, 0); $.CGEventPost($.kCGHIDEventTap, e); delay(0.008); } delay(${gap / 1000}); }`);
    else if (WIN) await send(`keys ${keys.map((k) => NAMES[k][1]).join(",")} ${gap}`);
    else run("xdotool", ["key", "--delay", String(Math.max(gap, 4)), ...keys.map((k) => NAMES[k][2])]);
  };
  const origin = async () => { const o = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentBounds()); return { x: o.x, y: o.y }; };
  /** Real mouse drag between two points of the page; esc presses Escape before the button is let go. */
  const drag = async (self, from, to, esc = false) => { const o = await self.origin(), at = (p) => [Math.round(o.x + p.x), Math.round(o.y + p.y)], a = at(from), b = at(to), pts = Array.from({ length: 12 }, (_, i) => [Math.round(a[0] + ((b[0] - a[0]) * (i + 1)) / 12), Math.round(a[1] + ((b[1] - a[1]) * (i + 1)) / 12)]);
    if (MAC) jxa(`ObjC.import("CoreGraphics"); const ev=(t,p)=>{ $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateMouseEvent($(), t, $.CGPointMake(p[0],p[1]), $.kCGMouseButtonLeft)); delay(0.04); }; ev($.kCGEventMouseMoved, ${JSON.stringify(a)}); delay(0.3); ev($.kCGEventLeftMouseDown, ${JSON.stringify(a)}); delay(0.15); for (const p of ${JSON.stringify(pts)}) ev($.kCGEventLeftMouseDragged, p); delay(0.25); ${esc ? "for (const d of [true,false]) { $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateKeyboardEvent($(), 53, d)); delay(0.03); } delay(0.25);" : ""} ev($.kCGEventLeftMouseUp, ${JSON.stringify(b)});`);
    else if (WIN) await send(`drag ${a.join(",")} ${pts.map((p) => p.join(",")).join(";")} ${esc ? 1 : 0}`);
    else { const m = (p) => ["mousemove", String(p[0]), String(p[1]), "sleep", "0.03"]; run("xdotool", [...m(a), "mousedown", "1", "sleep", "0.15", ...pts.flatMap(m), "sleep", "0.25", ...(esc ? ["key", "Escape", "sleep", "0.25"] : []), "mouseup", "1"]); } };
  return { burst, drag, origin, says, bind, front, key, type, setCaps, click, center, clip, screen, place, native: () => app.evaluate(({ webContents }) => webContents.getFocusedWebContents()?.getType() ?? "none"), end: async () => { if (caps) await setCaps(false); ps?.kill(); clipper?.kill(); } };
}
/** Same edit Settings makes: the command's old rules go, the new one comes last. The running app follows the file. */
export const rebind = async (home, rules) => { const f = P.join(home, "userdata", "keybindings.json"); let now = []; try { now = JSON.parse(FS.readFileSync(f, "utf8")); } catch {} const names = new Set(rules.map((r) => r.command)); FS.writeFileSync(f, JSON.stringify([...now.filter((r) => !names.has(r.command)), ...rules], null, 2)); await sleep(3500); return now.length; };
/** Gets past first run on every platform. */
export const begin = async (a) => { await a.onboarded(); for (const n of ["Start without an agent", "Start"]) { const b = a.page.getByRole("button", { name: n, exact: true }).filter({ visible: true }).first(); if (await b.count()) { await b.click(); await sleep(1500); } } };
export const info = () => out(`os ${OS.version()} ${OS.release()} ${OS.arch()}${MAC ? ` macOS ${run("sw_vers", ["-productVersion"]).text}` : ""} node ${process.version}`);
