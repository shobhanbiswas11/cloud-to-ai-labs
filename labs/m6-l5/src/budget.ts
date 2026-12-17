import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE = () => process.env.USAGE_TABLE!;
export const DAILY_TOKENS = () => Number(process.env.DAILY_TOKENS ?? 20000);

// Lab 9: one row per user per day. The day is UTC, so everyone's allowance resets at the same moment.
export const today = () => new Date().toISOString().slice(0, 10);

export async function tokensToday(userId: string): Promise<number> {
  const { Item } = await db.send(new GetCommand({ TableName: TABLE(), Key: { userId, day: today() } }));
  return Number(Item?.tokens ?? 0);
}

// ADD is atomic: two requests from the same user at the same moment can't lose each other's tokens.
export async function charge(userId: string, tokens: number): Promise<number> {
  const r = await db.send(new UpdateCommand({
    TableName: TABLE(), Key: { userId, day: today() },
    UpdateExpression: "ADD tokens :t SET expiresAt = :e",
    ExpressionAttributeValues: { ":t": tokens, ":e": Math.floor(Date.now() / 1000) + 2 * 86400 },   // rows delete themselves after 2 days
    ReturnValues: "UPDATED_NEW",
  }));
  return Number(r.Attributes?.tokens ?? tokens);
}
