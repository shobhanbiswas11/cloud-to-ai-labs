import { BedrockAgentRuntimeClient, RetrieveCommand } from "@aws-sdk/client-bedrock-agent-runtime";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { costUsd } from "./prices.ts";
import { guard } from "./guard.ts";

const kb = new BedrockAgentRuntimeClient({});
const llm = new BedrockRuntimeClient({});
const KB_ID = process.env.KB_ID!;
const MODEL_ID = process.env.MODEL_ID ?? "apac.amazon.nova-micro-v1:0";
const GR_ID = process.env.GUARDRAIL_ID!, GR_VERSION = process.env.GUARDRAIL_VERSION!;

export async function handler(event: { question?: string }) {
  const question = event.question?.trim().slice(0, 1000);
  if (!question) return { error: "send {\"question\": \"...\"}" };

  // 0. check the question first: a blocked question never reaches retrieval or the model
  const input = await guard(GR_ID, GR_VERSION, "INPUT", question);
  if (input.blocked) {
    console.log(JSON.stringify({ msg: "guardrail_block", source: "INPUT", why: input.why }));
    return { answer: input.text, blocked: input.why, citations: [] };
  }

  // 1. find the chunks closest in meaning to the question
  const found = await kb.send(new RetrieveCommand({
    knowledgeBaseId: KB_ID,
    retrievalQuery: { text: input.text },                // masked if it held an email or phone
    retrievalConfiguration: { vectorSearchConfiguration: { numberOfResults: 4 } },
  }));
  const sources = (found.retrievalResults ?? []).map((r, i) => ({
    n: i + 1,
    file: r.location?.s3Location?.uri?.split("/").pop(),
    score: Number((r.score ?? 0).toFixed(3)),
    text: r.content?.text ?? "",
  }));

  // 2. answer only from those chunks, and cite them by number
  const context = sources.map((s) => `[${s.n}] (${s.file})\n${s.text}`).join("\n\n");
  const res = await llm.send(new ConverseCommand({
    modelId: MODEL_ID,
    system: [{ text:
      "Answer the customer's question using ONLY the numbered sources. " +
      "After each sentence, cite the source like [1]. " +
      "If the sources don't contain the answer, say you don't know and suggest opening a support ticket." }],
    messages: [{ role: "user", content: [{ text: `Sources:\n${context}\n\nQuestion: ${input.text}` }] }],
    inferenceConfig: { maxTokens: 300, temperature: 0 },
  }));

  const usage = { inputTokens: res.usage?.inputTokens ?? 0, outputTokens: res.usage?.outputTokens ?? 0 };
  console.log(JSON.stringify({ msg: "model_call", modelId: MODEL_ID, ...usage, costUsd: costUsd(MODEL_ID, usage.inputTokens, usage.outputTokens), sources: sources.length }));

  // 3. check the answer too, before the user sees it
  const output = await guard(GR_ID, GR_VERSION, "OUTPUT", res.output?.message?.content?.[0]?.text ?? "");
  if (output.why.length) console.log(JSON.stringify({ msg: "guardrail_block", source: "OUTPUT", why: output.why }));
  return {
    answer: output.text,
    blocked: output.blocked ? output.why : undefined,
    citations: sources.map(({ n, file, score }) => ({ n, file, score })),
  };
}
