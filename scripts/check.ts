// npm run check -- lab-0 : tells you if your setup is ready.
import { STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { BudgetsClient, DescribeBudgetCommand } from "@aws-sdk/client-budgets";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";

const region = process.env.AWS_REGION ?? "ap-south-1";
const MODEL = process.env.MODEL_ID ?? "apac.amazon.nova-micro-v1:0";
let failed = 0;

async function check(name: string, fn: () => Promise<string>) {
  try { console.log(`✔ ${name}: ${await fn()}`); }
  catch (e) { failed++; console.log(`✘ ${name}: ${(e as Error).name} ${(e as Error).message}`); }
}

const me = await new STSClient({ region }).send(new GetCallerIdentityCommand({}));

await check("not the root user", async () => {
  if (me.Arn!.endsWith(":root")) throw new Error("you are signed in as root");
  return me.Arn!.split(":").pop()!;
});

await check("stack CloudToAi-dev", async () => {
  const r = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: "CloudToAi-dev" }));
  return r.Stacks![0].StackStatus!;
});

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

console.log(failed ? `\n${failed} check(s) failed. Fix them before Lab 1.` : "\nAll green. You're ready for Lab 1.");
process.exit(failed ? 1 : 0);
