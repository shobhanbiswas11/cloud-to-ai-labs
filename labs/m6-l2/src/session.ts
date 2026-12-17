import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { Message } from "@aws-sdk/client-bedrock-runtime";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const TABLE = () => process.env.SESSIONS_TABLE!;
const KEEP = 20;                                  // messages kept per session
const TTL_HOURS = 24;                             // DynamoDB deletes the session after this, for free

// A session belongs to one customer. Someone else's session id loads as empty.
export async function loadSession(sessionId: string, customerId: string): Promise<Message[]> {
  const { Item } = await db.send(new GetCommand({ TableName: TABLE(), Key: { sessionId } }));
  if (!Item || Item.customerId !== customerId) return [];
  return Item.messages as Message[];
}

export async function saveSession(sessionId: string, customerId: string, messages: Message[]) {
  await db.send(new PutCommand({ TableName: TABLE(), Item: {
    sessionId, customerId,
    messages: trim(messages),
    expiresAt: Math.floor(Date.now() / 1000) + TTL_HOURS * 3600,
  } }));
}

// Keep the last KEEP messages, but always start at a plain user question,
// so a toolUse is never saved without its toolResult.
export function trim(messages: Message[]): Message[] {
  let start = Math.max(0, messages.length - KEEP);
  while (start < messages.length && !(messages[start].role === "user" && messages[start].content?.some((c) => c.text))) start++;
  return messages.slice(start);
}
