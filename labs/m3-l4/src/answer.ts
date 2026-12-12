import { BedrockAgentRuntimeClient, RetrieveCommand } from "@aws-sdk/client-bedrock-agent-runtime";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { costUsd } from "./prices.ts";

const kb = new BedrockAgentRuntimeClient({});
const llm = new BedrockRuntimeClient({});
const KB_ID = process.env.KB_ID!;
const MODEL_ID = process.env.MODEL_ID ?? "apac.amazon.nova-micro-v1:0";

export async function handler(event: { question?: string }) {
  const question = event.question?.trim().slice(0, 1000);
  if (!question) return { error: "send {\"question\": \"...\"}" };

  // 1. find the chunks closest in meaning to the question
  const found = await kb.send(new RetrieveCommand({
    knowledgeBaseId: KB_ID,
    retrievalQuery: { text: question },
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
    messages: [{ role: "user", content: [{ text: `Sources:\n${context}\n\nQuestion: ${question}` }] }],
    inferenceConfig: { maxTokens: 300, temperature: 0 },
  }));

  const usage = { inputTokens: res.usage?.inputTokens ?? 0, outputTokens: res.usage?.outputTokens ?? 0 };
  console.log(JSON.stringify({ msg: "model_call", modelId: MODEL_ID, ...usage, costUsd: costUsd(MODEL_ID, usage.inputTokens, usage.outputTokens), sources: sources.length }));
  return {
    answer: res.output?.message?.content?.[0]?.text,
    citations: sources.map(({ n, file, score }) => ({ n, file, score })),
  };
}
