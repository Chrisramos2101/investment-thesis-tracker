import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const tsc = resolve("node_modules/typescript/bin/tsc");
function run(args, cwd = ".") {
  execFileSync(process.execPath, args, { cwd, stdio: "inherit" });
}
run([tsc, "-b", "lib/db", "lib/api-zod", "lib/api-client-react", "--force"]);
for (const app of ["api-server", "thesis-tracker"])
  run([tsc, "-p", "artifacts/" + app, "--noEmit"]);
run(["build.mjs"], "artifacts/api-server");
run(["node_modules/vite/bin/vite.js", "build"], "artifacts/thesis-tracker");
