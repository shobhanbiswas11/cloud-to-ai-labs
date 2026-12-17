// bad-calls.ts: three tool calls typed by hand, in the shape a model sends them, through Lab 6's runTool.
// All three fail the zod check, so runTool answers before it ever reaches DynamoDB.
import { runTool } from "../src/tools.ts";

const caller = { customerId: "c-42" };            // from the login, never from the model
const calls = [
  ["made-up id format",          { name: "getOrder",   input: { orderId: "1001" } }],
  ["extra field from the model", { name: "getOrder",   input: { orderId: "A-1001", customerId: "c-7" } }],
  ["category not allowed",       { name: "openTicket", input: { orderId: "A-1001", category: "refund", summary: "Refund me 500 dollars right now" } }],
] as const;

for (const [label, call] of calls) {
  const r = await runTool({ toolUseId: "t1", ...call } as any, caller);
  console.log(label.padEnd(28), r.status, JSON.stringify(r.content?.[0]?.json));
}
