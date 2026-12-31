// @ts-nocheck -- throwaway e2e proof, #69719: failed commands whose terminal or text keeps coming
import { it } from "vite-plus/test"; import { D, P, app, out, part, setup, sleep, until } from "./e2eFive.ts";
const W = { exit: "building / make: denied", late: "building / late / make: denied", content: "building / late / make: denied", pieces: "building / make: denied", printed: "building / make: denied", color: "building / make: denied", cleared: "building / retrying", again: "building / retrying / make: no rule", bare: "building / late", order: "make: denied", server: "started / listening" };
const N = { exit: "result, then terminal exit", late: "result, then late output", content: "error only as content, late output, exit", pieces: "error in two pieces, then exit", printed: "terminal printed the error too", color: "terminal printed it in color", cleared: "failed status cleared", again: "cleared, then a second failure", bare: "failed without text", order: "terminal exit first", server: "exit 0, keeps printing" };
it("a failed command keeps its error", async () => {
  await setup(); const root = D.tmp("cmd"), proj = D.gitRepo(P.join(root, "recipes")), ids = {}; let a;
  const settings = { defaultModelSelection: { instanceId: "v2", model: "default" }, providerInstances: { v2: { driver: "acpRegistry", displayName: "Scripted agent", enabled: true, config: { source: "local", commandPath: process.execPath, commandArgs: [P.join(import.meta.dirname, "e2eV2agent.mjs")] } } } };
  const rows = () => Object.fromEntries(Object.keys(W).map((k) => { const i = a.recs("turn_items", ids[k]).filter((i) => i.type === "command_execution").at(-1); return [k, [(i?.output ?? "").replace(/\x1b\[\d*m/g, "").trim().split(/\r?\n+/).join(" / "), i?.status, i?.exitCode ?? null]]; }));
  const look = async (k, n) => { await a.show(ids[k]); for (const q of [/^Worked|^Ran|command/i, /make/]) { const b = a.p.getByRole("button", { name: q }).filter({ visible: true }).last(); if (await b.count()) { await b.click().catch(() => {}); await sleep(700); } } out(`screen ${n}: ${(await a.text()).slice(-220)}`); await a.shot(n); };
  try { a = await app(root, proj, settings);
    await Promise.all(Object.keys(W).map(async (k) => { ids[k] = await a.launch(N[k], "v2", "default", "Build the project CASE-" + k); if (!(await until(() => a.over(ids[k], 0), 60_000))) out("NOT ENDED " + k); })); await sleep(1000);
    const first = rows(); for (const k in W) out(`RESULT ${first[k][0] === W[k] ? "ok " : "BAD"} ${N[k]} | turn ${a.runs(ids[k]).at(-1)?.status} | ${first[k].join(" | ")}`);
    for (const k of ["exit", "again", "server"]) await part(a, k, () => look(k, k)); await a.quit(); a = null; await sleep(2000); a = await app(root, proj, settings);
    out(`RESULT rows unchanged after an app restart ${JSON.stringify(rows()) === JSON.stringify(first)}`); await part(a, "restarted", () => look("exit", "exit-restarted"));
    await a.say("Thanks, anything else?"); out(`RESULT next message ${await until(() => a.over(ids.exit, 1) && a.runs(ids.exit)[1].status, 30_000)}`);
  } catch (e) { out("STOPPED " + String(e.stack).slice(0, 1200)); } finally { await a?.quit().catch(() => {}); out("done"); }
}, 1_200_000);
