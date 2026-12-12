import { Stack, StackProps, CfnOutput, Duration } from "aws-cdk-lib";
import { Construct } from "constructs";
import { Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { RemovalPolicy } from "aws-cdk-lib";

export class CloudToAiStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);
    new CfnOutput(this, "Stage", { value: "dev" });

    // Lab 1: one Lambda that makes one model call
    const logs = new LogGroup(this, "AskLogs", {
      retention: RetentionDays.ONE_WEEK,
      removalPolicy: RemovalPolicy.DESTROY,               // cdk destroy removes the logs too
    });
    const ask = new NodejsFunction(this, "Ask", {
      entry: "src/ask.ts",
      runtime: Runtime.NODEJS_22_X,
      memorySize: 256,
      timeout: Duration.seconds(30),
      logGroup: logs,
      environment: { MODEL_ID: "apac.amazon.nova-micro-v1:0" },
    });
    // Wide on purpose for now. Lab 3 narrows this to one model.
    ask.addToRolePolicy(new PolicyStatement({
      actions: ["bedrock:InvokeModel"],
      resources: ["*"],
    }));

    new CfnOutput(this, "AskFunction", { value: ask.functionName });
    new CfnOutput(this, "AskLogGroup", { value: logs.logGroupName });
  }
}
