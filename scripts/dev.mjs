// 미리보기: 화면(vite, 5173)을 바로 띄우고, 로컬 D1 준비 → wrangler dev(8787, /api)는 그 뒤에 병렬로.
// dist 가 없으면 wrangler 가 assets.directory 오류로 죽으므로 먼저 만든다. 한쪽이 죽어도 다른 쪽은 유지한다.
import { spawn } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

mkdirSync("dist", { recursive: true });
const procs = [];
const run = (cmd, args) => { const p = spawn(cmd, args, { stdio: "inherit" }); procs.push(p); return p; };
run(process.execPath, ["node_modules/vite/bin/vite.js", "--strictPort"]);
run(process.execPath, ["scripts/db-init.mjs"]).on("exit", code => {
  if (code) console.error(`db-init exited ${code}; starting the API anyway`);
  const args = ["node_modules/wrangler/bin/wrangler.js", "dev", "--ip", "0.0.0.0", "--port", "8787"];
  if (process.env.BAZE_API_KEY && process.env.BAZE_API_BASE) {
    const dir = mkdtempSync(join(tmpdir(), "baze-tutor-"));
    const envFile = join(dir, "worker.env");
    writeFileSync(envFile, `BAZE_API_KEY=${JSON.stringify(process.env.BAZE_API_KEY)}\nBAZE_API_BASE=${JSON.stringify(process.env.BAZE_API_BASE)}\n`, { mode: 0o600 });
    chmodSync(envFile, 0o600);
    args.push("--env-file", envFile);
    process.once("exit", () => rmSync(dir, { recursive: true, force: true }));
  }
  run(process.execPath, args);
});
const stop = () => { for (const p of procs) p.kill("SIGTERM"); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
