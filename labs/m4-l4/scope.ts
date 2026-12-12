import type { RetrievalFilter } from "@aws-sdk/client-bedrock-agent-runtime";

// Who is asking. This comes from your auth layer (a verified JWT, a Cognito
// authorizer), never from the question text or from the model.
export type Caller = { tenantId: string; userId: string };

// Every query gets this filter. A chunk comes back only if it belongs to the
// caller's tenant AND is either shared with the whole tenant or owned by this user.
export function scopeFor(caller: Caller): RetrievalFilter {
  if (!caller.tenantId || !caller.userId) throw new Error("no caller: refuse to search");
  return {
    andAll: [
      { equals: { key: "tenantId", value: caller.tenantId } },
      {
        orAll: [
          { equals: { key: "visibility", value: "tenant" } },
          { equals: { key: "ownerId", value: caller.userId } },
        ],
      },
    ],
  };
}
