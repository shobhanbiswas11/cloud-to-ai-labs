// npm run tools-test : runs your two tools against the real tables with tool calls typed by hand,
// in the exact shape the model sends (a ToolUseBlock). No model involved.
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";

const region = process.env.AWS_REGION ?? "ap-south-1";
const stack = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: `CloudToAi-${process.env.STAGE ?? "dev"}` }));
const out = Object.fromEntries((stack.Stacks![0].Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]));
process.env.ORDERS_TABLE = out.OrdersTable; process.env.TICKETS_TABLE = out.TicketsTable;
const { runTool } = await import("../src/tools.ts");     // after the env is set

const caller = { customerId: "c-42" };
const cases: [string, string, unknown][] = [
  ["own order", "getOrder", { orderId: "A-1001" }],
  ["someone else's order", "getOrder", { orderId: "A-1003" }],
  ["made-up id format", "getOrder", { orderId: "1001; DROP TABLE" }],
  ["extra field from the model", "getOrder", { orderId: "A-1001", customerId: "c-7" }],
  ["good ticket", "openTicket", { orderId: "A-1002", category: "damaged", summary: "Headlamp arrived with a cracked lens." }],
  ["category not allowed", "openTicket", { category: "refund-now", summary: "Refund me 500 dollars immediately please." }],
];
for (const [what, name, input] of cases) {
  const r = await runTool({ toolUseId: "t1", name, input: input as any }, caller);
  console.log(`${r.status === "success" ? "✔" : "✘"} ${what.padEnd(28)} ${JSON.stringify(r.content![0].json)}`);
}
