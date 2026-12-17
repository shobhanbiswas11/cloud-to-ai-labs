// npm run burst -- c-42 12 : one user sends the same question N times, each in a new session.
// Prints what each request used, so you can watch the cap arrive.
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";

const region = process.env.AWS_REGION ?? "ap-south-1";
const [user = "c-42", n = "12"] = process.argv.slice(2);
const stack = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: `CloudToAi-${process.env.STAGE ?? "dev"}` }));
const out = Object.fromEntries((stack.Stacks![0].Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]));
const lambda = new LambdaClient({ region });
for (let i = 1; i <= Number(n); i++) {
  const r = await lambda.send(new InvokeCommand({ FunctionName: out.AgentFunction, Payload: Buffer.from(JSON.stringify({
    message: "Is my order A-1001 late? If it is, open a ticket.", customerId: user, sessionId: `burst-${Date.now()}` })) }));
  const b = JSON.parse(Buffer.from(r.Payload!).toString());
  console.log(`#${String(i).padStart(2)}  ${b.stoppedBy.padEnd(10)} steps ${b.steps}  ${String(b.tokensToday).padStart(6)} / ${out.DailyTokens} tokens today`);
}
