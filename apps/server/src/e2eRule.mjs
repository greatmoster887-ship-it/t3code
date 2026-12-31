// scripted ACP v1 agent: edits files by case and step, #58228
import readline from "node:readline"; import fs from "node:fs"; import cp from "node:child_process";
const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n"), dirs = new Map(), OLD = process.argv[2];
const u16 = (s) => Buffer.from(s, "utf16le"), C = "* text eol=crlf\n";
const act = (d, k, step) => { const w = (f, x) => fs.writeFileSync(`${d}/${f}`, x), git = (...a) => cp.execFileSync("git", a, { cwd: d }), three = "line one\nline two\nline three\n";
  if (step === "one") { if (k === "utf16") { w(".gitattributes", "*.ps1 text working-tree-encoding=UTF-16LE\n"); w("run.ps1", u16("Write-Host hello\n")); } return; }
  if (step !== "two") return;
  if (["crlf", "clicks", "lock"].includes(k)) { w(".gitattributes", C); w("notes.txt", three); }
  if (k === "staged") { w(".gitattributes", C); w("notes.txt", three); git("add", "-A"); }
  if (k === "nested") { w("sub/.gitattributes", C); w("sub/notes.txt", three); }
  if (k === "lf") { w(".gitattributes", "* text eol=lf\n"); w("notes.txt", three); }
  if (k === "committed") w("notes.txt", three.replaceAll("\n", "\r\n"));
  if (k === "changed") { w(".gitattributes", "* text eol=lf\n"); w("notes.txt", three); }
  if (k === "deleted") { fs.rmSync(`${d}/.gitattributes`); w("notes.txt", three); }
  if (k === "moved") { fs.renameSync(OLD, `${d}/.gitattributes`); w("notes.txt", three); }
  if (k === "utf16") { w("run.ps1", u16("Write-Host changed\n")); git("add", "-f", ".gitattributes"); } };
readline.createInterface({ input: process.stdin }).on("line", (l) => { let m; try { m = JSON.parse(l); } catch { return; } if (!m.method || m.id === undefined) return; const p = m.params ?? {}, ok = (result) => send({ id: m.id, result });
  if (m.method === "initialize") return ok({ protocolVersion: 1, agentCapabilities: { loadSession: true }, authMethods: [], agentInfo: { name: "rule", version: "1" } });
  if (m.method === "session/new") { const id = `s-${process.pid}-${dirs.size}`; dirs.set(id, p.cwd); return ok({ sessionId: id }); } if (m.method === "session/load" || m.method === "session/resume") { dirs.set(p.sessionId, p.cwd); return ok({}); }
  if (m.method !== "session/prompt") return ok({}); const t = p.prompt.map((x) => x.text ?? "").join("\n"), hit = [...t.matchAll(/CASE (\w+) STEP (\w+)/g)].at(-1); let say = "Done."; try { if (hit) act(dirs.get(p.sessionId), hit[1], hit[2]); } catch (e) { say = "FAILED " + e.message; }
  send({ method: "session/update", params: { sessionId: p.sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: say } } } }); ok({ stopReason: "end_turn" }); });
