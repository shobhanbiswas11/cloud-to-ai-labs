import { BedrockRuntimeClient, ConverseStreamCommand } from "@aws-sdk/client-bedrock-runtime";
import { costUsd } from "./prices.ts";

const client = new BedrockRuntimeClient({});
const MODEL_ID = process.env.MODEL_ID ?? "apac.amazon.nova-micro-v1:0";
const MOCK = process.env.MOCK_MODEL === "1";              // deploy with -c mock=true to test the pipe for free

// Yields text pieces as the model writes them, then the usage.
async function* tokens(prompt: string): AsyncGenerator<string, { inputTokens: number; outputTokens: number }> {
  if (MOCK) {
    const words = "Mock answer: a cold start is the extra time Lambda needs to start a new execution environment before your handler runs.".split(" ");
    for (const w of words) { await new Promise((r) => setTimeout(r, 60)); yield w + " "; }
    return { inputTokens: 0, outputTokens: 0 };
  }
  const res = await client.send(new ConverseStreamCommand({
    modelId: MODEL_ID,
    system: [{ text: "You are a helpful assistant for AWS developers. Answer in at most 5 sentences." }],
    messages: [{ role: "user", content: [{ text: prompt }] }],
    inferenceConfig: { maxTokens: 400, temperature: 0.2 },
  }));
  let usage = { inputTokens: 0, outputTokens: 0 };
  for await (const ev of res.stream ?? []) {
    if (ev.contentBlockDelta?.delta?.text) yield ev.contentBlockDelta.delta.text;
    if (ev.metadata?.usage) usage = { inputTokens: ev.metadata.usage.inputTokens ?? 0, outputTokens: ev.metadata.usage.outputTokens ?? 0 };
  }
  return usage;
}

export const handler = awslambda.streamifyResponse(async (event, responseStream) => {
  const started = Date.now();
  const prompt = (JSON.parse(event.body ?? "{}").prompt ?? "").toString().slice(0, 2000);
  let out: awslambda.ResponseStream | undefined;          // opened on the first token, so errors can still be a 4xx/5xx
  const open = (statusCode: number) =>
    (out ??= awslambda.HttpResponseStream.from(responseStream, { statusCode, headers: { "content-type": "text/plain; charset=utf-8" } }));

  if (!prompt) { open(400).write("send {\"prompt\": \"...\"}"); open(400).end(); return; }

  let firstTokenMs: number | undefined;
  try {
    const gen = tokens(prompt);
    let r = await gen.next();
    while (!r.done) {
      firstTokenMs ??= Date.now() - started;
      open(200).write(r.value);
      r = await gen.next();
    }
    const usage = r.value;
    console.log(JSON.stringify({
      msg: "model_call", modelId: MOCK ? "mock" : MODEL_ID, ...usage,
      costUsd: MOCK ? 0 : costUsd(MODEL_ID, usage.inputTokens, usage.outputTokens),
      firstTokenMs, totalMs: Date.now() - started,
    }));
  } catch (e) {
    const err = e as Error;
    console.log(JSON.stringify({ msg: "model_error", name: err.name, message: err.message }));
    if (out) out.write(`\n[stopped: ${err.name}]`);
    else open(502).write(`${err.name}: ${err.message}`);
  }
  open(200).end();
});
