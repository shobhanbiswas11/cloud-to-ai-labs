import { Stack, StackProps, CfnOutput, Duration, RemovalPolicy, Tags } from "aws-cdk-lib";
import { Construct } from "constructs";
import { Runtime, FunctionUrlAuthType, InvokeMode, HttpMethod } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { allowOneModel } from "./model-access.ts";
import { InvocationLogging } from "./invocation-logging.ts";
import { KnowledgeBase } from "./knowledge-base.ts";
import { SupportGuardrail } from "./guardrail.ts";
import { Table, AttributeType, BillingMode } from "aws-cdk-lib/aws-dynamodb";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { BedrockBudget } from "./cost-alarm.ts";
import { AiDashboard } from "./dashboard.ts";
import { SMALL, BIG } from "../src/route.ts";

// Lab 10: what may differ between stages. Nothing else does.
export type StageConfig = {
  dailyTokens: number;            // the per-user cap (Lab 9)
  dailyUsd: number;               // the Bedrock budget alarm (Lab 9)
  logRetention: RetentionDays;
  keepData: boolean;              // prod keeps orders and tickets if the stack is deleted
  invocationLogging: boolean;     // an account-wide setting: only ONE stage may own it
  webOrigin: string;              // who may call the chat URL from a browser
};

export class CloudToAiStack extends Stack {
  constructor(scope: Construct, id: string, props: StackProps & { stage: string; config: StageConfig }) {
    super(scope, id, props);
    const { stage, config } = props;
    Tags.of(this).add("app", "cloud-to-ai");             // every resource says what it belongs to,
    Tags.of(this).add("stage", stage);                   // so the teardown can find leftovers
    new CfnOutput(this, "Stage", { value: stage });
    const MODEL_ID = "apac.amazon.nova-micro-v1:0";
    const mock = this.node.tryGetContext("mock") === "true";

    // Lab 1: one Lambda that makes one model call
    const logs = new LogGroup(this, "AskLogs", {
      retention: config.logRetention,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const ask = new NodejsFunction(this, "Ask", {
      entry: "src/ask.ts",
      runtime: Runtime.NODEJS_22_X,
      memorySize: 256,
      timeout: Duration.seconds(30),
      logGroup: logs,
      environment: { MODEL_ID },
    });
    new CfnOutput(this, "AskFunction", { value: ask.functionName });
    new CfnOutput(this, "AskLogGroup", { value: logs.logGroupName });

    // Lab 2: a streaming chat API
    const chatLogs = new LogGroup(this, "ChatLogs", {
      retention: config.logRetention,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const chat = new NodejsFunction(this, "Chat", {
      entry: "src/chat.ts",
      runtime: Runtime.NODEJS_22_X,
      memorySize: 256,
      timeout: Duration.seconds(60),
      logGroup: chatLogs,
      environment: { MODEL_ID, MOCK_MODEL: mock ? "1" : "0" },
    });
    const url = chat.addFunctionUrl({
      authType: FunctionUrlAuthType.NONE,                    // public: Module 6 adds the per-user cap
      invokeMode: InvokeMode.RESPONSE_STREAM,                // the one line that turns streaming on
      cors: {
        allowedOrigins: [config.webOrigin],
        allowedMethods: [HttpMethod.POST],
        allowedHeaders: ["content-type"],
      },
    });
    new CfnOutput(this, "ChatUrl", { value: url.url });

    // Lab 3: one model only, and every call logged
    const profileArn = allowOneModel(ask, this, MODEL_ID, "amazon.nova-micro-v1:0");
    allowOneModel(chat, this, MODEL_ID, "amazon.nova-micro-v1:0");
    // One per account and region: if dev and prod both set it, the last deploy wins and the first destroy turns it off for both.
    if (config.invocationLogging) {
      const invocations = new InvocationLogging(this, "InvocationLogging");
      new CfnOutput(this, "InvocationLogGroup", { value: invocations.logGroup.logGroupName });
    }
    new CfnOutput(this, "ModelProfileArn", { value: profileArn });
    new CfnOutput(this, "AskRoleArn", { value: ask.role!.roleArn });
    new CfnOutput(this, "ChatRoleArn", { value: chat.role!.roleArn });
    new CfnOutput(this, "ChatLogGroup", { value: chatLogs.logGroupName });
  

    // Lab 4: answers from your documents
    const docs = new KnowledgeBase(this, "Docs");
    const guardrail = new SupportGuardrail(this, "Guard");   // Lab 5
    const answer = new NodejsFunction(this, "Answer", {
      entry: "src/answer.ts",
      runtime: Runtime.NODEJS_22_X,
      memorySize: 256,
      timeout: Duration.seconds(30),
      logGroup: new LogGroup(this, "AnswerLogs", { retention: config.logRetention, removalPolicy: RemovalPolicy.DESTROY }),
      environment: { MODEL_ID, KB_ID: docs.knowledgeBaseId, GUARDRAIL_ID: guardrail.guardrailId, GUARDRAIL_VERSION: guardrail.version },
    });
    answer.addToRolePolicy(new PolicyStatement({ actions: ["bedrock:Retrieve"], resources: [docs.knowledgeBaseArn] }));
    allowOneModel(answer, this, MODEL_ID, "amazon.nova-micro-v1:0");
    new CfnOutput(this, "KnowledgeBaseId", { value: docs.knowledgeBaseId });
    new CfnOutput(this, "DataSourceId", { value: docs.dataSourceId });
    new CfnOutput(this, "AnswerFunction", { value: answer.functionName });

    // Lab 5: the Answer function may apply this one guardrail version, nothing else
    answer.addToRolePolicy(new PolicyStatement({
      actions: ["bedrock:ApplyGuardrail"],
      resources: [
        guardrail.guardrailArn,
        `arn:aws:bedrock:*:${this.account}:guardrail-profile/apac.guardrail.v1:0`,   // Standard tier runs in other APAC regions
      ],
    }));
    new CfnOutput(this, "GuardrailId", { value: guardrail.guardrailId });
    new CfnOutput(this, "GuardrailVersion", { value: guardrail.version });
  

    // Lab 6: two tools backed by DynamoDB
    const table = (id: string, key: string) => new Table(this, id, {
      partitionKey: { name: key, type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,           // no traffic, no bill
      removalPolicy: config.keepData ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,   // Lab 10: prod data outlives the stack
    });
    const orders = table("Orders", "orderId");
    const tickets = table("Tickets", "ticketId");
    const support = new NodejsFunction(this, "Support", {
      entry: "src/support.ts",
      runtime: Runtime.NODEJS_22_X,
      memorySize: 256,
      timeout: Duration.seconds(30),
      logGroup: new LogGroup(this, "SupportLogs", { retention: config.logRetention, removalPolicy: RemovalPolicy.DESTROY }),
      environment: { MODEL_ID, ORDERS_TABLE: orders.tableName, TICKETS_TABLE: tickets.tableName },
    });
    orders.grantReadData(support);                        // read orders, never change them
    tickets.grant(support, "dynamodb:PutItem");           // open tickets, never read or delete them
    allowOneModel(support, this, MODEL_ID, "amazon.nova-micro-v1:0");
    new CfnOutput(this, "OrdersTable", { value: orders.tableName });
    new CfnOutput(this, "TicketsTable", { value: tickets.tableName });
    new CfnOutput(this, "SupportFunction", { value: support.functionName });
  

    // Lab 7: the agent loop, with a session store
    const sessions = new Table(this, "Sessions", {
      partitionKey: { name: "sessionId", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "expiresAt",                   // old sessions delete themselves
      removalPolicy: RemovalPolicy.DESTROY,
    });
    // Lab 9: tokens per user per day, the hard cap
    const usage = new Table(this, "Usage", {
      partitionKey: { name: "userId", type: AttributeType.STRING },
      sortKey: { name: "day", type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "expiresAt",
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const dailyTokens = String(config.dailyTokens);
    const agentLogs = new LogGroup(this, "AgentLogs", { retention: config.logRetention, removalPolicy: RemovalPolicy.DESTROY });
    const agent = new NodejsFunction(this, "Agent", {
      entry: "src/agent-handler.ts",
      runtime: Runtime.NODEJS_22_X,
      memorySize: 256,
      timeout: Duration.seconds(60),                      // 5 steps × a few seconds each, with room
      logGroup: agentLogs,
      environment: { ORDERS_TABLE: orders.tableName, TICKETS_TABLE: tickets.tableName, SESSIONS_TABLE: sessions.tableName,
        USAGE_TABLE: usage.tableName, DAILY_TOKENS: dailyTokens },
    });
    orders.grantReadData(agent);
    tickets.grant(agent, "dynamodb:PutItem");
    sessions.grant(agent, "dynamodb:GetItem", "dynamodb:PutItem");
    usage.grant(agent, "dynamodb:GetItem", "dynamodb:UpdateItem");
    allowOneModel(agent, this, SMALL, "amazon.nova-micro-v1:0");   // the default
    allowOneModel(agent, this, BIG, "amazon.nova-lite-v1:0");      // the one it may route up to, and nothing bigger
    new CfnOutput(this, "SessionsTable", { value: sessions.tableName });
    new CfnOutput(this, "AgentFunction", { value: agent.functionName });
    new CfnOutput(this, "UsageTable", { value: usage.tableName });
    new CfnOutput(this, "DailyTokens", { value: dailyTokens });

    // Lab 9: the outer fence (needs -c alertEmail=you@example.com) and one dashboard
    const email = this.node.tryGetContext("alertEmail");
    if (email) {
      const budget = new BedrockBudget(this, "BedrockBudget", { dailyUsd: config.dailyUsd, email });
      new CfnOutput(this, "BudgetName", { value: budget.budgetName });
    }
    new AiDashboard(this, "Ops", { fn: agent, logs: agentLogs });
    new CfnOutput(this, "Dashboard", { value: `${this.stackName}-ai` });
  }
}
