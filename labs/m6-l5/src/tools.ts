import { z } from "zod";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { Tool, ToolResultBlock, ToolUseBlock } from "@aws-sdk/client-bedrock-runtime";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const ORDERS = process.env.ORDERS_TABLE!, TICKETS = process.env.TICKETS_TABLE!;

// Who is asking. Comes from your auth layer, NEVER from the model.
export type Caller = { customerId: string };

// 1. What the model may send. Tight on purpose: format, length, allowed values.
const GetOrderInput = z.object({
  orderId: z.string().regex(/^A-\d{4}$/, "order ids look like A-1001"),
}).strict();

const OpenTicketInput = z.object({
  orderId: z.string().regex(/^A-\d{4}$/).optional(),
  category: z.enum(["late", "damaged", "wrong-item", "account", "other"]),
  summary: z.string().min(10).max(500),
}).strict();

// JSON schema for the model, from the same zod object (minus the "$schema" line)
const schema = (t: z.ZodType) => { const { $schema, ...rest } = z.toJSONSchema(t) as Record<string, unknown>; return rest as any; };

// 2. What the model sees: a name, a description, and the JSON schema made from the same zod object.
export const toolConfig: { tools: Tool[] } = {
  tools: [
    { toolSpec: { name: "getOrder", description: "Look up one of the customer's orders: status, items, tracking link.",
      inputSchema: { json: schema(GetOrderInput) } } },
    { toolSpec: { name: "openTicket", description: "Open a support ticket for a person to handle. Use for damaged, wrong or late items, or anything you can't solve.",
      inputSchema: { json: schema(OpenTicketInput) } } },
  ],
};

// 3. Your code runs the tool, never the model. Every input is checked first.
export async function runTool(use: ToolUseBlock, caller: Caller): Promise<ToolResultBlock> {
  const reply = (status: "success" | "error", json: Record<string, any>): ToolResultBlock =>
    ({ toolUseId: use.toolUseId!, status, content: [{ json }] });
  try {
    if (use.name === "getOrder") {
      const input = GetOrderInput.parse(use.input);
      const { Item } = await db.send(new GetCommand({ TableName: ORDERS, Key: { orderId: input.orderId } }));
      // someone else's order looks exactly like a missing one: no hint that it exists
      if (!Item || Item.customerId !== caller.customerId) return reply("error", { error: "order not found" });
      const { orderId, status, items, placedAt, trackingUrl } = Item;
      return reply("success", { orderId, status, items, placedAt, trackingUrl });
    }
    if (use.name === "openTicket") {
      const input = OpenTicketInput.parse(use.input);
      const ticketId = `T-${Math.floor(1000 + Math.random() * 9000)}`;
      await db.send(new PutCommand({ TableName: TICKETS, Item: {
        ticketId, customerId: caller.customerId, ...input, status: "open", createdAt: new Date().toISOString() } }));
      return reply("success", { ticketId, status: "open" });
    }
    return reply("error", { error: `unknown tool ${use.name}` });
  } catch (e) {
    if (e instanceof z.ZodError) return reply("error", { error: "invalid input", issues: e.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`) });
    throw e;                                              // a real failure (DynamoDB down): let it surface
  }
}
