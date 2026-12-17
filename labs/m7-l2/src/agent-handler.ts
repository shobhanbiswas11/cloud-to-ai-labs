import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import type { Context } from "aws-lambda";
import { toolConfig, type Caller } from "./tools.ts";
import { runAgent, MAX_STEPS, type ModelFn } from "./agent.ts";
import { loadSession, saveSession } from "./session.ts";
import { tokensToday, charge, DAILY_TOKENS } from "./budget.ts";
import { pickModel } from "./route.ts";
import { costUsd } from "./prices.ts";

const llm = new BedrockRuntimeClient({});
const SYSTEM = [{ text:
  "You are the support assistant of Acme Gear. Use getOrder to check an order. " +
  "Use openTicket for damaged, wrong or late items. You can't issue refunds or change addresses. Be brief." }];
const LIMIT = "You've reached today's limit for the assistant. It resets at midnight UTC, or you can open a support ticket.";

// One model call per step, each logged with the request id, so one request can be followed end to end.
const bedrock = (modelId: string, requestId: string): ModelFn => {
  let step = 0;
  return async (messages) => {
    const started = Date.now();
    const r = await llm.send(new ConverseCommand({ modelId, system: SYSTEM, messages, toolConfig,
      inferenceConfig: { maxTokens: 400, temperature: 0 } }));
    console.log(JSON.stringify({ msg: "model_step", requestId, step: ++step, modelId, stopReason: r.stopReason,
      inputTokens: r.usage?.inputTokens, outputTokens: r.usage?.outputTokens, latencyMs: Date.now() - started }));
    return { message: r.output!.message!, stopReason: r.stopReason, usage: r.usage };
  };
};

export async function handler(event: { message?: string; customerId?: string; sessionId?: string }, context?: Context) {
  const requestId = context?.awsRequestId ?? "local";
  const caller: Caller = { customerId: event.customerId ?? "" };       // in a real app: from the verified token
  if (!caller.customerId || !event.message || !event.sessionId) return { error: "send message, customerId and sessionId" };

  // 1. the hard cap: over today's tokens, no model call at all
  const used = await tokensToday(caller.customerId);
  if (used >= DAILY_TOKENS()) {
    console.log(JSON.stringify({ msg: "budget_block", requestId, userId: caller.customerId, tokensToday: used, limit: DAILY_TOKENS() }));
    return { answer: LIMIT, steps: 0, stoppedBy: "budget", tools: [], tokensToday: used };
  }

  // 2. the cheapest model that fits the question
  const { modelId, why } = pickModel(event.message);
  const messages = await loadSession(event.sessionId, caller.customerId);
  messages.push({ role: "user", content: [{ text: event.message.slice(0, 2000) }] });
  const result = await runAgent(messages, caller, bedrock(modelId, requestId), MAX_STEPS, DAILY_TOKENS() - used);
  await saveSession(event.sessionId, caller.customerId, messages);

  // 3. charge what this request really used
  const tokensNow = await charge(caller.customerId, result.tokens.in + result.tokens.out);
  console.log(JSON.stringify({ msg: "model_call", requestId, userId: caller.customerId, modelId, route: why,
    inputTokens: result.tokens.in, outputTokens: result.tokens.out, costUsd: costUsd(modelId, result.tokens.in, result.tokens.out),
    steps: result.steps, stoppedBy: result.stoppedBy, tools: result.tools, tokensToday: tokensNow }));
  return { answer: result.answer, steps: result.steps, stoppedBy: result.stoppedBy, tools: result.tools, model: modelId, tokensToday: tokensNow };
}
