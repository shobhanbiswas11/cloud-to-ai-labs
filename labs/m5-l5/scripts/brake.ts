// brake.ts: Lab 7's real loop (runAgent) with a scripted fake model that never stops asking for a tool.
// The fake asks for an order id in the wrong format, so runTool rejects it before DynamoDB: no AWS calls at all.
import { runAgent, type ModelFn } from "../src/agent.ts";

let calls = 0;
const stuckModel: ModelFn = async () => {
  calls++;
  return {
    stopReason: "tool_use",
    message: { role: "assistant", content: [{ toolUse: { toolUseId: `t${calls}`, name: "getOrder", input: { orderId: "1001" } } }] },
  };
};

const messages = [{ role: "user" as const, content: [{ text: "Is my order late?" }] }];
const r = await runAgent(messages, { customerId: "c-42" }, stuckModel);
console.log("model calls:", calls);
console.log("stoppedBy:  ", r.stoppedBy, "after", r.steps, "steps");
console.log("tools:      ", r.tools.join(", "));
console.log("answer:     ", r.answer);
console.log("history:    ", messages.length, "messages");
