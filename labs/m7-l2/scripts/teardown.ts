// npm run teardown -- dev | prod | all
// 1. cdk destroy the stage's stack  2. delete what destroy leaves on purpose (kept tables, helper log groups)  3. prove nothing is left
import { spawnSync } from "node:child_process";
import { leftovers } from "./leftovers.ts";

const which = process.argv[2] ?? "dev";
const stages = which === "all" ? ["dev", "prod"] : [which];
let left = 0;

for (const stage of stages) {
  const stack = `CloudToAi-${stage}`;
  console.log(`\n── ${stack}\n1. cdk destroy`);
  const r = spawnSync("npx", ["cdk", "destroy", stack, "--force"], { stdio: ["ignore", "ignore", "inherit"] });
  if (r.status !== 0) { console.log(`✘ cdk destroy failed for ${stack}`); process.exit(1); }

  console.log("2. what destroy left behind");
  for (const l of await leftovers(stage)) {
    if (!l.remove) continue;
    await l.remove();
    console.log(`   deleted ${l.kind}: ${l.name}`);
  }

  console.log("3. check");
  const still = await leftovers(stage);
  for (const l of still) console.log(`   ✘ still there: ${l.kind} ${l.name}`);
  if (!still.length) console.log(`   ✔ nothing left for ${stack}`);
  left += still.length;
}
process.exit(left ? 1 : 0);
