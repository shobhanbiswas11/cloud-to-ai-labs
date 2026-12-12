// npm run check -- lab-N : tells you if a lab worked.
import { STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { BudgetsClient, DescribeBudgetCommand } from "@aws-sdk/client-budgets";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";

const lab = process.argv[2] ?? "lab-0";
const region = process.env.AWS_REGION ?? "ap-south-1";
const MODEL = process.env.MODEL_ID ?? "apac.amazon.nova-micro-v1:0";
let failed = 0;

async function check(name: string, fn: () => Promise<string>) {
  try { console.log(`✔ ${name}: ${await fn()}`); }
  catch (e) { failed++; console.log(`✘ ${name}: ${(e as Error).name} ${(e as Error).message}`); }
}

const me = await new STSClient({ region }).send(new GetCallerIdentityCommand({}));
let outputs: Record<string, string> = {};

await check("not the root user", async () => {
  if (me.Arn!.endsWith(":root")) throw new Error("you are signed in as root");
  return me.Arn!.split(":").pop()!;
});

await check("stack CloudToAi-dev", async () => {
  const r = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: "CloudToAi-dev" }));
  const s = r.Stacks![0];
  for (const o of s.Outputs ?? []) outputs[o.OutputKey!] = o.OutputValue!;
  return s.StackStatus!;
});

if (lab === "lab-0") {
  await check("budget cloud-to-ai", async () => {
    const r = await new BudgetsClient({ region: "us-east-1" }).send(
      new DescribeBudgetCommand({ AccountId: me.Account!, BudgetName: "cloud-to-ai" }));
    return `$${r.Budget!.BudgetLimit!.Amount} a month`;
  });

  await check(`model call (${MODEL})`, async () => {
    const r = await new BedrockRuntimeClient({ region }).send(new ConverseCommand({
      modelId: MODEL,
      messages: [{ role: "user", content: [{ text: "Reply with the word ready." }] }],
      inferenceConfig: { maxTokens: 5 },
    }));
    return `"${r.output?.message?.content?.[0]?.text?.trim()}" (${r.usage?.totalTokens} tokens)`;
  });
}

if (lab === "lab-1") {
  await check("Ask function answers", async () => {
    if (!outputs.AskFunction) throw new Error("no AskFunction output: did you deploy Lab 1?");
    const r = await new LambdaClient({ region }).send(new InvokeCommand({
      FunctionName: outputs.AskFunction,
      Payload: Buffer.from(JSON.stringify({ prompt: "Reply with the word ready." })),
    }));
    const body = JSON.parse(Buffer.from(r.Payload!).toString());
    if (r.FunctionError) throw new Error(`${body.errorType}: ${body.errorMessage}`);
    if (typeof body.costUsd !== "number") throw new Error("no costUsd in the answer");
    return `"${body.answer?.trim()}" ${body.inputTokens} in / ${body.outputTokens} out, $${body.costUsd.toFixed(8)}`;
  });
}

if (lab === "lab-2") {
  await check("Chat URL streams", async () => {
    if (!outputs.ChatUrl) throw new Error("no ChatUrl output: did you deploy Lab 2?");
    const started = Date.now();
    const res = await fetch(outputs.ChatUrl, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt: "Reply with the word ready." }),
    });
    let chunks = 0, text = "", first = 0;
    const reader = res.body!.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      first ||= Date.now() - started; chunks++; text += new TextDecoder().decode(value);
    }
    if (res.status !== 200) throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`);
    return `${chunks} chunks, first after ${first} ms: "${text.trim().slice(0, 60)}"`;
  });
}

const next = `lab-${Number(lab.split("-")[1]) + 1}`;
console.log(failed ? `\n${failed} check(s) failed. Fix them before ${next.replace("lab-", "Lab ")}.` : `\nAll green. On to ${next.replace("lab-", "Lab ")}.`);
process.exit(failed ? 1 : 0);
