import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { costUsd } from "./prices.ts";

const client = new BedrockRuntimeClient({});            // region comes from the Lambda
const MODEL_ID = process.env.MODEL_ID ?? "apac.amazon.nova-micro-v1:0";

export async function handler(event: { prompt?: string }) {
  const prompt = event.prompt?.trim();
  if (!prompt) return { error: "send {\"prompt\": \"...\"}" };

  const started = Date.now();
  const res = await client.send(new ConverseCommand({
    modelId: MODEL_ID,
    system: [{ text: "You are a helpful assistant for AWS developers. Answer in at most 3 sentences." }],
    messages: [{ role: "user", content: [{ text: prompt }] }],
    inferenceConfig: { maxTokens: 300, temperature: 0.2 },
  }));

  const usage = {
    inputTokens: res.usage?.inputTokens ?? 0,
    outputTokens: res.usage?.outputTokens ?? 0,
  };
  const line = {
    msg: "model_call",
    modelId: MODEL_ID,
    ...usage,
    costUsd: costUsd(MODEL_ID, usage.inputTokens, usage.outputTokens),
    latencyMs: Date.now() - started,
    stopReason: res.stopReason,
  };
  console.log(JSON.stringify(line));                      // one line per call: CloudWatch can query it

  return { answer: res.output?.message?.content?.[0]?.text, ...line };
}
