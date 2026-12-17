// npm run eval -- <label>            run all 20 questions, save evals/runs/<label>.json
// npm run eval -- <label> --min 0.9  same, but exit 1 below a 90% pass rate (a regression gate for CI)
// npm run eval -- --compare a b      what changed between two saved runs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { answerFunction, runEval, type Result } from "./evals.ts";
import { ANSWER_SYSTEM } from "../src/prompt.ts";

const args = process.argv.slice(2);
const load = (label: string) => JSON.parse(readFileSync(`evals/runs/${label}.json`, "utf8")) as { prompt: string; results: Result[] };
const rate = (rs: Result[]) => `${rs.filter((r) => r.pass).length}/${rs.length} passed (${Math.round(100 * rs.filter((r) => r.pass).length / rs.length)}%)`;

if (args[0] === "--compare") {
  const [a, b] = [load(args[1]), load(args[2])];
  console.log(`${args[1]}: ${rate(a.results)}`);
  console.log(`${args[2]}: ${rate(b.results)}\n`);
  for (const r of b.results) {
    const before = a.results.find((x) => x.id === r.id);
    if (before && before.pass !== r.pass) console.log(`${r.pass ? "✔ fixed " : "✘ broke "} ${r.id} ${r.question}\n          ${r.pass ? "" : r.why.join("; ")}`);
  }
  process.exit(0);
}

const label = args[0] ?? "latest";
const min = args.includes("--min") ? Number(args[args.indexOf("--min") + 1]) : 0;
const results = await runEval(await answerFunction());
for (const r of results) console.log(`${r.pass ? "✔" : "✘"} ${r.id} ${r.question.slice(0, 58).padEnd(58)} ${r.why.join("; ")}`);
console.log(`\n${rate(results)}`);
mkdirSync("evals/runs", { recursive: true });
writeFileSync(`evals/runs/${label}.json`, JSON.stringify({ prompt: ANSWER_SYSTEM, at: new Date().toISOString(), results }, null, 2));
console.log(`saved evals/runs/${label}.json`);
const passRate = results.filter((r) => r.pass).length / results.length;
if (passRate < min) { console.log(`✘ below the ${Math.round(min * 100)}% gate`); process.exit(1); }
