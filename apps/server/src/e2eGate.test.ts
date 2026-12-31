// @ts-nocheck -- throwaway e2e proof
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as P from "node:path"; import { it } from "vite-plus/test";
it("oomd", async () => {
  const label = FS.readFileSync(P.join(import.meta.dirname, "e2eLabel.txt"), "utf8").trim(); const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(GIT_|VITEST|NODE_ENV$|NODE_OPTIONS$|T3CODE_)/i.test(k)) delete env[k];
  const c = CP.spawn(process.execPath, ["--no-warnings", P.join(import.meta.dirname, "e2eOom.mjs"), ...label.split("_")], { env, stdio: ["ignore", "pipe", "pipe"] });
  const put = (d) => { for (let i = 0, b = Buffer.from(d); b.length; i++) { try { b = b.subarray(FS.writeSync(1, b)); } catch (e) { if (e.code !== "EAGAIN" || i > 4000) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10); } } }; c.stdout.on("data", put); c.stderr.on("data", put);
  const code = await new Promise((r) => c.on("exit", r)); if (code) throw new Error(`driver exit ${code}`);
}, 1_500_000);
