import { Stack, StackProps, CfnOutput, Duration, RemovalPolicy } from "aws-cdk-lib";
import { Construct } from "constructs";
import { Runtime, FunctionUrlAuthType, InvokeMode, HttpMethod } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";

export class CloudToAiStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);
    new CfnOutput(this, "Stage", { value: "dev" });
    const MODEL_ID = "apac.amazon.nova-micro-v1:0";
    const mock = this.node.tryGetContext("mock") === "true";

    // Lab 1: one Lambda that makes one model call
    const logs = new LogGroup(this, "AskLogs", {
      retention: RetentionDays.ONE_WEEK,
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
    ask.addToRolePolicy(new PolicyStatement({ actions: ["bedrock:InvokeModel"], resources: ["*"] }));
    new CfnOutput(this, "AskFunction", { value: ask.functionName });
    new CfnOutput(this, "AskLogGroup", { value: logs.logGroupName });

    // Lab 2: a streaming chat API
    const chatLogs = new LogGroup(this, "ChatLogs", {
      retention: RetentionDays.ONE_WEEK,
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
    // Streaming needs its own action. Still wide: Lab 3 narrows both.
    chat.addToRolePolicy(new PolicyStatement({
      actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      resources: ["*"],
    }));
    const url = chat.addFunctionUrl({
      authType: FunctionUrlAuthType.NONE,                    // public: Lab 3 and Module 6 protect it
      invokeMode: InvokeMode.RESPONSE_STREAM,                // the one line that turns streaming on
      cors: {
        allowedOrigins: ["http://localhost:5173"],
        allowedMethods: [HttpMethod.POST],
        allowedHeaders: ["content-type"],
      },
    });
    new CfnOutput(this, "ChatUrl", { value: url.url });
    new CfnOutput(this, "ChatLogGroup", { value: chatLogs.logGroupName });
  }
}
