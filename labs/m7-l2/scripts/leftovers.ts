// Everything a stage can leave behind after `cdk destroy`, found by name. Used by the teardown and by `npm run check -- teardown`.
import { CloudFormationClient, DescribeStacksCommand } from "@aws-sdk/client-cloudformation";
import { DynamoDBClient, paginateListTables, DeleteTableCommand, waitUntilTableNotExists } from "@aws-sdk/client-dynamodb";
import { CloudWatchLogsClient, paginateDescribeLogGroups, DeleteLogGroupCommand } from "@aws-sdk/client-cloudwatch-logs";
import { BedrockClient, ListGuardrailsCommand, GetModelInvocationLoggingConfigurationCommand } from "@aws-sdk/client-bedrock";
import { BedrockAgentClient, ListKnowledgeBasesCommand } from "@aws-sdk/client-bedrock-agent";
import { BudgetsClient, DescribeBudgetCommand } from "@aws-sdk/client-budgets";
import { STSClient, GetCallerIdentityCommand } from "@aws-sdk/client-sts";

const region = process.env.AWS_REGION ?? "ap-south-1";
export type Leftover = { kind: string; name: string; remove?: () => Promise<unknown> };

export async function leftovers(stage: string): Promise<Leftover[]> {
  const stack = `CloudToAi-${stage}`, found: Leftover[] = [];

  // the stack itself
  const s = await new CloudFormationClient({ region }).send(new DescribeStacksCommand({ StackName: stack })).catch(() => undefined);
  if (s?.Stacks?.[0]) found.push({ kind: "stack", name: `${stack} (${s.Stacks[0].StackStatus})` });

  // tables kept by RemovalPolicy.RETAIN
  const ddb = new DynamoDBClient({ region });
  for await (const page of paginateListTables({ client: ddb }, {}))
    for (const t of page.TableNames ?? [])
      if (t.startsWith(`${stack}-`)) found.push({ kind: "table", name: t, remove: async () => {
        await ddb.send(new DeleteTableCommand({ TableName: t }));
        await waitUntilTableNotExists({ client: ddb, maxWaitTime: 120 }, { TableName: t });   // delete is async: wait until it's really gone
      } });

  // log groups: yours, and the ones Lambda created by itself for CDK's helper functions
  const logs = new CloudWatchLogsClient({ region });
  for (const prefix of [`${stack}-`, `/aws/lambda/${stack}-`])
    for await (const page of paginateDescribeLogGroups({ client: logs }, { logGroupNamePrefix: prefix }))
      for (const g of page.logGroups ?? [])
        found.push({ kind: "log group", name: g.logGroupName!, remove: () => logs.send(new DeleteLogGroupCommand({ logGroupName: g.logGroupName! })) });

  // Bedrock pieces, by the names the stack gives them
  const bedrock = new BedrockClient({ region });
  const gr = await bedrock.send(new ListGuardrailsCommand({}));
  for (const g of gr.guardrails ?? []) if (g.name === `cloud-to-ai-support-${stack}`) found.push({ kind: "guardrail", name: g.name! });
  const kbs = await new BedrockAgentClient({ region }).send(new ListKnowledgeBasesCommand({}));
  for (const k of kbs.knowledgeBaseSummaries ?? []) if (k.name === `cloud-to-ai-${stack}`) found.push({ kind: "knowledge base", name: k.name! });
  const lc = await bedrock.send(new GetModelInvocationLoggingConfigurationCommand({}));
  const lg = lc.loggingConfig?.cloudWatchConfig?.logGroupName;
  if (lg?.startsWith(`${stack}-`)) found.push({ kind: "invocation logging", name: `still pointing at ${lg}` });

  // the budget
  const me = await new STSClient({ region }).send(new GetCallerIdentityCommand({}));
  const b = await new BudgetsClient({ region: "us-east-1" }).send(new DescribeBudgetCommand({ AccountId: me.Account!, BudgetName: `${stack}-bedrock-daily` })).catch(() => undefined);
  if (b?.Budget) found.push({ kind: "budget", name: b.Budget.BudgetName! });
  return found;
}
