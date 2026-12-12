import { Stack, RemovalPolicy } from "aws-cdk-lib";
import { Construct } from "constructs";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { Role, ServicePrincipal, PolicyStatement } from "aws-cdk-lib/aws-iam";
import { AwsCustomResource, AwsCustomResourcePolicy, PhysicalResourceId } from "aws-cdk-lib/custom-resources";

// Lab 3: turn on model invocation logging for this account + region, into a log group this stack owns.
// It's an account-level setting with no CloudFormation resource, so a custom resource calls the API
// on deploy and deletes the setting on destroy.
export class InvocationLogging extends Construct {
  readonly logGroup: LogGroup;
  constructor(scope: Construct, id: string) {
    super(scope, id);
    const { account, region } = Stack.of(this);

    this.logGroup = new LogGroup(this, "Logs", {
      retention: RetentionDays.ONE_WEEK,                  // prompts are in here: keep them a short time
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const role = new Role(this, "Role", {
      assumedBy: new ServicePrincipal("bedrock.amazonaws.com", {
        conditions: {
          StringEquals: { "aws:SourceAccount": account },
          ArnLike: { "aws:SourceArn": `arn:aws:bedrock:${region}:${account}:*` },
        },
      }),
    });
    this.logGroup.grantWrite(role);

    new AwsCustomResource(this, "Setting", {
      onUpdate: {                                          // runs on create and on every change
        service: "bedrock",
        action: "PutModelInvocationLoggingConfiguration",
        parameters: {
          loggingConfig: {
            cloudWatchConfig: { logGroupName: this.logGroup.logGroupName, roleArn: role.roleArn },
            textDataDeliveryEnabled: true,
            imageDataDeliveryEnabled: false,
            embeddingDataDeliveryEnabled: false,
          },
        },
        physicalResourceId: PhysicalResourceId.of(`invocation-logging-${region}`),
      },
      onDelete: { service: "bedrock", action: "DeleteModelInvocationLoggingConfiguration" },
      policy: AwsCustomResourcePolicy.fromStatements([
        new PolicyStatement({
          actions: ["bedrock:PutModelInvocationLoggingConfiguration", "bedrock:DeleteModelInvocationLoggingConfiguration"],
          resources: ["*"],                                // these two actions have no resource-level permissions
        }),
        new PolicyStatement({ actions: ["iam:PassRole"], resources: [role.roleArn] }),
      ]),
    });
  }
}
