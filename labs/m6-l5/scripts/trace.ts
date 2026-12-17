// npm run trace            : every log line of the latest agent request
// npm run trace -- <id>    : every log line of one request id
// Uses Logs Insights on the Agent log group: the same query you can paste in the console.
import { CloudFormationClient, DescribeStacksCommand, DescribeStackResourcesCommand } from "@aws-sdk/client-cloudformation";
import { CloudWatchLogsClient, StartQueryCommand, GetQueryResultsCommand } from "@aws-sdk/client-cloudwatch-logs";

const region = process.env.AWS_REGION ?? "ap-south-1";
const StackName = "CloudToAi-dev";
const cfn = new CloudFormationClient({ region });
const res = await cfn.send(new DescribeStackResourcesCommand({ StackName }));
const group = res.StackResources!.find((r) => r.LogicalResourceId!.startsWith("AgentLogs"))!.PhysicalResourceId!;
const logs = new CloudWatchLogsClient({ region });

async function query(q: string) {
  const end = Math.floor(Date.now() / 1000);
  const { queryId } = await logs.send(new StartQueryCommand({ logGroupName: group, startTime: end - 86400, endTime: end, queryString: q }));
  for (;;) {
    await new Promise((r) => setTimeout(r, 1500));
    const r = await logs.send(new GetQueryResultsCommand({ queryId }));
    if (r.status === "Complete") return (r.results ?? []).map((row) => Object.fromEntries(row.map((f) => [f.field!, f.value!])));
  }
}

let id = process.argv[2];
if (!id) id = (await query(`filter msg = "model_call" | sort @timestamp desc | limit 1 | fields requestId`))[0]?.requestId;
if (!id) { console.log("no requests in the last 24 hours"); process.exit(1); }
console.log(`request ${id}\n`);
const rows = await query(`filter requestId = "${id}" or @requestId = "${id}" | sort @timestamp asc | fields @timestamp, @message`);
for (const r of rows) {
  const t = r["@timestamp"].slice(11, 23), m = r["@message"].trim();
  if (m.startsWith("REPORT")) { console.log(`${t}  lambda      ${m.match(/Duration: [\d.]+ ms/)?.[0]}, ${m.match(/Max Memory Used: \d+ MB/)?.[0]}`); continue; }
  const j = (() => { try { return JSON.parse(m.slice(m.indexOf("{"))); } catch { return undefined; } })();
  if (!j) continue;
  if (j.msg === "model_step") console.log(`${t}  step ${j.step}      ${j.modelId.split(".")[2]}  ${j.inputTokens} in / ${j.outputTokens} out  ${j.latencyMs} ms  → ${j.stopReason}`);
  if (j.msg === "model_call") console.log(`${t}  total       ${j.inputTokens} in / ${j.outputTokens} out  $${j.costUsd.toFixed(6)}  tools: ${j.tools.join(", ") || "none"}  user ${j.userId}: ${j.tokensToday} tokens today`);
  if (j.msg === "budget_block") console.log(`${t}  blocked     user ${j.userId}: ${j.tokensToday} of ${j.limit} tokens today, no model call`);
}
