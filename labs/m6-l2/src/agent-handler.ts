import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { toolConfig, type Caller } from "./tools.ts";
import { runAgent, type ModelFn } from "./agent.ts";
import { loadSession, saveSession } from "./session.ts";
import { costUsd } from "./prices.ts";

const llm = new BedrockRuntimeClient({});
const MODEL_ID = process.env.MODEL_ID ?? "apac.amazon.nova-micro-v1:0";
const SYSTEM = [{ text:
  "You are the support assistant of Acme Gear. Use getOrder to check an order. " +
  "Use openTicket for damaged, wrong or late items. You can't issue refunds or change addresses. Be brief." }];

const bedrock: ModelFn = async (messages) => {
  const r = await llm.send(new ConverseCommand({ modelId: MODEL_ID, system: SYSTEM, messages, toolConfig,
    inferenceConfig: { maxTokens: 400, temperature: 0 } }));
  return { message: r.output!.message!, stopReason: r.stopReason, usage: r.usage };
};

export async function handler(event: { message?: string; customerId?: string; sessionId?: string }) {
  const caller: Caller = { customerId: event.customerId ?? "" };       // in a real app: from the verified token
  if (!caller.customerId || !event.message || !event.sessionId) return { error: "send message, customerId and sessionId" };

  const messages = await loadSession(event.sessionId, caller.customerId);
  messages.push({ role: "user", content: [{ text: event.message.slice(0, 2000) }] });
  const result = await runAgent(messages, caller, bedrock);
  await saveSession(event.sessionId, caller.customerId, messages);

  console.log(JSON.stringify({ msg: "model_call", modelId: MODEL_ID, inputTokens: result.tokens.in, outputTokens: result.tokens.out,
    costUsd: costUsd(MODEL_ID, result.tokens.in, result.tokens.out), steps: result.steps, stoppedBy: result.stoppedBy, tools: result.tools }));
  return { answer: result.answer, steps: result.steps, stoppedBy: result.stoppedBy, tools: result.tools };
}
