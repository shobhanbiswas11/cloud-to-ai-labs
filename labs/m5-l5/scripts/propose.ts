// propose.ts: give the model the two tools from Lab 6, ask each question you pass, and print what it PROPOSES.
// Nothing runs here: we only look at the model's request. One Nova Micro call per question.
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { toolConfig } from "../src/tools.ts";

const llm = new BedrockRuntimeClient({ region: "ap-south-1" });
const system = [{ text: "You are the support assistant of Acme Gear. Use getOrder to check an order. " +
  "Use openTicket for damaged, wrong or late items. You can't issue refunds or change addresses. Be brief." }];

for (const question of process.argv.slice(2)) {
  const res = await llm.send(new ConverseCommand({
    modelId: "apac.amazon.nova-micro-v1:0", system, toolConfig,
    messages: [{ role: "user", content: [{ text: question }] }],
    inferenceConfig: { maxTokens: 400, temperature: 0 },
  }));
  console.log(`\nQ: ${question}`);
  console.log("stopReason:", res.stopReason);
  for (const c of res.output?.message?.content ?? []) {
    if (c.toolUse) console.log("toolUse:", JSON.stringify({ name: c.toolUse.name, input: c.toolUse.input }));
    else if (c.text) console.log("text:", c.text.trim());
  }
  console.log("tokens:", res.usage?.inputTokens, "in,", res.usage?.outputTokens, "out");
}
