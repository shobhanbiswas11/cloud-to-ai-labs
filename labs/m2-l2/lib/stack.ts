import { Stack, StackProps, Duration, CfnOutput } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as apigw from "aws-cdk-lib/aws-apigateway";

export class FrontDoorStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const fn = new lambda.Function(this, "Chat", {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: "index.handler",
      code: lambda.Code.fromAsset("lambda"),
      timeout: Duration.minutes(2),
    });

    // Door 1: a function URL that streams
    const url = fn.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.AWS_IAM,
      invokeMode: lambda.InvokeMode.RESPONSE_STREAM,
    });
    new CfnOutput(this, "Url", { value: url.url });

    // Door 2: a REST API that streams the same function
    const api = new apigw.RestApi(this, "Api");
    api.root.addResource("chat").addMethod("POST",
      new apigw.LambdaIntegration(fn, {
        responseTransferMode: apigw.ResponseTransferMode.STREAM,
        timeout: Duration.minutes(2),
      }));
  }
}
