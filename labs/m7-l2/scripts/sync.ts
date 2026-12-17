// npm run sync : reads ./docs from S3, chunks, embeds and stores them. Prints what happened.
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { BedrockAgentClient, StartIngestionJobCommand, GetIngestionJobCommand } from "@aws-sdk/client-bedrock-agent";

const region = process.env.AWS_REGION ?? "ap-south-1";
const stack = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: `CloudToAi-${process.env.STAGE ?? "dev"}` }));
const out = Object.fromEntries((stack.Stacks![0].Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]));
const agent = new BedrockAgentClient({ region });
const ids = { knowledgeBaseId: out.KnowledgeBaseId!, dataSourceId: out.DataSourceId! };

const { ingestionJob } = await agent.send(new StartIngestionJobCommand(ids)).catch((e: Error) => {
  console.log(`✘ ${e.name}: ${e.message.replace(/ \(Service:.*$/, "")}`);
  process.exit(1);
});
console.log(`sync started: ${ingestionJob!.ingestionJobId}`);
for (;;) {
  await new Promise((r) => setTimeout(r, 5000));
  const { ingestionJob: job } = await agent.send(new GetIngestionJobCommand({ ...ids, ingestionJobId: ingestionJob!.ingestionJobId! }));
  if (job!.status === "STARTING" || job!.status === "IN_PROGRESS") { console.log(`… ${job!.status}`); continue; }
  console.log(`status: ${job!.status}`);
  console.log(JSON.stringify(job!.statistics, null, 2));
  for (const reason of job!.failureReasons ?? []) console.log(`reason: ${reason}`);
  process.exit(job!.status === "COMPLETE" ? 0 : 1);
}
