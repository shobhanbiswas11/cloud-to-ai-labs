import { Stack, StackProps, CfnOutput } from "aws-cdk-lib";
import { Construct } from "constructs";

// Lab 0: an empty stack. Every later lab adds to it.
export class CloudToAiStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);
    new CfnOutput(this, "Stage", { value: "dev" });
  }
}
