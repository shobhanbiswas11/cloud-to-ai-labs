import type { ContentBlock, Message, StopReason, TokenUsage } from "@aws-sdk/client-bedrock-runtime";
import { runTool, type Caller } from "./tools.ts";

// Anything that answers like Converse: the real model in the Lambda, a scripted fake in tests.
export type ModelFn = (messages: Message[]) => Promise<{ message: Message; stopReason?: StopReason; usage?: TokenUsage }>;

export type AgentResult = {
  answer: string;
  stoppedBy: "answer" | "step_limit";
  steps: number;                       // model calls made
  tools: string[];
  tokens: { in: number; out: number };
};

export const MAX_STEPS = 5;

// Lab 7: the loop. Call the model; if it asks for tools, run them and go again; stop at an answer or at MAX_STEPS.
export async function runAgent(messages: Message[], caller: Caller, callModel: ModelFn, maxSteps = MAX_STEPS): Promise<AgentResult> {
  const tools: string[] = [];
  const tokens = { in: 0, out: 0 };
  for (let step = 1; step <= maxSteps; step++) {
    const res = await callModel(messages);
    tokens.in += res.usage?.inputTokens ?? 0;
    tokens.out += res.usage?.outputTokens ?? 0;
    messages.push(res.message);

    if (res.stopReason !== "tool_use") {
      const answer = res.message.content?.find((c) => c.text)?.text ?? "";
      return { answer, stoppedBy: "answer", steps: step, tools, tokens };
    }
    const results: ContentBlock[] = [];
    for (const block of res.message.content ?? []) {
      if (!block.toolUse) continue;
      const result = await runTool(block.toolUse, caller);
      tools.push(`${block.toolUse.name} → ${result.status}`);
      results.push({ toolResult: result });
    }
    messages.push({ role: "user", content: results });
  }
  // the brake: a stuck model can't run up the bill or loop for ever
  const answer = "Sorry, I couldn't finish that. Please open a support ticket and a person will help.";
  messages.push({ role: "assistant", content: [{ text: answer }] });
  return { answer, stoppedBy: "step_limit", steps: maxSteps, tools, tokens };
}
