// The shape of a Retrieve call that only searches billing documents.
// Type-checked against the SDK; it is not sent anywhere.
import type { RetrieveCommandInput } from "@aws-sdk/client-bedrock-agent-runtime";

export const input: RetrieveCommandInput = {
  knowledgeBaseId: "KB12345678",
  retrievalQuery: { text: "How long do refunds take?" },
  retrievalConfiguration: {
    vectorSearchConfiguration: {
      numberOfResults: 5,
      filter: { equals: { key: "team", value: "billing" } },
    },
  },
};
