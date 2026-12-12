import {
  BedrockAgentRuntimeClient,
  RetrieveCommand,
  RetrieveAndGenerateCommand,
} from "@aws-sdk/client-bedrock-agent-runtime";
import { scopeFor, type Caller } from "./scope.ts";

const client = new BedrockAgentRuntimeClient({ region: "ap-south-1" });
const KB_ID = process.env.KB_ID!;
const MODEL_ARN = process.env.MODEL_ARN!; // the one model your Lambda may call

// 1. Retrieve only: you get chunks back, you call the model yourself.
export async function searchFor(caller: Caller, question: string) {
  const res = await client.send(new RetrieveCommand({
    knowledgeBaseId: KB_ID,
    retrievalQuery: { text: question },
    retrievalConfiguration: {
      vectorSearchConfiguration: { numberOfResults: 5, filter: scopeFor(caller) },
    },
  }));
  return res.retrievalResults ?? [];
}

// 2. Retrieve and generate: same filter, one call, answer + citations.
export async function answerFor(caller: Caller, question: string) {
  const res = await client.send(new RetrieveAndGenerateCommand({
    input: { text: question },
    retrieveAndGenerateConfiguration: {
      type: "KNOWLEDGE_BASE",
      knowledgeBaseConfiguration: {
        knowledgeBaseId: KB_ID,
        modelArn: MODEL_ARN,
        retrievalConfiguration: {
          vectorSearchConfiguration: { numberOfResults: 5, filter: scopeFor(caller) },
        },
      },
    },
  }));
  return { text: res.output?.text, citations: res.citations ?? [] };
}
