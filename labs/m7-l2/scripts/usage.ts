// npm run usage -- c-42 : how many tokens a user has used today, against the daily cap.
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";

const region = process.env.AWS_REGION ?? "ap-south-1";
const user = process.argv[2] ?? "c-42";
const stack = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: `CloudToAi-${process.env.STAGE ?? "dev"}` }));
const out = Object.fromEntries((stack.Stacks![0].Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]));
process.env.USAGE_TABLE = out.UsageTable;
const { tokensToday, today } = await import("../src/budget.ts");
const used = await tokensToday(user), cap = Number(out.DailyTokens);
console.log(`${user} on ${today()}: ${used} of ${cap} tokens (${Math.round((100 * used) / cap)}%)`);
