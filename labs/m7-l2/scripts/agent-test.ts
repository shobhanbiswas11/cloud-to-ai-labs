// npm run agent-test : runs the real agent loop, real tools and the real session table,
// with two SCRIPTED fake models in place of the real one (no model call, no cost).
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import type { Message } from "@aws-sdk/client-bedrock-runtime";

const region = process.env.AWS_REGION ?? "ap-south-1";
const stack = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: `CloudToAi-${process.env.STAGE ?? "dev"}` }));
const out = Object.fromEntries((stack.Stacks![0].Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]));
Object.assign(process.env, { ORDERS_TABLE: out.OrdersTable, TICKETS_TABLE: out.TicketsTable, SESSIONS_TABLE: out.SessionsTable });
const { runAgent } = await import("../src/agent.ts");
const { loadSession, saveSession } = await import("../src/session.ts");
type ModelFn = import("../src/agent.ts").ModelFn;

const caller = { customerId: "c-42" };
const ask = (text: string): Message[] => [{ role: "user", content: [{ text }] }];
let n = 0;
const toolCall = (orderId: string) => ({ role: "assistant" as const, content: [{ toolUse: { toolUseId: `t${++n}`, name: "getOrder", input: { orderId } } }] });

// Fake 1: stuck. It asks for the same order again and again, like a confused model can.
const stuck: ModelFn = async () => ({ message: toolCall("A-1001"), stopReason: "tool_use" });

// Fake 2: well behaved. One tool call, then an answer built from the tool result.
const good: ModelFn = async (messages) => {
  const last = messages.at(-1)!.content?.[0];
  if (last?.toolResult) {
    const order = last.toolResult.content?.[0]?.json as { status: string; placedAt: string };
    return { message: { role: "assistant", content: [{ text: `Your order is ${order.status} (placed ${order.placedAt}).` }] }, stopReason: "end_turn" };
  }
  return { message: toolCall("A-1001"), stopReason: "tool_use" };
};

const a = await runAgent(ask("Where is my order A-1001?"), caller, stuck);
console.log(`stuck model: stoppedBy=${a.stoppedBy} steps=${a.steps} tools=${a.tools.length}`);
console.log(`  → "${a.answer}"`);

const history = ask("Where is my order A-1001?");
const b = await runAgent(history, caller, good);
console.log(`good model:  stoppedBy=${b.stoppedBy} steps=${b.steps} tools=${b.tools.join(", ")}`);
console.log(`  → "${b.answer}"`);

await saveSession("s-test-1", "c-42", history);
console.log(`session s-test-1 as c-42: ${(await loadSession("s-test-1", "c-42")).length} messages`);
console.log(`session s-test-1 as c-7:  ${(await loadSession("s-test-1", "c-7")).length} messages`);
