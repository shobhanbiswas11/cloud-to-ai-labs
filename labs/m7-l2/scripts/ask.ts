// npm run ask -- "your question" : calls the Answer function and prints the answer with its sources.
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";

const region = process.env.AWS_REGION ?? "ap-south-1";
const question = process.argv.slice(2).join(" ") || "How long do refunds take?";
const stack = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: `CloudToAi-${process.env.STAGE ?? "dev"}` }));
const fn = stack.Stacks![0].Outputs!.find((o) => o.OutputKey === "AnswerFunction")!.OutputValue!;
const r = await new LambdaClient({ region }).send(new InvokeCommand({ FunctionName: fn, Payload: Buffer.from(JSON.stringify({ question })) }));
const body = JSON.parse(Buffer.from(r.Payload!).toString());
if (r.FunctionError) { console.log(`✘ ${body.errorType}: ${body.errorMessage}`); process.exit(1); }
console.log(body.answer, "\n");
for (const c of body.citations) console.log(`[${c.n}] ${c.file}  (score ${c.score})`);
