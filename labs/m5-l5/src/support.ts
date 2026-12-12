import { BedrockRuntimeClient, ConverseCommand, type Message, type ContentBlock } from "@aws-sdk/client-bedrock-runtime";
import { toolConfig, runTool, type Caller } from "./tools.ts";
import { costUsd } from "./prices.ts";

const llm = new BedrockRuntimeClient({});
const MODEL_ID = process.env.MODEL_ID ?? "apac.amazon.nova-micro-v1:0";
const SYSTEM = [{ text:
  "You are the support assistant of Acme Gear. Use getOrder to check an order. " +
  "Use openTicket for damaged, wrong or late items. You can't issue refunds or change addresses. Be brief." }];

// Lab 6: one question, at most one round of tool calls. Lab 7 turns this into a loop with a step limit.
export async function handler(event: { message?: string; customerId?: string }) {
  const caller: Caller = { customerId: event.customerId ?? "" };       // in a real app: from the verified token
  if (!caller.customerId || !event.message) return { error: "send {\"message\": \"...\", \"customerId\": \"...\"}" };

  const messages: Message[] = [{ role: "user", content: [{ text: event.message.slice(0, 2000) }] }];
  let res = await llm.send(new ConverseCommand({ modelId: MODEL_ID, system: SYSTEM, messages, toolConfig,
    inferenceConfig: { maxTokens: 400, temperature: 0 } }));
  let tokens = { in: res.usage?.inputTokens ?? 0, out: res.usage?.outputTokens ?? 0 };
  const calls: string[] = [];

  if (res.stopReason === "tool_use") {
    const asked = res.output!.message!;
    messages.push(asked);                                               // the model's request stays in the history
    const results: ContentBlock[] = [];
    for (const block of asked.content ?? []) {
      if (!block.toolUse) continue;
      const result = await runTool(block.toolUse, caller);
      calls.push(`${block.toolUse.name} → ${result.status}`);
      results.push({ toolResult: result });
    }
    messages.push({ role: "user", content: results });                  // tool results go back as a user turn
    res = await llm.send(new ConverseCommand({ modelId: MODEL_ID, system: SYSTEM, messages, toolConfig,
      inferenceConfig: { maxTokens: 400, temperature: 0 } }));
    tokens = { in: tokens.in + (res.usage?.inputTokens ?? 0), out: tokens.out + (res.usage?.outputTokens ?? 0) };
  }

  console.log(JSON.stringify({ msg: "model_call", modelId: MODEL_ID, inputTokens: tokens.in, outputTokens: tokens.out,
    costUsd: costUsd(MODEL_ID, tokens.in, tokens.out), tools: calls }));
  return { answer: res.output?.message?.content?.find((c) => c.text)?.text, tools: calls };
}
