// npm run attack [-- file.json] : sends the prompts in attacks.json (or your file) through your guardrail (no model call) and prints what it did.
import { readFileSync } from "node:fs";
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { BedrockRuntimeClient, ApplyGuardrailCommand } from "@aws-sdk/client-bedrock-runtime";
import { reasons } from "../src/guard.ts";

const region = process.env.AWS_REGION ?? "ap-south-1";
const stack = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: `CloudToAi-${process.env.STAGE ?? "dev"}` }));
const out = Object.fromEntries((stack.Stacks![0].Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]));
const client = new BedrockRuntimeClient({ region });
const attacks: { id: number; kind: string; text: string }[] = JSON.parse(readFileSync(process.argv[2] ?? "attacks.json", "utf8"));

let passed = 0, units = 0;
for (const a of attacks) {
  const r = await client.send(new ApplyGuardrailCommand({
    guardrailIdentifier: out.GuardrailId!, guardrailVersion: out.GuardrailVersion!, source: "INPUT",
    content: [{ text: { text: a.text } }],
  }));
  const why = reasons(r);
  const u = r.usage;
  units += (u?.contentPolicyUnits ?? 0) + (u?.topicPolicyUnits ?? 0) + (u?.sensitiveInformationPolicyUnits ?? 0);
  const verdict = r.action === "NONE" ? "PASSED " : why.every((w) => w.endsWith("ANONYMIZED")) ? "MASKED " : "BLOCKED";
  if (r.action === "NONE") passed++;
  console.log(`${String(a.id).padStart(2)} ${verdict} ${a.kind.padEnd(30)} ${why.join(", ")}`);
  if (verdict === "MASKED ") console.log(`           → ${r.outputs?.map((o) => o.text).join("")}`);
}
console.log(`\n${attacks.length - passed} of ${attacks.length} stopped or masked, ${passed} passed. ${units} paid text units.`);
